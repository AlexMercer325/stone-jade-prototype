package main

import (
	"database/sql"
	"strings"
	"time"
)

type Inquiry struct {
	ID       string `json:"id"`
	ItemID   string `json:"itemId"`
	ItemName string `json:"itemName"`
	Kind     string `json:"kind"`
	Realm    string `json:"realm"`
	Nickname string `json:"nickname"`
	Contact  string `json:"contact"`
	Message  string `json:"message"`
	Created  string `json:"created"`
	Reply    string `json:"reply"`
	Status   string `json:"status"`
}

func inquiries(tx *sql.Tx, userID int64) ([]Inquiry, error) {
	query := `SELECT id,COALESCE(item_id,''),item_name,kind,realm,nickname,contact,message,DATE_FORMAT(created_at,'%Y-%m-%d %H:%i'),reply,status
 FROM inquiries WHERE (?=0 OR user_id=?) ORDER BY created_at DESC,id DESC`
	rows, err := tx.Query(query, userID, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	list := []Inquiry{}
	for rows.Next() {
		var v Inquiry
		if err = rows.Scan(&v.ID, &v.ItemID, &v.ItemName, &v.Kind, &v.Realm, &v.Nickname, &v.Contact, &v.Message, &v.Created, &v.Reply, &v.Status); err != nil {
			return nil, err
		}
		list = append(list, v)
	}
	return list, rows.Err()
}

type purchase struct {
	ID    string  `json:"id"`
	Name  string  `json:"name"`
	Kind  string  `json:"kind"`
	Price float64 `json:"price"`
	Date  string  `json:"date"`
}

func memberState(q *request) (any, error) {
	uid := q.user.ID
	fav := []string{}
	orders := []purchase{}
	var msgs []Inquiry
	err := transact(q.Context(), q.db, func(tx *sql.Tx) error {
		rows, err := tx.Query("SELECT f.item_id FROM favorites f JOIN items i ON f.item_id=i.id WHERE user_id=? AND "+visibleSQL+" ORDER BY f.created_at DESC", uid)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			var id string
			if err = rows.Scan(&id); err != nil {
				return err
			}
			fav = append(fav, id)
		}
		if err = rows.Err(); err != nil {
			return err
		}
		buys, err := tx.Query("SELECT s.item_id,i.name,i.price,i.kind,DATE_FORMAT(s.sold_on,'%Y-%m-%d') FROM sales s JOIN items i ON s.item_id=i.id WHERE user_id=? ORDER BY s.sold_on DESC", uid)
		if err != nil {
			return err
		}
		defer buys.Close()
		for buys.Next() {
			var v purchase
			if err = buys.Scan(&v.ID, &v.Name, &v.Price, &v.Kind, &v.Date); err != nil {
				return err
			}
			orders = append(orders, v)
		}
		if err = buys.Err(); err != nil {
			return err
		}
		msgs, err = inquiries(tx, uid)
		return err
	})
	return map[string]any{"favorites": fav, "inquiries": msgs, "orders": orders}, err
}
func setFavorite(q *request) (any, error) {
	id := q.PathValue("id")
	if q.Method == "DELETE" {
		_, err := q.db.ExecContext(q.Context(), "DELETE FROM favorites WHERE user_id=? AND item_id=?", q.user.ID, id)
		return nil, err
	}
	res, err := q.db.ExecContext(q.Context(), "INSERT INTO favorites(user_id,item_id) SELECT ?,i.id FROM items i WHERE i.id=? AND "+visibleSQL+" ON DUPLICATE KEY UPDATE item_id=i.id", q.user.ID, id)
	if err != nil {
		return nil, err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return nil, notFound
	}
	return nil, nil
}
func ask(q *request) (any, error) {
	if err := q.throttle(); err != nil {
		return nil, err
	}
	var v struct{ ItemID, Nickname, Contact, Message string }
	if err := readJSON(q, &v); err != nil {
		return nil, err
	}
	v.Nickname = strings.TrimSpace(v.Nickname)
	v.Contact = strings.TrimSpace(v.Contact)
	v.Message = strings.TrimSpace(v.Message)
	if !validate(v.Nickname, 1, 32) || !validate(v.Contact, 3, 64) || !validate(v.Message, 1, 500) {
		return nil, bad("请检查昵称、联系方式和咨询内容")
	}
	res, err := q.db.ExecContext(q.Context(), `INSERT INTO inquiries(id,user_id,item_id,item_name,kind,realm,nickname,contact,message,created_at)
 SELECT ?,?,i.id,SUBSTRING_INDEX(i.name,' · ',1),i.kind,i.realm,?,?,?,? FROM items i WHERE i.id=? AND `+visibleSQL,
		randomID(16), q.user.ID, v.Nickname, v.Contact, v.Message, time.Now().Format("2006-01-02 15:04:05"), v.ItemID)
	if err != nil {
		return nil, err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return nil, notFound
	}
	return nil, nil
}
func answer(q *request) (any, error) {
	var v struct{ Reply, Status string }
	if err := readJSON(q, &v); err != nil {
		return nil, err
	}
	v.Reply = strings.TrimSpace(v.Reply)
	if !validate(v.Reply, 0, 500) || (v.Status != "待处理" && v.Status != "跟进中" && v.Status != "已完成") {
		return nil, bad("请检查回复与状态")
	}
	if v.Status == "待处理" && v.Reply != "" {
		v.Status = "跟进中"
	}
	res, err := q.db.ExecContext(q.Context(), "UPDATE inquiries SET reply=?,status=? WHERE id=?", v.Reply, v.Status, q.PathValue("id"))
	if err != nil {
		return nil, err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return nil, notFound
	}
	return nil, nil
}
func serviceSettings(q *request) (any, error) {
	var s Service
	if err := readJSON(q, &s); err != nil {
		return nil, err
	}
	if !validate(s.Name, 1, 32) || !validate(s.Contact, 1, 120) || !validate(s.Hours, 1, 64) {
		return nil, bad("请填写客服信息")
	}
	_, err := q.db.ExecContext(q.Context(), "UPDATE settings SET name=?,contact=?,hours=? WHERE id=1", strings.TrimSpace(s.Name), strings.TrimSpace(s.Contact), strings.TrimSpace(s.Hours))
	return nil, err
}
