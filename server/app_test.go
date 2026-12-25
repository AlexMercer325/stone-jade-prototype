package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/go-sql-driver/mysql"
)

func TestMask(t *testing.T) {
	if mask("13000000039") != "130****0039" || mask("微信号") != "****" {
		t.Fatal("bad masking")
	}
}

// Use a dedicated schema. Never reset a database used by the application.
func TestBusinesses(t *testing.T) {
	dsn := os.Getenv("TAIPU_TEST_DSN")
	if dsn == "" {
		t.Skip("set TAIPU_TEST_DSN to an isolated database ending in _test")
	}
	cfg, err := mysql.ParseDSN(dsn)
	if err != nil || !strings.HasSuffix(cfg.DBName, "_test") || dsn == os.Getenv("TAIPU_DSN") {
		t.Fatal("test schema required")
	}
	db, err := openDB(dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	for _, table := range []string{"inquiries", "favorites", "sales", "series_members", "items", "media", "sessions", "users", "settings"} {
		if _, err = db.Exec("DROP TABLE IF EXISTS " + table); err != nil {
			t.Fatal(err)
		}
	}
	t.Setenv("TAIPU_INITIAL_PASSWORD", "admin123")
	t.Setenv("TAIPU_SECURE_COOKIE", "")
	if err = migrate(db); err != nil {
		t.Fatal(err)
	}
	a := &app{db: db, attempts: map[string]counter{}}
	s := httptest.NewServer(a.handler(t.TempDir()))
	defer s.Close()
	newClient := func() *http.Client { jar, _ := cookiejar.New(nil); return &http.Client{Jar: jar} }
	c, other := newClient(), newClient()
	call := func(client *http.Client, method, path string, payload any, status int) map[string]any {
		t.Helper()
		data, err := json.Marshal(payload)
		if err != nil {
			t.Fatal(err)
		}
		req, err := http.NewRequest(method, s.URL+"/api/"+path, bytes.NewReader(data))
		if err != nil {
			t.Fatal(err)
		}
		req.Header.Set("Content-Type", "application/json")
		res, err := client.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		var v map[string]any
		if err = json.NewDecoder(res.Body).Decode(&v); err != nil {
			t.Fatal(err)
		}
		if res.StatusCode != status {
			t.Fatalf("%s %s want %d got %d %v", method, path, status, res.StatusCode, v["error"])
		}
		return v
	}
	get := func(path string) map[string]any { return call(c, "GET", path, nil, 200) }
	public := get("catalog")
	data, _ := json.Marshal(public)
	if len(public["items"].([]any)) != 16 || bytes.Contains(data, []byte("13000000039")) || !bytes.Contains(data, []byte("130****0039")) {
		t.Fatal("catalog privacy")
	}
	admin := map[string]string{"username": "admin", "password": "admin123"}
	user := map[string]string{"username": "qa_reader", "password": "test-password", "nickname": "小王"}
	call(c, "GET", "admin/state", nil, 401)
	call(c, "POST", "member/login", admin, 401)
	call(c, "POST", "member/register", map[string]string{"role": "admin", "username": "other", "password": "pass1234"}, 400)
	me := call(c, "POST", "member/register", user, 200)
	call(c, "POST", "member/register", user, 409)
	call(c, "GET", "admin/state", nil, 401)
	call(c, "POST", "admin/login", user, 401)
	call(c, "POST", "admin/login", admin, 200)
	get("admin/state")
	call(c, "POST", "admin/media", map[string]string{"image": "invalid"}, 400)
	imageData, err := os.ReadFile("../assets/images/raw-stone-ink.webp")
	if err != nil {
		t.Fatal(err)
	}
	upload, err := c.Post(s.URL+"/api/admin/media", "image/webp", bytes.NewReader(imageData))
	if err != nil {
		t.Fatal(err)
	}
	var media struct{ URL string }
	if err = json.NewDecoder(upload.Body).Decode(&media); err != nil || upload.StatusCode != 200 || media.URL == "" {
		t.Fatal("upload failed")
	}
	upload.Body.Close()
	img, err := other.Get(s.URL + media.URL)
	if err != nil {
		t.Fatal(err)
	}
	got, err := io.ReadAll(img.Body)
	img.Body.Close()
	if err != nil || img.Header.Get("Content-Type") != "image/webp" || !bytes.Equal(got, imageData) {
		t.Fatal("stored image content mismatch")
	}
	series := map[string]any{"kind": "series", "name": "组合验收", "realm": "stone", "price": 10800, "published": true, "members": []string{"jade-bangle-01"}}
	call(c, "POST", "admin/items", series, 400)
	series["members"] = []string{"stone-lingbi-01", "stone-gobi-03"}
	group := call(c, "POST", "admin/items", series, 200)
	groupID := group["id"].(string)
	call(c, "DELETE", "admin/items/stone-lingbi-01", nil, 409)
	call(c, "DELETE", "admin/items/"+groupID, nil, 200)
	call(c, "PUT", "admin/service", map[string]string{"name": "测试客服", "hours": "每天", "contact": "演示联系"}, 200)
	if get("catalog")["service"].(map[string]any)["name"] != "测试客服" {
		t.Fatal("service not updated")
	}
	call(c, "PUT", "member/favorites/jade-bangle-01", nil, 200)
	call(c, "PUT", "member/favorites/jade-bangle-01", nil, 200)
	msg := map[string]string{"itemId": "raw-jade-moss", "nickname": "小王", "contact": "sample123", "message": "查看原石细节"}
	call(c, "POST", "member/inquiries", msg, 200)
	inbox := get("member/state")["inquiries"].([]any)
	if len(inbox) != 1 {
		t.Fatal("wrong inbox")
	}
	mid := inbox[0].(map[string]any)["id"].(string)
	call(c, "PUT", "admin/inquiries/"+mid, map[string]string{"status": "已完成", "reply": "好的"}, 200)
	if get("member/state")["inquiries"].([]any)[0].(map[string]any)["reply"] != "好的" {
		t.Fatal("reply")
	}
	sale := map[string]any{"nickname": "小王", "contact": "13000000001", "date": "2024-01-01", "userId": me["id"]}
	call(c, "POST", "admin/items/raw-jade-moss/sale", sale, 400)
	call(c, "POST", "admin/items/jade-bangle-01/sale", sale, 200)
	if len(get("member/state")["orders"].([]any)) != 1 {
		t.Fatal("order")
	}
	call(other, "POST", "member/register", map[string]string{"username": "other_member", "password": "pass1234"}, 200)
	separate := call(other, "GET", "member/state", nil, 200)
	for _, key := range []string{"favorites", "orders", "inquiries"} {
		if len(separate[key].([]any)) != 0 {
			t.Fatalf("leaked %s", key)
		}
	}
	call(c, "DELETE", "admin/items/jade-bangle-01/sale", nil, 200)
	saleItem := "admin/items/jade-bangle-01/publication"
	call(c, "PUT", saleItem, map[string]bool{"published": false}, 200)
	if len(get("catalog")["items"].([]any)) != 14 {
		t.Fatal("series suppression")
	}
	call(c, "PUT", saleItem, map[string]bool{"published": true}, 200)
	newItem := map[string]any{"kind": "raw", "realm": "stone", "category": "玛瑙", "image": media.URL, "name": "新原石", "published": true}
	res := call(c, "POST", "admin/items", newItem, 200)
	path := "admin/items/" + res["id"].(string)
	newItem["name"] = "山石"
	call(c, "PUT", path, newItem, 200)
	newItem["price"] = 5
	call(c, "PUT", path, newItem, 400)
	call(c, "DELETE", path, nil, 200)
	call(c, "PUT", "admin/password", map[string]string{"old": "admin123", "password": "different-345"}, 200)
	call(c, "GET", "admin/state", nil, 401)
	if err = migrate(db); err != nil {
		t.Fatal(err)
	}
	call(c, "POST", "admin/login", admin, 401)
	admin["password"] = "different-345"
	call(c, "POST", "admin/login", admin, 200)
	call(c, "POST", "admin/logout", nil, 200)
	call(c, "GET", "admin/state", nil, 401)
	if len(get("member/state")["favorites"].([]any)) != 1 {
		t.Fatal("member session lost")
	}
	call(c, "POST", "member/logout", nil, 200)
	call(c, "GET", "member/state", nil, 401)
	call(c, "POST", "member/login", user, 200)
	if len(get("member/state")["favorites"].([]any)) != 1 {
		t.Fatal("favorites lost")
	}
}
