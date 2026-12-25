package main

import (
	"bytes"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"net/http"

	_ "golang.org/x/image/webp"
)

func upload(q *request) (any, error) {
	data, err := io.ReadAll(http.MaxBytesReader(q.ResponseWriter, q.Body, 5<<20))
	if err != nil {
		return nil, bad("图片不能大于 5 兆字节")
	}
	cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || (format != "png" && format != "jpeg" && format != "webp") || cfg.Width > 6000 || cfg.Height > 6000 || cfg.Width*cfg.Height > 16000000 {
		return nil, bad("请选择有效的照片，长宽各不超过 6000 像素，总计不超过 1600 万像素")
	}
	if _, _, err = image.Decode(bytes.NewReader(data)); err != nil {
		return nil, bad("无法读取图片")
	}
	id := randomID(16)
	_, err = q.db.ExecContext(q.Context(), "INSERT INTO media(id,mime,content) VALUES(?,?,?)", id, "image/"+format, data)
	return map[string]string{"url": "/api/media/" + id}, err
}
func (a *app) media(w http.ResponseWriter, r *http.Request) {
	var mime string
	var data []byte
	if err := a.db.QueryRowContext(r.Context(), "SELECT mime,content FROM media WHERE id=?", r.PathValue("id")).Scan(&mime, &data); err != nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", mime)
	w.Header().Set("Cache-Control", "public,max-age=31536000,immutable")
	w.Write(data)
}
