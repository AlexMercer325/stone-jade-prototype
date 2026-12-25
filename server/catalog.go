package main

import (
	"database/sql"
	"errors"
	"fmt"
	"math"
	"regexp"
	"strings"
	"time"
)

type Buyer struct {
	Nickname string `json:"nickname"`
	Contact  string `json:"contact"`
	Date     string `json:"date,omitempty"`
	UserID   int64  `json:"userId,omitempty"`
}
type Item struct {
	ID         string   `json:"id"`
	Kind       string   `json:"kind"`
	Realm      string   `json:"realm"`
	Name       string   `json:"name"`
	Price      *float64 `json:"price,omitempty"`
	Published  bool     `json:"published"`
	Image      string   `json:"image"`
	Scene      string   `json:"scene,omitempty"`
	Summary    string   `json:"summary"`
	Category   string   `json:"category"`
	Origin     string   `json:"origin"`
	Weight     string   `json:"weight"`
	Dimensions string   `json:"dimensions"`
	Grade      string   `json:"grade"`
	Mounting   string   `json:"mounting"`
	CertNo     string   `json:"certNo"`
	Stock      int      `json:"stock"`
	Featured   bool     `json:"featured"`
	Members    []string `json:"members"`
	Buyer      *Buyer   `json:"buyer,omitempty"`
}
type Service struct {
	Name    string `json:"name"`
	Contact string `json:"contact"`
	Hours   string `json:"hours"`
}
type State struct {
	Items     []Item    `json:"items"`
	Service   Service   `json:"service"`
	Inquiries []Inquiry `json:"inquiries,omitempty"`
	Members   []User    `json:"members,omitempty"`
}

func mask(contact string) string {
	x := []rune(strings.TrimSpace(contact))
	switch {
	case len(x) >= 10:
		return string(x[:3]) + "****" + string(x[len(x)-4:])
	case len(x) >= 6:
		return string(x[:2]) + "****" + string(x[len(x)-2:])
	default:
		return "****"
	}
}

const visibleSQL = ` i.published=1 AND (i.kind!='series' OR
 (EXISTS(SELECT 1 FROM series_members m WHERE m.series_id=i.id) AND
 NOT EXISTS(SELECT 1 FROM series_members m JOIN items p ON p.id=m.item_id WHERE m.series_id=i.id AND p.published=0))) `

func listItems(tx *sql.Tx, admin bool) ([]Item, error) {
	query := `SELECT i.id,i.kind,i.realm,i.name,i.price,i.published,i.image,i.scene,i.summary,
  i.category,i.origin,i.weight,i.dimensions,i.grade,i.mounting,COALESCE(i.cert_no,''),i.stock,i.featured,
  COALESCE(s.nickname,''),COALESCE(s.contact,''),COALESCE(DATE_FORMAT(s.sold_on,'%Y-%m-%d'),''),COALESCE(s.user_id,0)
  FROM items i LEFT JOIN sales s ON s.item_id=i.id`
	if !admin {
		query += " WHERE " + visibleSQL
	}
	rows, err := tx.Query(query + " ORDER BY i.position")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := []Item{}
	index := map[string]int{}
	for rows.Next() {
		var v Item
		var b Buyer
		if err := rows.Scan(&v.ID, &v.Kind, &v.Realm, &v.Name, &v.Price, &v.Published, &v.Image, &v.Scene, &v.Summary,
			&v.Category, &v.Origin, &v.Weight, &v.Dimensions, &v.Grade, &v.Mounting, &v.CertNo, &v.Stock, &v.Featured,
			&b.Nickname, &b.Contact, &b.Date, &b.UserID); err != nil {
			return nil, err
		}
		if b.Nickname != "" {
			if !admin {
				b.Contact = mask(b.Contact)
				b.UserID = 0
				b.Date = ""
			}
			v.Buyer = &b
		}
		v.Members = []string{}
		index[v.ID] = len(result)
		result = append(result, v)
	}
	if err = rows.Err(); err != nil {
		return nil, err
	}
	links, err := tx.Query("SELECT series_id,item_id FROM series_members ORDER BY series_id,position")
	if err != nil {
		return nil, err
	}
	defer links.Close()
	for links.Next() {
		var sid, pid string
		if err = links.Scan(&sid, &pid); err != nil {
			return nil, err
		}
		s, ok := index[sid]
		p, ok2 := index[pid]
		if ok && ok2 {
			result[s].Members = append(result[s].Members, pid)
			if len(result[s].Members) == 1 {
				result[s].Image = result[p].Image
			}
		}
	}
	return result, links.Err()
}
func catalog(q *request) (any, error)    { return state(q, false) }
func adminState(q *request) (any, error) { return state(q, true) }
func state(q *request, admin bool) (any, error) {
	var data State
	err := transact(q.Context(), q.db, func(tx *sql.Tx) error {
		var err error
		if data.Items, err = listItems(tx, admin); err != nil {
			return err
		}
		if err = tx.QueryRow("SELECT name,contact,hours FROM settings WHERE id=1").Scan(&data.Service.Name, &data.Service.Contact, &data.Service.Hours); err != nil {
			return err
		}
		if !admin {
			return nil
		}
		if data.Inquiries, err = inquiries(tx, 0); err != nil {
			return err
		}
		rows, err := tx.Query("SELECT id,username,nickname FROM users WHERE role='member' ORDER BY id DESC")
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			var u User
			if err = rows.Scan(&u.ID, &u.Username, &u.Nickname); err != nil {
				return err
			}
			data.Members = append(data.Members, u)
		}
		return rows.Err()
	})
	return data, err
}

// position > 0 for initial data, 0 for a new entry, -1 for edits.
func writeItem(tx *sql.Tx, v Item, position int) error {
	args := []any{v.Kind, v.Realm, v.Name, v.Price, v.Published, v.Image, v.Scene, v.Summary, v.Category, v.Origin, v.Weight, v.Dimensions, v.Grade, v.Mounting, v.CertNo, v.Stock, v.Featured}
	const values = `kind=?,realm=?,name=?,price=?,published=?,image=?,scene=?,summary=?,category=?,origin=?,weight=?,dimensions=?,grade=?,mounting=?,cert_no=NULLIF(?,''),stock=?,featured=?`
	var err error
	if position < 0 {
		_, err = tx.Exec("UPDATE items SET "+values+" WHERE id=?", append(args, v.ID)...)
	} else {
		_, err = tx.Exec("INSERT INTO items SET "+values+",id=?,position=NULLIF(?,0)", append(args, v.ID, position)...)
	}
	return err
}
func writeMembers(tx *sql.Tx, v Item) error {
	if v.Kind != "series" {
		return nil
	}
	if _, err := tx.Exec("DELETE FROM series_members WHERE series_id=?", v.ID); err != nil {
		return err
	}
	for i, id := range v.Members {
		if _, err := tx.Exec("INSERT INTO series_members(series_id,item_id,position) VALUES (?,?,?)", v.ID, id, i); err != nil {
			return err
		}
	}
	return nil
}

var assetPath = regexp.MustCompile("^/assets/images/[a-zA-Z0-9_-]+[.](webp|png|jpg|jpeg)$")
var uploaded = regexp.MustCompile("^/api/media/[a-f0-9]{32}$")

func validImage(tx *sql.Tx, path string) bool {
	if assetPath.MatchString(path) {
		return true
	}
	var id string
	return uploaded.MatchString(path) && tx.QueryRow("SELECT id FROM media WHERE id=?", strings.TrimPrefix(path, "/api/media/")).Scan(&id) == nil
}
func validateItem(tx *sql.Tx, v *Item) error {
	v.Name = strings.TrimSpace(v.Name)
	v.Category = strings.TrimSpace(v.Category)
	v.CertNo = strings.TrimSpace(v.CertNo)
	if (v.Realm != "jade" && v.Realm != "stone") || (v.Kind != "product" && v.Kind != "series" && v.Kind != "raw") {
		return bad("展馆或展品类型无效")
	}
	if !validate(v.Name, 1, 90) || !validate(v.Summary, 0, 500) || !validate(v.Weight, 0, 60) || !validate(v.CertNo, 0, 64) || !validate(v.Dimensions, 0, 100) || !validate(v.Mounting, 0, 100) || !validate(v.Grade, 0, 100) || !validate(v.Origin, 0, 100) {
		return bad("请检查展品名称和各项长度")
	}
	if v.Kind == "raw" {
		if v.Price != nil {
			return bad("原石无需定价")
		}
	} else if v.Price == nil || *v.Price < 0.01 || *v.Price > 999999999999.99 || math.Abs(*v.Price*100-math.Round(*v.Price*100)) > 0.01 {
		return bad("请填写有效价格")
	}
	if v.Kind == "series" {
		v.Image = ""
		v.Scene = ""
		if len(v.Members) < 1 || len(v.Members) > 100 {
			return bad("请选择 1 至 100 件单品")
		}
		seen := map[string]bool{}
		for _, id := range v.Members {
			if seen[id] {
				return bad("请勿重复选择单品")
			}
			seen[id] = true
			var on bool
			err := tx.QueryRow("SELECT published FROM items WHERE id=? AND kind='product' AND realm=? FOR UPDATE", id, v.Realm).Scan(&on)
			if errors.Is(err, sql.ErrNoRows) {
				return bad("只能选择本馆单品")
			}
			if err != nil {
				return err
			}
			if v.Published && !on {
				return bad("请先上架关联的单品")
			}
		}
	} else {
		if !validate(v.Category, 1, 48) || v.Category == "全部" {
			return bad("请输入有效分类")
		}
		if !validImage(tx, v.Image) {
			return bad("请选择或上传图片")
		}
		if v.Scene != "" && !assetPath.MatchString(v.Scene) {
			return bad("特写图无效")
		}
	}
	if v.Kind != "product" {
		v.Stock = 0
		v.CertNo = ""
		v.Featured = false
		v.Scene = ""
	}
	if v.Kind == "product" && (v.Stock < 1 || v.Stock > 9999) {
		return bad("库存范围为 1 至 9999 件")
	}
	return nil
}
func saveItem(q *request) (any, error) {
	var v Item
	if err := readJSON(q, &v); err != nil {
		return nil, err
	}
	if v.Buyer != nil {
		return nil, bad("请在售出记录中登记买家")
	}
	id := q.PathValue("id")
	err := transact(q.Context(), q.db, func(tx *sql.Tx) error {
		pos := 0
		if id != "" {
			var realm, kind string
			if err := tx.QueryRow("SELECT realm,kind FROM items WHERE id=? FOR UPDATE", id).Scan(&realm, &kind); err != nil {
				return err
			}
			if v.Kind != kind || v.Realm != realm {
				return bad("展品类型与所属馆不可修改")
			}
			v.ID = id
			pos = -1
		} else {
			v.ID = v.Kind + "-" + randomID(12)
		}
		if v.Kind == "product" && strings.TrimSpace(v.CertNo) == "" {
			v.CertNo = "太璞" + fmt.Sprintf("%d", time.Now().UnixNano())
		}
		if err := validateItem(tx, &v); err != nil {
			return err
		}
		if err := writeItem(tx, v, pos); err != nil {
			return err
		}
		return writeMembers(tx, v)
	})
	return map[string]string{"id": v.ID}, err
}
func publish(q *request) (any, error) {
	var v struct{ Published bool }
	if err := readJSON(q, &v); err != nil {
		return nil, err
	}
	id := q.PathValue("id")
	return nil, transact(q.Context(), q.db, func(tx *sql.Tx) error {
		res, err := tx.Exec("UPDATE items SET published=? WHERE id=?", v.Published, id)
		if err != nil {
			return err
		}
		if n, _ := res.RowsAffected(); n == 0 {
			return notFound
		}
		if v.Published {
			var n int
			if err = tx.QueryRow("SELECT COUNT(*) FROM items i WHERE i.id=? AND "+visibleSQL, id).Scan(&n); err != nil {
				return err
			}
			if n == 0 {
				return bad("请先上架该系列的全部单品")
			}
		}
		return nil
	})
}
func deleteItem(q *request) (any, error) {
	id := q.PathValue("id")
	res, err := q.db.ExecContext(q.Context(), "DELETE FROM items WHERE id=?", id)
	if err != nil {
		return nil, err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return nil, notFound
	}
	return nil, nil
}
func saveSale(q *request) (any, error) {
	id := q.PathValue("id")
	if q.Method == "DELETE" {
		res, err := q.db.ExecContext(q.Context(), "DELETE FROM sales WHERE item_id=?", id)
		if err != nil {
			return nil, err
		}
		if n, _ := res.RowsAffected(); n == 0 {
			return nil, notFound
		}
		return nil, nil
	}
	var b Buyer
	if err := readJSON(q, &b); err != nil {
		return nil, err
	}
	b.Nickname = strings.TrimSpace(b.Nickname)
	b.Contact = strings.TrimSpace(b.Contact)
	date, err := time.ParseInLocation("2006-01-02", b.Date, time.Local)
	if err != nil || date.After(time.Now()) || date.Year() < 1000 || !validate(b.Nickname, 1, 32) || !validate(b.Contact, 3, 64) {
		return nil, bad("请检查昵称、联系方式与售出日期")
	}
	return nil, transact(q.Context(), q.db, func(tx *sql.Tx) error {
		var kind string
		if err := tx.QueryRow("SELECT kind FROM items WHERE id=? FOR UPDATE", id).Scan(&kind); err != nil {
			return err
		}
		if kind == "raw" {
			return bad("原石仅接受咨询")
		}
		if b.UserID != 0 {
			var n int
			if err := tx.QueryRow("SELECT COUNT(*) FROM users WHERE id=? AND role='member'", b.UserID).Scan(&n); err != nil {
				return err
			}
			if n == 0 {
				return bad("会员不存在")
			}
		}
		sqlText := "INSERT INTO sales SET nickname=?,contact=?,sold_on=?,user_id=NULLIF(?,0),item_id=?"
		if q.Method == "PUT" {
			sqlText = "UPDATE sales SET nickname=?,contact=?,sold_on=?,user_id=NULLIF(?,0) WHERE item_id=?"
		}
		res, err := tx.Exec(sqlText, b.Nickname, b.Contact, b.Date, b.UserID, id)
		if err != nil {
			return err
		}
		if n, _ := res.RowsAffected(); n == 0 {
			return notFound
		}
		return nil
	})
}
