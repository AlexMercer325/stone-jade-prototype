// 在同一个本机地址下预览展馆与管理页，便于两个标签页共享浏览器中的演示数据。
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const host = "127.0.0.1";
const port = 4173;
const base = "http://" + host + ":" + port;
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".woff2": "font/woff2",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".png": "image/png"
};

const server = http.createServer((request, response) => {
  if (!["GET", "HEAD"].includes(request.method)) return response.writeHead(405).end();
  const url = request.url.split("?")[0];
  const file = url === "/" ? "/index.html" : url;
  const type = types[path.extname(file)];
  if (!type || !/^\/(?:(?:admin|gallery|index)\.html|(?:css|js|assets\/(?:images|fonts))\/[\w-]+\.\w+)$/.test(file)) {
    return response.writeHead(404).end();
  }
  fs.readFile(path.join(__dirname, file), (error, data) => {
    if (error) return response.writeHead(404).end();
    response.writeHead(200, {"Content-Type": type, "Cache-Control": "no-store"});
    response.end(request.method === "HEAD" ? undefined : data);
  });
});
server.on("error", error => {
  if (error.code !== "EADDRINUSE") throw error;
  console.error("端口已占用，请检查是否已在预览 " + base);
  process.exitCode = 1;
});
server.listen(port, host, () => {
  console.log("太璞展馆   " + base + "/");
  console.log("展馆管理   " + base + "/admin.html");
  console.log("按 Ctrl+C 停止本地预览");
});
