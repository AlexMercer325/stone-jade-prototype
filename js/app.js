(function () {
  "use strict";

  const lib = window.Taipu;
  const { html: escapeHtml, title, price, halls, kinds } = lib;
  const STORAGE_KEYS = { WISHLIST: "taipu_wishlist_v1", ORDERS: "taipu_orders_v1" };
  const state = {
    realm: document.body.dataset.realm,
    category: "全部", priceRange: "all", sortBy: "featured", searchQuery: "",
    wishlist: [], orders: [], workId: "", seriesId: "", pieceId: ""
  };
  let db = lib.read();
  let items = lib.visible(db);

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  function loadStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveStorage(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // Ignore storage quota / private mode failures
    }
  }

  function formatPrice(num) {
    return "¥ " + Number(num).toLocaleString("zh-CN");
  }

  // 中文编号只用于展示，查询和本地藏单沿用原始档案编号。
  function displayCertNo(code) {
    return code.replace(/^TP-ST-/, "太璞石字").replace(/^NGTC-JD-/, "太璞玉字");
  }

  function normalizeCertNo(value) {
    return value.trim().toUpperCase().replace(/^太璞石字/, "TP-ST-").replace(/^(太璞|国检)玉字/, "NGTC-JD-");
  }


  const getProductById = id => items.find(item => item.id === id);
  const getHallProducts = (kind = "product") => items.filter(v => v.realm === state.realm && v.kind === kind);
  const picture = item => lib.image(item, db, true);
  const sold = item => item.buyer ? ' data-sold' : '';
  const stamp = (item, piece) => {
    const label = item.buyer ? "已售出" : piece?.buyer ? "单品已售出" : "";
    return label ? `<span class="sold-stamp">${label}</span>` : "";
  };
  const backdrop = src => escapeHtml(new URL(src, document.baseURI).href.replaceAll("'", "%27"));

  function renderGallery() {
    const hall = halls[state.realm];
    document.title = "太璞 · " + hall;
    $("#hallTitle").textContent = hall;
    initWorkIndex();
    const cover = items.find(v => v.realm !== state.realm && v.kind === "product");
    $(".edge-picture").src = cover?.scene || cover?.image || "assets/images/entrance-" + (state.realm === "jade" ? "stone" : "jade") + ".webp";
    $(".edge-preview").toggleAttribute("data-sold", Boolean(cover?.buyer));
    renderSpotlight();
    renderMallControls();
    renderMallGrid();
    renderRaw();
  }

  // 将另一馆的首图从屏幕边缘展开，普通链接仍支持本地文件和新标签页。
  function initGalleryEdge() {
    const other = state.realm === "stone" ? "jade" : "stone";
    const edge = $("#galleryEdge");
    edge.href = "gallery.html?hall=" + other;
    edge.setAttribute("aria-label", "切换到" + halls[other]);
    $(".edge-label", edge).textContent = halls[other];

    edge.addEventListener("click", async event => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
          event.defaultPrevented || !edge.getAnimations || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      event.preventDefault();
      if (edge.classList.contains("is-switching")) return;
      edge.classList.add("is-switching");
      const slide = edge.getAnimations().find(animation => animation.transitionProperty === "width");
      if (slide) await slide.finished.catch(() => {});
      window.location.assign(edge.href);
    });
    window.addEventListener("pageshow", () => edge.classList.remove("is-switching"));
  }

  function initWorkIndex() {
    // 展厅只展示前四件特写，新增单品随列表滚动加载。
    const works = getHallProducts().slice(0, 4);
    const caption = $("#workCaption");
    const labels = $("#workIndex");
    const scenes = $("#workScenes");
    labels.replaceChildren();
    scenes.replaceChildren();
    caption.hidden = !works.length;
    if (!works.length) {
      labels.textContent = "暂无展品";
      return;
    }
    let active = -1;

    function select(index) {
      if (active === index) return;
      active = index;
      const item = works[index];
      works.forEach((_, i) => {
        scenes.children[i].classList.toggle("is-active", i === index);
        labels.children[i].setAttribute("aria-pressed", String(i === index));
      });
      caption.dataset.inspectId = item.id;
      state.workId = item.id;
      scenes.toggleAttribute("data-sold", Boolean(item.buyer));
      $(".hero-stamp").hidden = !item.buyer;
    }

    const watermark = document.createElement("span");
    watermark.className = "sold-stamp hero-stamp";
    watermark.textContent = "已售出";
    works.forEach((item, index) => {
      const image = new Image();
      image.fetchPriority = index === 0 ? "high" : "auto";
      image.src = item.scene || item.image;
      image.alt = "";
      scenes.append(image);

      const button = document.createElement("button");
      button.type = "button";
      button.textContent = title(item);
      button.toggleAttribute("data-sold", Boolean(item.buyer));
      if (item.buyer) button.setAttribute("aria-label", title(item) + "，已售出");
      button.addEventListener("pointerenter", event => {
        if (event.pointerType === "mouse") select(index);
      });
      button.addEventListener("focus", () => {
        if (button.matches(":focus-visible")) select(index);
      });
      button.addEventListener("click", () => {
        if (active === index) openProductModal(item.id);
        else select(index);
      });
      labels.append(button);
    });
    scenes.append(watermark);
    select(Math.max(0, works.findIndex(v => v.id === state.workId)));
  }


  function renderSpotlight(step = 0) {
    const all = getHallProducts("series");
    const section = $("#spotlight");
    const visual = $("#spotlightVisual");
    const img = $("#spotlightImg");
    $("#seriesSwitch").hidden = all.length < 2;
    $(".spotlight-footer").hidden = !all.length;
    visual.querySelector(".sold-stamp")?.remove();
    visual.removeAttribute("data-sold");
    if (!all.length) {
      img.removeAttribute("src");
      img.alt = "";
      visual.style.removeProperty("--artwork");
      section.removeAttribute("data-sold");
      $("#spotlightTitle").textContent = "暂无系列";
      $("#spotlightStory").textContent = $("#spotlightMeta").textContent = $("#seriesPieces").textContent = "";
      return;
    }
    const index = (Math.max(0, all.findIndex(v => v.id === state.seriesId)) + step + all.length) % all.length;
    const item = all[index];
    if (state.seriesId !== item.id) state.pieceId = "";
    state.seriesId = item.id;
    const pieces = lib.members(item, db, true);
    const number = n => String(n).padStart(2, "0");
    $("#seriesIndex").textContent = number(index + 1) + " / " + number(all.length);
    $("#spotlightTitle").textContent = item.name;
    $("#spotlightStory").textContent = item.summary;
    $("#spotlightPrice").textContent = price(item);
    $("#spotlightInspectBtn").dataset.inspectId = item.id;
    section.toggleAttribute("data-sold", Boolean(item.buyer));
    visual.toggleAttribute("data-cutout", item.realm === "jade");
    const strip = $("#seriesPieces");
    strip.innerHTML = pieces.map(p => `<button type="button"${sold(p)} aria-label="展示${escapeHtml(title(p))}${p.buyer ? "，已售出" : ""}"><img src="${escapeHtml(p.image)}" alt="">${item.buyer ? "" : stamp(p)}</button>`).join("");
    function display(p) {
      state.pieceId = p.id;
      visual.toggleAttribute("data-sold", Boolean(p.buyer && !item.buyer));
      visual.querySelector(".sold-stamp")?.remove();
      visual.insertAdjacentHTML("beforeend", stamp(item, p));
      img.src = p.image;
      img.alt = p.name;
      visual.style.setProperty("--artwork", "url('" + img.src.replaceAll("'", "%27") + "')");
      $("#spotlightMeta").textContent = title(p) + "　" + (p.name.split(" · ")[1] || p.category);
      Array.from(strip.children).forEach((el, i) => el.setAttribute("aria-pressed", String(p === pieces[i])));
      if (img.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches)
        img.animate([{opacity:.35}, {opacity:1}], {duration:360, easing:"ease-out"});
    }
    pieces.forEach((p,i) => strip.children[i].onclick = () => display(p));
    display(pieces.find(p => p.id === state.pieceId) || pieces[0]);
  }

  function bindSeries() {
    $("#prevSeries").onclick = () => renderSpotlight(-1);
    $("#nextSeries").onclick = () => renderSpotlight(1);
    $("#spotlight").addEventListener("keydown", e => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        renderSpotlight(e.key === "ArrowLeft" ? -1 : 1);
      }
    });
    const visual = $("#spotlightVisual");
    let start;
    visual.addEventListener("touchstart", e => { start = e.touches[0]; }, { passive: true });
    visual.addEventListener("touchend", e => {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.clientX;
      const dy = e.changedTouches[0].clientY - start.clientY;
      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5) renderSpotlight(dx < 0 ? 1 : -1);
      start = null;
    }, { passive: true });
  }

  function renderMallControls() {
    const cats = ["全部", ...new Set(getHallProducts().map(item => item.category))];
    if (!cats.includes(state.category)) {
      state.category = "全部";
    }

    $("#categoryPills").innerHTML = cats
      .map(
        (cat) => `
      <button
        type="button"
        class="cat-pill" aria-pressed="${state.category === cat}"
        data-category="${escapeHtml(cat)}"
      >
        ${escapeHtml(cat.split("/")[0])}
      </button>`
      )
      .join("");
  }

  function getFilteredProducts() {
    const q = normalizeCertNo(state.searchQuery).toLowerCase();

    let list = getHallProducts().filter((p) => {
      if (state.category !== "全部" && p.category !== state.category) return false;

      if (state.priceRange === "under100k" && p.price >= 100000) return false;
      if (state.priceRange === "100k-300k" && (p.price < 100000 || p.price > 300000)) return false;
      if (state.priceRange === "over300k" && p.price <= 300000) return false;

      if (q) {
        const hay = `${p.name} ${p.category} ${p.origin} ${p.grade} ${p.certNo} ${p.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    if (state.sortBy === "price-desc") {
      list = [...list].sort((a, b) => b.price - a.price);
    } else if (state.sortBy === "price-asc") {
      list = [...list].sort((a, b) => a.price - b.price);
    } else if (state.sortBy === "unique") {
      list = [...list].sort((a, b) => a.stock - b.stock || b.price - a.price);
    } else {
      list = [...list].sort((a, b) => Number(b.featured) - Number(a.featured));
    }

    return list;
  }

  let catalogItems = [];
  const catalogObserver = "IntersectionObserver" in window
    ? new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) appendCatalogRow();
      })
    : null;

  function renderMallGrid() {
    const grid = $("#productGrid");
    catalogObserver?.disconnect();
    $("#catalogMore").hidden = true;
    $("#mall").scrollTop = 0;
    grid.replaceChildren();
    catalogItems = getFilteredProducts();
    $("#mallResultCount").textContent = `共 ${catalogItems.length} 件`;

    if (!catalogItems.length) {
      grid.innerHTML = `
        <div class="empty-mall">
          <p>没有匹配的单品。</p>
          <button type="button" class="btn btn-ghost btn-sm" id="resetMallFiltersBtn">重置筛选</button>
        </div>
      `;
      $("#resetMallFiltersBtn")?.addEventListener("click", () => {
        state.category = "全部";
        state.priceRange = "all";
        state.searchQuery = "";
        $("#priceFilterSelect").value = "all";
        $("#mallSearchInput").value = "";
        renderMallControls();
        renderMallGrid();
      });
      return;
    }

    appendCatalogRow();
  }

  function appendCatalogRow() {
    const grid = $("#productGrid");
    const more = $("#catalogMore");
    const start = grid.childElementCount;
    if (start >= catalogItems.length) return;

    // 依当前列数补齐下一行。重新观察末尾，宽屏未填满时会继续加载。
    catalogObserver?.unobserve(more);
    const columns = Number(getComputedStyle(grid).getPropertyValue("--columns")) || 4;
    const row = catalogItems.slice(start, start + columns - start % columns);
    const cards = row
      .map((item) => {
        const wished = state.wishlist.includes(item.id);
        const [title, description] = item.name.split(" · ");
        return `
        <article class="product-card"${sold(item)}>
          <button type="button" class="product-media" data-inspect-id="${item.id}" ${item.realm === "jade" ? "data-cutout" : ""}
            style="--artwork:url('${backdrop(item.image)}')">
            ${stamp(item)}<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" loading="lazy" />
          </button>
          <div class="product-body">
            <h3><button type="button" data-inspect-id="${item.id}">${escapeHtml(title)}</button></h3>
            <p>${escapeHtml(description || item.category)}</p>
            <button type="button" class="wish-btn" data-toggle-wish="${item.id}"
              aria-pressed="${wished}" aria-label="收藏${escapeHtml(title)}">${wished ? "已收藏" : "收藏"}</button>
            <div class="product-footer">
              <strong class="product-price">${formatPrice(item.price)}</strong>
              <button type="button" class="card-btn" data-inspect-id="${item.id}">查看详情</button>
            </div>
          </div>
        </article>`;
      })
      .join("");
    grid.insertAdjacentHTML("beforeend", cards);
    more.hidden = grid.childElementCount >= catalogItems.length;
    if (!more.hidden) catalogObserver?.observe(more);
  }


  function renderRaw() {
    const raw = getHallProducts("raw");
    $("#rawGrid").innerHTML = raw.map(v => `
      <article class="raw-card">
        <button class="raw-visual" type="button" data-inspect-id="${v.id}" ${v.realm === "jade" ? "data-cutout" : "data-rock"}>
          <img loading="lazy" src="${escapeHtml(v.image)}" alt="${escapeHtml(v.name)} · 查看原石详情">
        </button>
        <div class="raw-info">
          <div>
            <h3><button type="button" data-inspect-id="${v.id}">${escapeHtml(v.name)}</button></h3>
            <p>${[v.category, v.origin, v.weight].filter(Boolean).map(escapeHtml).join(" · ")}</p>
          </div>
          <button type="button" class="btn btn-ghost" data-consult="${v.id}">联系客服</button>
        </div>
      </article>`).join("") || '<p class="empty-mall">暂无原石</p>';
  }

  function openProductModal(id) {
    const item = getProductById(id);
    if (!item) return;
    const body = $("#productModalBody");
    const raw = item.kind === "raw";
    const series = item.kind === "series";
    const pieces = lib.members(item, db, true);
    const piece = (item.id === state.seriesId && pieces.find(p => p.id === state.pieceId)) || pieces[0];
    const rows = [["产地", item.origin], ["品类", raw && item.category], ["质地",item.grade],
      ["尺寸",item.dimensions],["重量",item.weight],["配件",item.mounting]].filter(([,value]) => value);
    const buyer = item.buyer;
    const wished = state.wishlist.includes(id);
    body.dataset.item = id;
    body.toggleAttribute("data-sold", Boolean(buyer));
    body.innerHTML = `
      <div class="pm-visual" id="pmVisual" ${item.realm === "jade" ? "data-cutout" : raw ? "data-rock" : ""}${piece?.buyer && !buyer ? " data-sold" : ""}>
        <img src="${escapeHtml(piece?.image || item.image)}" alt="${escapeHtml(piece?.name || item.name)}" />
        ${stamp(item, piece)}
        <div class="pm-tools"><button type="button" class="pm-tool-btn" id="pmZoomBtn">放大</button></div>
      </div>
      <div class="pm-info">
        <span class="section-kicker">${item.certNo ? "编号 " + escapeHtml(displayCertNo(item.certNo)) : halls[item.realm] + " · " + kinds[item.kind]}</span>
        <h2>${escapeHtml(item.name)}</h2>
        ${raw ? "" : `<div class="pm-price-row">
          <strong class="pm-price">${price(item)}</strong>
          <span>${buyer ? "已售出" : series ? "全系列" : item.stock === 1 ? "孤品" : "库存 " + item.stock + " 件"}</span>
        </div>`}
        ${buyer ? `<div class="buyer-block">
          <span>买家昵称</span><strong>${escapeHtml(buyer.nickname)}</strong>
          <span>联系方式</span><strong>${escapeHtml(lib.mask(buyer.contact))}</strong>
        </div>` : ""}
        ${series ? `<div class="piece-list">${pieces.map(p=>`<button type="button" data-inspect-id="${p.id}" ${sold(p)}>
          <img src="${escapeHtml(p.image)}" alt=""><span>${escapeHtml(title(p))}${p.buyer ? " · 已售出" : ""}</span><span>查看详情　›</span>
        </button>`).join("")}</div>` :
        `<div class="pm-specs-table">${rows.map(([k,v])=>`<span>${k}</span><strong>${escapeHtml(v)}</strong>`).join("")}</div>`}
        <p class="pm-note">${escapeHtml(item.summary)}</p>
        <div class="pm-actions">
          <button type="button" class="btn btn-primary" data-consult="${id}">${buyer ? "委托客服联系" : "联系客服"}</button>
          <button type="button" class="btn btn-ghost" id="pmWishBtn" aria-pressed="${wished}">${wished ? "已收藏" : "收藏"}</button>
        </div>
      </div>`;
    $("#pmZoomBtn").onclick = e => {
      const active = $("#pmVisual").classList.toggle("is-zoomed");
      e.currentTarget.textContent = active ? "还原" : "放大";
    };
    $("#pmWishBtn").onclick = () => toggleWishlist(id);
    const src = $("#pmVisual img").src.replaceAll("'", "%27");
    $("#pmVisual").style.setProperty("--artwork", "url('" + src + "')");
    openOverlay("productModal");
    body.scrollTop = 0;
  }

  function smallImage(item) {
    return `<span class="small-image" ${sold(item)}><img src="${escapeHtml(picture(item))}" alt="">${stamp(item)}</span>`;
  }

  function renderGlobalSearch(query) {
    const q = normalizeCertNo(query).toLowerCase();
    const list = items.filter(v => q ? [v.name, v.origin, v.category, v.grade, v.certNo, kinds[v.kind]].join(" ").toLowerCase().includes(q) : v.realm === state.realm);
    $("#globalSearchResults").innerHTML = list.map(item => `
      <button type="button" class="search-result-item" data-inspect-id="${item.id}">
        ${smallImage(item)}
        <span class="search-meta">${escapeHtml(item.name)}
          <small>${halls[item.realm]} · ${kinds[item.kind]}${item.buyer ? " · 已售出" : ""}</small>
        </span>
        <strong>${price(item)}</strong>
      </button>`).join("") || '<p class="empty-state">未找到相关馆藏</p>';
  }

  function startInquiry(id) {
    const item = getProductById(id);
    if (!item) return;
    const form = $("#contactForm");
    form.reset();
    form.dataset.item = id;
    const service = db.service;
    $("#contactTitle").textContent = item.buyer ? "委托客服联系买家" : "联系客服";
    $("#contactContext").innerHTML = `
      <div class="consult-item">${smallImage(item)}<div>${escapeHtml(title(item))}<small>${halls[item.realm]} · ${kinds[item.kind]}</small></div></div>
      <p>${escapeHtml(service.name)}　${escapeHtml(service.hours)}<br>联系方式　${escapeHtml(service.contact)}</p>`;
    form.elements.message.value = item.buyer ? "想请客服代为联系「" + title(item) + "」的买家。" : "";
    openOverlay("contactModal");
    $(".contact-dialog").scrollTop = 0;
  }

  function submitInquiry(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const item = getProductById(form.dataset.item);
    if (!item) return showToast("该展品已下架");
    const fields = Object.fromEntries(Array.from(new FormData(form), ([k,v]) => [k, v.trim()]));
    if (!fields.nickname || fields.contact.length < 3 || !fields.message) return showToast("请填写昵称、联系方式和咨询内容");
    const record = { id: lib.uid(), mine: true, status: "待处理", created: lib.now(),
      itemId: item.id, realm: item.realm, itemName: title(item), kind: item.kind, ...fields };
    try {
      db = lib.save(next => next.inquiries.unshift(record));
    } catch {
      return showToast("未能保存咨询，请检查本地存储空间");
    }
    updateInquiries();
    openOverlay("inquiriesDrawer");
    showToast("咨询已保存至本地");
  }

  function updateInquiries() {
    const list = db.inquiries.filter(v => v.mine);
    const badge = $("#inquiriesBadge");
    badge.textContent = list.length;
    badge.dataset.count = list.length;
    $("#inquiriesBody").innerHTML = list.map(v => `
      <article class="inquiry-entry">
        <div><strong>${escapeHtml(v.itemName)}</strong><span>${escapeHtml(v.status)}</span></div>
        <small>${halls[v.realm]} · ${escapeHtml(v.created)}</small>
        <p>${escapeHtml(v.message)}</p>
        ${v.reply ? `<div class="service-reply"><strong>客服回复</strong><p>${escapeHtml(v.reply)}</p></div>` : ""}
      </article>`).join("") || '<p class="empty-state">暂无咨询，可在展品详情中联系客服。</p>';
  }

  function toggleWishlist(productId) {
    const p = getProductById(productId);
    if (!p) return;

    if (state.wishlist.includes(productId)) {
      state.wishlist = state.wishlist.filter((id) => id !== productId);
      showToast("已取消收藏");
    } else {
      state.wishlist.push(productId);
      showToast("已收藏");
    }

    saveStorage(STORAGE_KEYS.WISHLIST, state.wishlist);
    updateWishlistUI();
  }


  function updateWishlistUI() {
    const detailId = $("#productModalBody").dataset.item;
    $$(".wish-btn, #pmWishBtn").forEach(button => {
      const wished = state.wishlist.includes(button.dataset.toggleWish || detailId);
      button.setAttribute("aria-pressed", String(wished));
      button.textContent = wished ? "已收藏" : "收藏";
    });
    const list = state.wishlist.map(getProductById).filter(Boolean);
    const badge = $("#wishlistBadge");
    badge.textContent = list.length;
    badge.dataset.count = list.length;
    $("#wishlistDrawerBody").innerHTML = list.map(p=>`
      <div class="cart-item">
        ${smallImage(p)}
        <div class="cart-item-info">
          <div class="cart-item-top">
            <span class="cart-item-title">${escapeHtml(title(p))}</span>
            <button type="button" class="remove-btn" data-toggle-wish="${p.id}">取消</button>
          </div>
          <span class="small-note">${halls[p.realm]} · ${kinds[p.kind]}${p.buyer ? " · 已售出" : ""}</span>
          <div class="cart-item-bottom">
            <strong>${price(p)}</strong>
            <button type="button" class="card-btn" data-inspect-id="${p.id}">查看详情</button>
          </div>
        </div>
      </div>`).join("") || '<p class="empty-state">还没有收藏的展品。</p>';
  }

  function updateOrdersUI() {
    const count = state.orders.length;
    const badge = $("#ordersBadge");
    badge.textContent = count;
    badge.dataset.count = String(count);

    const bodyEl = $("#ordersDrawerBody");
    if (count === 0) {
      bodyEl.innerHTML = `<div class="empty-state">暂无藏单。</div>`;
      return;
    }

    bodyEl.innerHTML = state.orders
      .map(
        (ord) => `
      <div class="cert-paper" style="padding:16px">
        <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:12.5px">
          <strong>藏单号：${escapeHtml(ord.orderId.replace(/^TP/, "太璞"))}</strong>
          <span style="color:#36b57d">已确认</span>
        </div>
        <div style="font-size:12px;color:var(--text-muted);margin-bottom:10px">
          ${escapeHtml(ord.createdAt)} · ${escapeHtml(ord.city)} · ${escapeHtml(ord.paymentMethod)}
        </div>
        ${ord.items
          .map(
            (it) => `
          <div style="display:flex;justify-content:space-between;font-size:13px;padding:4px 0">
            <span>${escapeHtml(it.name)} × ${it.qty}</span>
            <span>${formatPrice(it.price * it.qty)}</span>
          </div>`
          )
          .join("")}
        <div style="display:flex;justify-content:space-between;border-top:1px solid var(--hairline);margin-top:8px;padding-top:8px">
          <span>总计</span>
          <strong style="color:var(--accent);font-family:var(--font-serif)">${formatPrice(ord.total)}</strong>
        </div>
      </div>`
      )
      .join("");
  }


  let currentOverlay = null;
  let previousFocus = null;

  function openOverlay(id) {
    const overlay = document.getElementById(id);
    if (!overlay) return;
    if (currentOverlay) currentOverlay.hidden = true;
    else previousFocus = document.activeElement;
    currentOverlay = overlay;
    overlay.hidden = false;
    document.body.style.overflow = "hidden";
    $("#siteHeader").inert = true;
    $("main").inert = true;
    const control = $("input[type='search']", overlay) || $(".modal-close", overlay);
    control?.focus({ preventScroll: true });
  }

  function closeOverlay(id) {
    if (!currentOverlay || (id && currentOverlay.id !== id)) return;
    currentOverlay.hidden = true;
    currentOverlay = null;
    document.body.style.overflow = "";
    $("#siteHeader").inert = false;
    $("main").inert = false;
    previousFocus?.focus({ preventScroll: true });
    previousFocus = null;
  }

  function showToast(message, actionFn, actionLabel) {
    const container = $("#toastContainer");
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.innerHTML = `<span>${escapeHtml(message)}</span>`;

    if (actionFn && actionLabel) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "card-btn card-btn-buy";
      btn.textContent = actionLabel;
      btn.onclick = () => {
        actionFn();
        toast.remove();
      };
      toast.appendChild(btn);
    }

    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateX(20px)";
      toast.style.transition = "all 0.3s ease";
      setTimeout(() => toast.remove(), 320);
    }, 3400);
  }

  function initPageScroll() {
    const pages = $$("main > section");
    const header = $("#siteHeader");
    const updateHeader = () => {
      const index = Math.round(window.scrollY / pages[0].offsetHeight);
      header.classList.toggle("inside", index > 0);
      $$(".main-nav a[href^='#']").forEach(link => {
        if (link.hash === "#" + pages[index]?.id) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
    };
    updateHeader();
    window.addEventListener("scroll", updateHeader, { passive: true });
    window.addEventListener("resize", updateHeader);

    // 触屏由原生吸附处理。滚轮和触控板的一串惯性事件只翻一屏。
    let lastWheel = 0;
    let lockedUntil = 0;
    let distance = 0;
    window.addEventListener("wheel", (event) => {
      if (event.ctrlKey || event.shiftKey || event.defaultPrevented ||
          Math.abs(event.deltaX) >= Math.abs(event.deltaY) ||
          document.body.style.overflow === "hidden") return;

      const now = performance.now();
      const newGesture = now - lastWheel > 150;
      lastWheel = now;
      if (newGesture) distance = 0;
      if (now < lockedUntil || (lockedUntil && !newGesture)) {
        event.preventDefault();
        return;
      }
      lockedUntil = 0;

      const index = Math.round(window.scrollY / pages[0].offsetHeight);
      const page = pages[index];
      const direction = Math.sign(event.deltaY);
      if (!page) return;
      const remaining = direction > 0
        ? page.scrollHeight - page.clientHeight - page.scrollTop
        : page.scrollTop;
      if (remaining > 1) return;
      if (page.id === "mall" && direction > 0 && !$("#catalogMore").hidden) {
        event.preventDefault();
        appendCatalogRow();
        return;
      }

      event.preventDefault();
      distance += event.deltaMode === 0 ? event.deltaY : direction * 40;
      if (Math.abs(distance) < 24) return;
      const next = pages[index + direction];
      if (!next) return;
      lockedUntil = now + 700;
      next.scrollIntoView({ block: "start" });
    }, { passive: false });
  }

  function bindEvents() {
    // Global click delegation
    document.addEventListener("click", (e) => {
      const catBtn = e.target.closest("[data-category]");
      if (catBtn) {
        state.category = catBtn.getAttribute("data-category");
        renderMallControls();
        renderMallGrid();
        return;
      }

      const wishBtn = e.target.closest("[data-toggle-wish]");
      if (wishBtn) {
        e.stopPropagation();
        toggleWishlist(wishBtn.getAttribute("data-toggle-wish"));
        return;
      }

      const contact = e.target.closest("[data-consult]");
      if (contact) {
        startInquiry(contact.dataset.consult);
        return;
      }

      const inspectEl = e.target.closest("[data-inspect-id]");
      if (inspectEl) {
        openProductModal(inspectEl.getAttribute("data-inspect-id"));
        return;
      }

      const quickTag = e.target.closest("[data-quick-search]");
      if (quickTag) {
        const kw = quickTag.getAttribute("data-quick-search");
        $("#globalSearchInput").value = kw;
        renderGlobalSearch(kw);
        return;
      }

      if (e.target === currentOverlay || e.target.closest("[data-close-modal], [data-close-drawer]")) {
        closeOverlay();
      }
    });

    // 键盘或不支持自动加载的浏览器也可继续浏览。
    $("#catalogMore").addEventListener("click", appendCatalogRow);
    $('.main-nav a[href="#mall"]').addEventListener("click", () => {
      $("#mall").scrollTop = 0;
    });

    $("#mallSearchInput")?.addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      renderMallGrid();
    });

    $("#priceFilterSelect")?.addEventListener("change", (e) => {
      state.priceRange = e.target.value;
      renderMallGrid();
    });

    $("#mallSortSelect")?.addEventListener("change", (e) => {
      state.sortBy = e.target.value;
      renderMallGrid();
    });

    // 搜索和个人收藏
    $("#openSearchBtn")?.addEventListener("click", () => {
      renderGlobalSearch($("#globalSearchInput").value);
      openOverlay("searchModal");
    });

    $("#globalSearchInput")?.addEventListener("input", (e) => {
      renderGlobalSearch(e.target.value);
    });

    $("#openInquiriesBtn").onclick = () => openOverlay("inquiriesDrawer");
    $("#contactForm").onsubmit = submitInquiry;
    $('.main-nav a[href="#raw"]').onclick = () => { $("#raw").scrollTop = 0; };
    $("#openWishlistBtn")?.addEventListener("click", () => openOverlay("wishlistDrawer"));
    $("#openOrdersBtn")?.addEventListener("click", () => openOverlay("ordersDrawer"));

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeOverlay();
    });
  }

  function syncCollections() {
    state.wishlist = loadStorage(STORAGE_KEYS.WISHLIST, []);
    state.orders = loadStorage(STORAGE_KEYS.ORDERS, []);
    updateWishlistUI();
    updateOrdersUI();
    updateInquiries();
  }

  function refresh() {
    const next = lib.read();
    const changed = JSON.stringify(next.items) !== JSON.stringify(db.items);
    db = next;
    if (changed) {
      items = lib.visible(db);
      const oldCount = $("#productGrid").childElementCount;
      const scrollTop = $("#mall").scrollTop;
      renderGallery();
      // 后台更新时保留访客已加载的行及其浏览位置。
      while ($("#productGrid").childElementCount < Math.min(oldCount, catalogItems.length)) appendCatalogRow();
      $("#mall").scrollTop = scrollTop;
      if (currentOverlay?.id === "productModal") {
        const id = $("#productModalBody").dataset.item;
        if (getProductById(id)) openProductModal(id);
        else closeOverlay();
      }
      if (currentOverlay?.id === "searchModal") renderGlobalSearch($("#globalSearchInput").value);
    }
    syncCollections();
  }

  function init() {
    renderGallery();
    initGalleryEdge();
    bindSeries();
    syncCollections();
    initPageScroll();
    bindEvents();
    window.addEventListener("pageshow", event => { if (event.persisted) refresh(); });
    window.addEventListener("storage", refresh);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
