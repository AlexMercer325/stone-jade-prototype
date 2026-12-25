package main

import (
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"net"
	"net/http"
	"os"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-sql-driver/mysql"
	"golang.org/x/crypto/bcrypt"
)

type User struct {
	ID       int64  `json:"id"`
	Username string `json:"username"`
	Nickname string `json:"nickname"`
}
type credentials struct {
	Username string `json:"username"`
	Nickname string `json:"nickname"`
	Password string `json:"password"`
}
type counter struct {
	count int
	until time.Time
}

func (q *request) throttle() error {
	ip, _, _ := net.SplitHostPort(q.RemoteAddr)
	key := q.URL.Path + ":" + ip
	q.limitMu.Lock()
	defer q.limitMu.Unlock()
	now := time.Now()
	for k, v := range q.attempts {
		if now.After(v.until) {
			delete(q.attempts, k)
		}
	}
	v := q.attempts[key]
	if v.count >= 15 {
		return problem{429, "操作频繁，请稍后再试"}
	}
	if v.count == 0 {
		v.until = now.Add(time.Minute)
	}
	v.count++
	q.attempts[key] = v
	return nil
}
func validate(s string, min, max int) bool {
	n := utf8.RuneCountInString(strings.TrimSpace(s))
	return n >= min && n <= max
}
func passwordOK(s string) bool { return validate(s, 8, 72) && len(s) <= 72 }

var usernameRule = regexp.MustCompile("^[a-zA-Z0-9_]{3,32}$")
var dummyHash, _ = bcrypt.GenerateFromPassword([]byte("unavailable"), bcrypt.DefaultCost)

func randomID(size int) string {
	buf := make([]byte, size)
	rand.Read(buf)
	return hex.EncodeToString(buf)
}
func (q *request) cookieName() string { return "taipu_" + q.role }
func (q *request) token() []byte {
	c, err := q.Cookie(q.cookieName())
	if err != nil || len(c.Value) != 64 {
		return nil
	}
	sum := sha256.Sum256([]byte(c.Value))
	return sum[:]
}
func (q *request) setCookie(value string, seconds int) {
	http.SetCookie(q.ResponseWriter, &http.Cookie{Name: q.cookieName(), Value: value, Path: "/api/" + q.role, MaxAge: seconds, HttpOnly: true, SameSite: http.SameSiteLaxMode, Secure: q.TLS != nil || os.Getenv("TAIPU_SECURE_COOKIE") == "1"})
}
func (q *request) identify() error {
	token := q.token()
	if token == nil {
		return unauthorized
	}
	err := q.db.QueryRowContext(q.Context(), `SELECT u.id,u.username,u.nickname FROM sessions s JOIN users u ON s.user_id=u.id
 WHERE s.token_hash=? AND u.role=? AND s.expires_at>UTC_TIMESTAMP()`, token, q.role).Scan(&q.user.ID, &q.user.Username, &q.user.Nickname)
	if errors.Is(err, sql.ErrNoRows) {
		return unauthorized
	}
	return err
}
func currentUser(q *request) (any, error) {
	err := q.identify()
	if errors.Is(err, unauthorized) {
		return map[string]any{"user": nil}, nil
	}
	return map[string]any{"user": q.user}, err
}
func (q *request) startSession(tx *sql.Tx, id int64, token string) error {
	hash := sha256.Sum256([]byte(token))
	if _, err := tx.Exec("DELETE FROM sessions WHERE expires_at<=UTC_TIMESTAMP() OR token_hash=?", q.token()); err != nil {
		return err
	}
	_, err := tx.Exec("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL ? SECOND))", hash[:], id, q.ttl())
	return err
}
func (q *request) ttl() int {
	if q.role == "admin" {
		return 8 * 3600
	}
	return 7 * 86400
}
func register(q *request) (any, error) {
	if err := q.throttle(); err != nil {
		return nil, err
	}
	var v credentials
	if err := readJSON(q, &v); err != nil {
		return nil, err
	}
	v.Username = strings.TrimSpace(v.Username)
	v.Nickname = strings.TrimSpace(v.Nickname)
	if !usernameRule.MatchString(v.Username) {
		return nil, bad("用户名需为 3 至 32 位字母、数字或下划线")
	}
	if !passwordOK(v.Password) {
		return nil, bad("密码至少 8 个字符，最长 72 字节")
	}
	if v.Nickname == "" {
		v.Nickname = v.Username
	}
	if !validate(v.Nickname, 1, 32) {
		return nil, bad("昵称过长")
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(v.Password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}
	token := randomID(32)
	err = transact(q.Context(), q.db, func(tx *sql.Tx) error {
		res, err := tx.Exec("INSERT INTO users(username,nickname,password_hash,role) VALUES(?,?,?,'member')", v.Username, v.Nickname, hash)
		if err != nil {
			var duplicate *mysql.MySQLError
			if errors.As(err, &duplicate) && duplicate.Number == 1062 {
				return problem{409, "该用户名已被使用，请更换用户名"}
			}
			return err
		}
		id, err := res.LastInsertId()
		if err != nil {
			return err
		}
		q.user = User{id, v.Username, v.Nickname}
		return q.startSession(tx, id, token)
	})
	if err != nil {
		return nil, err
	}
	q.setCookie(token, q.ttl())
	return q.user, nil
}
func login(q *request) (any, error) {
	if err := q.throttle(); err != nil {
		return nil, err
	}
	var v credentials
	if err := readJSON(q, &v); err != nil {
		return nil, err
	}
	var hash []byte
	err := q.db.QueryRowContext(q.Context(), "SELECT id,username,nickname,password_hash FROM users WHERE username=? AND role=?", strings.TrimSpace(v.Username), q.role).Scan(&q.user.ID, &q.user.Username, &q.user.Nickname, &hash)
	if errors.Is(err, sql.ErrNoRows) {
		hash = dummyHash
	} else if err != nil {
		return nil, err
	}
	if bcrypt.CompareHashAndPassword(hash, []byte(v.Password)) != nil || q.user.ID == 0 || len(v.Password) > 72 {
		return nil, problem{401, "用户名或密码错误"}
	}
	token := randomID(32)
	err = transact(q.Context(), q.db, func(tx *sql.Tx) error {
		var id int64
		if err := tx.QueryRow("SELECT id FROM users WHERE id=? AND password_hash=? FOR UPDATE", q.user.ID, hash).Scan(&id); err != nil {
			return unauthorized
		}
		return q.startSession(tx, id, token)
	})
	if err != nil {
		return nil, err
	}
	q.setCookie(token, q.ttl())
	return q.user, nil
}
func logout(q *request) (any, error) {
	_, err := q.db.ExecContext(q.Context(), "DELETE FROM sessions WHERE token_hash=?", q.token())
	q.setCookie("", -1)
	return nil, err
}
func changePassword(q *request) (any, error) {
	if err := q.throttle(); err != nil {
		return nil, err
	}
	var v struct{ Old, Password string }
	if err := readJSON(q, &v); err != nil {
		return nil, err
	}
	if !passwordOK(v.Password) || v.Old == v.Password {
		return nil, bad("请输入与原密码不同的新密码，至少 8 个字符，最长 72 字节")
	}
	var hash []byte
	if err := q.db.QueryRowContext(q.Context(), "SELECT password_hash FROM users WHERE id=?", q.user.ID).Scan(&hash); err != nil {
		return nil, err
	}
	if bcrypt.CompareHashAndPassword(hash, []byte(v.Old)) != nil || len(v.Old) > 72 {
		return nil, bad("原密码不正确")
	}
	next, err := bcrypt.GenerateFromPassword([]byte(v.Password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}
	err = transact(q.Context(), q.db, func(tx *sql.Tx) error {
		res, err := tx.Exec("UPDATE users SET password_hash=? WHERE id=? AND password_hash=?", next, q.user.ID, hash)
		if err != nil {
			return err
		}
		if n, _ := res.RowsAffected(); n == 0 {
			return unauthorized
		}
		_, err = tx.Exec("DELETE FROM sessions WHERE user_id=?", q.user.ID)
		return err
	})
	if err == nil {
		q.setCookie("", -1)
	}
	return nil, err
}
