(() => {
  "use strict";
  const key = "taipu_business_v1";
  const seed = window.TAIPU_DATA;
  const halls = { stone: "奇石馆", jade: "翡翠馆" };
  const kinds = { series: "系列", product: "单品", raw: "原石" };
  const statuses = ["待处理", "跟进中", "已完成"];
  const html = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
  const title = item => item.name.split(" · ")[0];
  const price = item => item.kind === "raw" ? "联系客服" : "¥ " + Number(item.price).toLocaleString("zh-CN");
  const mask = value => {
    const s = String(value || "").trim();
    if (!s) return "客服代转";
    if (s.length < 6) return s[0] + "****";
    return s.slice(0, s.length >= 10 ? 3 : 2) + "****" + s.slice(s.length >= 10 ? -4 : -2);
  };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  const now = () => {
    const date = new Date();
    return new Date(date.getTime() - date.getTimezoneOffset()*60000).toISOString().slice(0,16).replace("T", " ");
  };

  function initial() {
    const items = Object.keys(kinds).flatMap(kind => seed[kind === "product" ? "products" : kind].map(item => ({
      ...item, kind, published: true,
      ...(kind === "raw" ? { image: "assets/images/" + item.id + ".webp" } : { buyer: seed.sales[item.id] || null })
    })));
    return {
      items,
      service: { name: "太璞客服", hours: "每日 09:00 至 18:00", contact: "太璞咨询台（演示）" },
      inquiries: [
        { id: "example-jade", itemId: "raw-jade-moss", realm: "jade", itemName: "苔青", kind: "raw", nickname: "南风", contact: "13000000012", message: "想看看另一侧的皮壳和自然光下的颜色。", created: "2026-10-23 14:16", status: "待处理" },
        { id: "example-stone", itemId: "raw-stone-amber", realm: "stone", itemName: "赤霞", kind: "raw", nickname: "松石", contact: "13000000085", message: "这块玛瑙原石可以预约到店看实物吗？", created: "2026-10-22 10:32", status: "待处理" },
        { id: "example-follow", itemId: "stone-peaks", realm: "stone", itemName: "万峰入砚", kind: "series", nickname: "栖山", contact: "13000000069", message: "想确认两件案石并排摆放的总宽度。", created: "2026-10-19 09:05", status: "跟进中", reply: "已收到您的问题，正在测量含底座的宽度。" }
      ]
    };
  }

  // 所有页面使用相同的数据版本。写入前重读，避免后台保存时覆盖前台新提交的咨询。
  function read() {
    try {
      return JSON.parse(localStorage.getItem(key) || "null") || initial();
    } catch {
      return initial();
    }
  }

  function save(change) {
    const db = read();
    change(db);
    localStorage.setItem(key, JSON.stringify(db));
    return db;
  }

  function members(item, db, publicOnly = false) {
    return (item.members || []).map(id => db.items.find(v => v.id === id && v.kind === "product" && v.realm === item.realm))
      .filter(v => v && (!publicOnly || v.published));
  }

  function image(item, db, publicOnly = false) {
    return item.kind === "series" ? members(item, db, publicOnly)[0]?.image : item.image;
  }

  function isVisible(item, db) {
    if (!item.published) return false;
    if (item.kind !== "series") return Boolean(item.image);
    const pieces = members(item, db, true);
    return pieces.length > 0 && pieces.length === item.members.length && pieces.every(p => p.image);
  }

  const visible = db => db.items.filter(v => isVisible(v, db));

  window.Taipu = { key, halls, kinds, statuses, html, title, price, mask, uid, now, initial, read, save, members, image, isVisible, visible };
})();
