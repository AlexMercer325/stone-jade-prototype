package main

import (
	"context"
	"database/sql"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/go-sql-driver/mysql"
	"golang.org/x/crypto/bcrypt"
)

//go:embed schema.sql
var schema string

//go:embed seed.json
var seed []byte

type app struct {
	db       *sql.DB
	limitMu  sync.Mutex
	attempts map[string]counter
}
type request struct {
	*app
	http.ResponseWriter
	*http.Request
	user User
	role string
}
type action func(*request) (any, error)
type problem struct {
	status int
	msg    string
}

func (p problem) Error() string { return p.msg }
func bad(msg string) error      { return problem{400, msg} }

var notFound = problem{404, "未找到此记录"}
var unauthorized = problem{401, "请先登录"}

func readJSON(r *request, v any) error {
	if !strings.HasPrefix(r.Request.Header.Get("Content-Type"), "application/json") {
		return bad("请提交有效的表单")
	}
	d := json.NewDecoder(http.MaxBytesReader(r.ResponseWriter, r.Body, 128<<10))
	d.DisallowUnknownFields()
	if d.Decode(v) != nil || d.Decode(new(any)) != io.EOF {
		return bad("请求格式不正确")
	}
	return nil
}
func respond(w http.ResponseWriter, data any, err error) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	if err != nil {
		var p problem
		var m *mysql.MySQLError
		switch {
		case errors.As(err, &p):
		case errors.Is(err, sql.ErrNoRows):
			p = notFound
		case errors.As(err, &m) && m.Number == 1062:
			p = problem{409, "用户名、编号或记录已存在"}
		case errors.As(err, &m) && (m.Number == 1451 || m.Number == 1452):
			p = problem{409, "有关联记录，请先解除关联"}
		default:
			log.Printf("数据库或请求处理错误 %v", err)
			p = problem{500, "服务暂时不可用，请稍后重试"}
		}
		w.WriteHeader(p.status)
		data = map[string]string{"error": p.msg}
	}
	if data == nil {
		data = map[string]bool{"ok": true}
	}
	json.NewEncoder(w).Encode(data)
}
func (a *app) handler(dist string) http.Handler {
	mux := http.NewServeMux()
	route := func(pattern, role string, required bool, fn action) {
		mux.HandleFunc(pattern, func(w http.ResponseWriter, r *http.Request) {
			q := &request{a, w, r, User{}, role}
			if required {
				if err := q.identify(); err != nil {
					respond(w, nil, err)
					return
				}
			}
			data, err := fn(q)
			respond(w, data, err)
		})
	}
	route("GET /api/catalog", "", false, catalog)
	route("POST /api/member/register", "member", false, register)
	for _, role := range []string{"member", "admin"} {
		base := "/api/" + role
		route("POST "+base+"/login", role, false, login)
		route("GET "+base+"/session", role, false, currentUser)
		route("POST "+base+"/logout", role, false, logout)
		route("PUT "+base+"/password", role, true, changePassword)
	}
	route("GET /api/member/state", "member", true, memberState)
	route("PUT /api/member/favorites/{id}", "member", true, setFavorite)
	route("DELETE /api/member/favorites/{id}", "member", true, setFavorite)
	route("POST /api/member/inquiries", "member", true, ask)
	route("GET /api/admin/state", "admin", true, adminState)
	route("POST /api/admin/items", "admin", true, saveItem)
	route("PUT /api/admin/items/{id}", "admin", true, saveItem)
	route("DELETE /api/admin/items/{id}", "admin", true, deleteItem)
	route("PUT /api/admin/items/{id}/publication", "admin", true, publish)
	route("POST /api/admin/items/{id}/sale", "admin", true, saveSale)
	route("PUT /api/admin/items/{id}/sale", "admin", true, saveSale)
	route("DELETE /api/admin/items/{id}/sale", "admin", true, saveSale)
	route("PUT /api/admin/inquiries/{id}", "admin", true, answer)
	route("PUT /api/admin/service", "admin", true, serviceSettings)
	route("POST /api/admin/media", "admin", true, upload)
	mux.HandleFunc("GET /api/media/{id}", a.media)
	mux.HandleFunc("GET /api/", func(w http.ResponseWriter, r *http.Request) { respond(w, nil, notFound) })
	mux.Handle("GET /admin", http.RedirectHandler("/admin.html", http.StatusTemporaryRedirect))
	mux.Handle("GET /", http.FileServer(http.Dir(dist)))
	guard := http.NewCrossOriginProtection().Handler(mux)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "same-origin")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'")
		guard.ServeHTTP(w, r)
	})
}

func transact(ctx context.Context, db *sql.DB, fn func(*sql.Tx) error) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err = fn(tx); err != nil {
		return err
	}
	return tx.Commit()
}

func openDB(dsn string) (*sql.DB, error) {
	cfg, err := mysql.ParseDSN(dsn)
	if err != nil || cfg.DBName == "" {
		return nil, errors.New("请设置 TAIPU_DSN，指定已创建的 MySQL 数据库")
	}
	cfg.Timeout = 5 * time.Second
	cfg.ReadTimeout = 12 * time.Second
	cfg.WriteTimeout = 12 * time.Second
	cfg.ClientFoundRows = true
	cfg.ParseTime = false
	cfg.MultiStatements = false
	connector, err := mysql.NewConnector(cfg)
	if err != nil {
		return nil, err
	}
	db := sql.OpenDB(connector)
	db.SetMaxOpenConns(20)
	db.SetMaxIdleConns(5)
	db.SetConnMaxLifetime(5 * time.Minute)
	return db, db.Ping()
}
func migrate(db *sql.DB) error {
	for _, q := range strings.Split(schema, ";") {
		if strings.TrimSpace(q) != "" {
			if _, err := db.Exec(q); err != nil {
				return err
			}
		}
	}
	return transact(context.Background(), db, func(tx *sql.Tx) error {
		var n int
		if err := tx.QueryRow("SELECT COUNT(*) FROM users WHERE role='admin'").Scan(&n); err != nil {
			return err
		}
		if n == 0 {
			password := os.Getenv("TAIPU_INITIAL_PASSWORD")
			if password == "" {
				password = "admin123"
			}
			hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
			if err != nil {
				return err
			}
			if _, err = tx.Exec("INSERT INTO users(username,nickname,password_hash,role) VALUES('admin','管理员',?,'admin')", hash); err != nil {
				return err
			}
		}
		if err := tx.QueryRow("SELECT COUNT(*) FROM settings").Scan(&n); err != nil || n > 0 {
			return err
		}
		var s State
		if err := json.Unmarshal(seed, &s); err != nil {
			return err
		}
		if _, err := tx.Exec("INSERT INTO settings VALUES(1,?,?,?)", s.Service.Name, s.Service.Hours, s.Service.Contact); err != nil {
			return err
		}
		for i, it := range s.Items {
			if err := writeItem(tx, it, i+1); err != nil {
				return err
			}
			if b := it.Buyer; b != nil {
				if _, err := tx.Exec("INSERT INTO sales(item_id,nickname,contact,sold_on) VALUES(?,?,?,?)", it.ID, b.Nickname, b.Contact, b.Date); err != nil {
					return err
				}
			}
		}
		for _, it := range s.Items {
			if err := writeMembers(tx, it); err != nil {
				return err
			}
		}
		for _, v := range s.Inquiries {
			if _, err := tx.Exec("INSERT INTO inquiries(id,item_id,item_name,kind,realm,nickname,contact,message,reply,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)", v.ID, v.ItemID, v.ItemName, v.Kind, v.Realm, v.Nickname, v.Contact, v.Message, v.Reply, v.Status, v.Created); err != nil {
				return err
			}
		}
		return nil
	})
}
func main() {
	db, err := openDB(os.Getenv("TAIPU_DSN"))
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()
	if err = migrate(db); err != nil {
		log.Fatal(err)
	}
	dist := os.Getenv("TAIPU_WEB")
	if dist == "" {
		dist = "../web/dist"
	}
	if _, err = os.Stat(dist + "/index.html"); err != nil {
		log.Fatal("请先构建前端，或设置 TAIPU_WEB")
	}
	addr := os.Getenv("TAIPU_ADDR")
	if addr == "" {
		addr = "127.0.0.1:8080"
	}
	a := &app{db: db, attempts: make(map[string]counter)}
	server := &http.Server{Addr: addr, Handler: a.handler(dist), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 30 * time.Second, WriteTimeout: 30 * time.Second, IdleTimeout: 90 * time.Second}
	fmt.Printf("展馆 http://%s/  管理 http://%s/admin.html\n", addr, addr)
	log.Fatal(server.ListenAndServe())
}
