(() => {
  "use strict";
  const lib = window.Taipu;
  const { html: h, title, kinds, halls, statuses, price, mask, now } = lib;
  const $ = selector => document.querySelector(selector);
  const pages = { home: "工作台", series: "系列管理", product: "单品管理", raw: "原石管理", sales: "售出记录", inbox: "咨询管理", service: "客服设置" };
  const icons = {
    home: "M3 3h7v8H3z M14 3h7v5h-7z M3 15h7v6H3z M14 12h7v9h-7z",
    series: "m12 3 10 5-10 5L2 8z M2 12l10 5 10-5 M2 16l10 5 10-5",
    product: "m3 8 4-5h10l4 5-9 13z M3 8h18 M12 3l-4 5 4 13 4-13z",
    raw: "M2 19 6 9l4-1 3-5 5 3 4 13z M6 9l4 5 3-11 M10 14l-2 5 M10 14l6-3 2-5 M16 11l2 8",
    sales:"M4 7V3h16v18H4z M8 7h8 M8 11h4 M9 16l2 2 5-5",
    inbox:"M21 11a9 9 0 0 1-9 9 10 10 0 0 1-4-.8L3 21l1.5-5A9 9 0 1 1 21 11Z M8 10h8 M8 14h5",
    service:"M3 13v-2a9 9 0 0 1 18 0v3 M3 12h4v7H5a2 2 0 0 1-2-2z M21 12h-4v7h2a2 2 0 0 0 2-2z M19 19q0 3-7 3",
    external:"M14 3h7v7 M21 3 10 14 M9 5H4v15h15v-6",
    plus: "M12 4v16 M4 12h16", arrow: "M4 12h16m-6-6 6 6-6 6", close:"M5 5l14 14M5 19 19 5",
    menu:"M3 6h18M3 12h18M3 18h18", search:"M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Zm-2 5.5 5 5"
  };
  const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[name]}"/></svg>`;
  const dialog = $("#editor"), form = $("#editForm");
  let db = lib.read();
  let hall = "all", query = "", filter = "", page = route();
  let timer;
  const matchesHall = v => hall === "all" || v.realm === hall;
  const itemById = id => db.items.find(v => v.id === id);
  const inView = (v, data=db) => lib.isVisible(v, data);
  const status = v => !v.published ? "已下架" : !inView(v) ? "暂停展示" : v.buyer ? "已售出" : v.kind === "raw" ? "展示中" : "在售";
  const pill = label => `<span class="pill ${["待处理","已售出"].includes(label) ? "amber" : ["已下架","暂停展示"].includes(label) ? "muted" : ""}">${label}</span>`;
  const opt = (k,label,selected) => `<option value="${h(k)}" ${selected===k?"selected":""}>${h(label)}</option>`;
  const action = (key,id,label,cls="text-btn") => `<button type="button" class="${cls}" data-${key}="${id}">${label}</button>`;
  function route() {
    const key = location.hash.slice(1);
    return Object.hasOwn(pages,key) ? key : "home";
  }
  function notify(message) {
    clearTimeout(timer);
    $("#notice").textContent = message;
    $("#notice").hidden = false;
    timer = setTimeout(()=>$("#notice").hidden=true,3000);
  }
  function commit(change, message) {
    try {
      db = lib.save(change);
    } catch (err) {
      const text = err.name === "QuotaExceededError" ? "本地空间不足，请换用较小图片。" : err.message || "暂时无法保存。";
      if (dialog.open) $("#formError").textContent = text;
      else notify(text);
      return;
    }
    if (dialog.open) dialog.close();
    render();
    notify(message || "已保存");
  }

  function navigation() {
    const count = db.inquiries.filter(v => matchesHall(v) && v.status === "待处理").length;
    $("#navigation").innerHTML = Object.entries(pages).map(([key,label]) => `
      ${key==="series"?"<small>展陈管理</small>":key==="sales"?"<small>客户与服务</small>":""}
      <a href="#${key}" ${key===page?'aria-current="page"':""}>${icon(key)}${label}
      ${key==="inbox" && count ? `<b>${count}</b>` : ""}</a>`).join("");
    $(".halls").innerHTML = Object.entries({all:"全部展馆",...halls}).map(([key,label])=>
      `<button data-hall="${key}" aria-pressed="${key===hall}">${label}</button>`).join("");
    $(".preview").href = hall==="all"?"index.html":"gallery.html?hall="+hall+({raw:"#raw",product:"#mall",series:"#spotlight"}[page]||"");
    $(".preview").innerHTML = "预览展馆" + icon("external");
  }

  function itemName(v) {
    const sub = v.kind === "series" ? lib.members(v,db).map(title).join("、") : v.name.split(" · ")[1] || v.category;
    return `<div class="item-name"><img loading="lazy" src="${h(lib.image(v,db))}" alt=""><div><strong>${h(title(v))}</strong><small>${h(sub)}</small></div></div>`;
  }
  function table(heads,rows,empty="暂无匹配的记录") {
    return rows.length ? `<div class="table-wrap"><table><thead><tr>${heads.map(s=>`<th>${s}</th>`).join("")}</tr></thead>
      <tbody>${rows.join("")}</tbody></table></div>` : `<p class="empty">${empty}</p>`;
  }

  function itemTable(list,compact=false) {
    const raw = page==="raw";
    const headings = [compact ? "单品名称" : kinds[page]+"名称", "展馆", raw ? "重量" : "价格", "状态", "操作"];
    return table(headings,list.map(v=>`<tr>
      <td>${itemName(v)}</td><td>${halls[v.realm]}</td>
      <td class="amount">${raw?h(v.weight || "未填写"):price(v)}</td><td>${pill(status(v))}</td>
      <td><div class="actions">
      ${action("edit",v.id,"编辑")}
      ${compact ? "" : (raw ? "" : action("sell",v.id,v.buyer?"买家信息":"登记售出")) +
        action("toggle",v.id,v.published?"下架":"上架","text-btn quiet")}
      </div></td></tr>`));
  }

  function dashboard() {
    const list = db.items.filter(matchesHall);
    const counts = [
      ["series","上架系列",list.filter(v=>v.kind==="series" && inView(v)).length],
      ["product","上架单品",list.filter(v=>v.kind==="product" && inView(v)).length],
      ["raw","在展原石",list.filter(v=>v.kind==="raw" && inView(v)).length],
      ["sales","已售展品",list.filter(v=>v.buyer).length]
    ];
    const pending = db.inquiries.filter(v=>matchesHall(v) && v.status!=="已完成");
    const products = list.filter(v=>v.kind==="product");
    return `<div class="stats">${counts.map(([key,label,value])=>`
      <a href="#${key}"><span>${label}<strong>${value}</strong></span><i>${icon(key)}</i></a>`).join("")}</div>
      <div class="overview">
        <section class="panel">
          <header><h2>单品一览</h2><a href="#product">全部单品 ${icon("arrow")}</a></header>
          ${itemTable(products.slice(0,6),true)}
        </section>
        <section class="panel queue"><header><h2>待跟进咨询</h2><a href="#inbox">全部咨询 ${icon("arrow")}</a></header>
          ${pending.slice(0,4).map(v=>`<button class="task" data-answer="${v.id}">
          <span class="task-top"><strong>${h(v.nickname)}</strong>${pill(v.status)}</span>
          <span class="muted-text">${h(v.itemName)} · ${kinds[v.kind]}<time>${h(v.created.slice(5,10).replace("-","月"))}日</time></span>
          <span class="message">${h(v.message)}</span></button>`).join("") || '<p class="empty">暂无待跟进咨询</p>'}
        </section>
      </div>`;
  }

  function renderList() {
    const inbox = page==="inbox", sale = page==="sales";
    const source = inbox ? db.inquiries : db.items;
    const list = source.filter(v=>{
      if (!matchesHall(v)) return false;
      if (!inbox && (sale ? !v.buyer : v.kind!==page)) return false;
      if (filter && filter!==(inbox?v.status:sale?v.kind:status(v))) return false;
      return [v.name,v.itemName,v.nickname,v.contact,v.message,v.category,v.certNo,v.origin,v.buyer?.nickname,v.buyer?.contact].join(" ").toLowerCase().includes(query.trim().toLowerCase());
    });
    $("#count").textContent = "共 " + list.length + (sale||inbox?" 条":" 件");
    if (sale) {
      list.sort((a,b)=>b.buyer.date.localeCompare(a.buyer.date));
      $("#results").innerHTML = table(["展品","分类","售价","买家昵称","联系方式","售出日期","操作"],list.map(v=>
        `<tr><td>${itemName(v)}</td><td>${halls[v.realm]} · ${kinds[v.kind]}</td><td class="amount">${price(v)}</td>
          <td>${h(v.buyer.nickname)}</td><td>${h(mask(v.buyer.contact))}</td><td>${h(v.buyer.date)}</td>
          <td>${action("sell",v.id,"查看与编辑")}</td></tr>`));
    } else if (inbox) {
      $("#results").innerHTML = table(["咨询人","相关展品","咨询内容","提交时间","状态","操作"],list.map(v=>
        `<tr><td>${h(v.nickname)}<small>${h(mask(v.contact))}</small></td><td>${h(v.itemName)}<small>${halls[v.realm]} · ${kinds[v.kind]}</small></td>
          <td class="excerpt">${h(v.message)}</td><td>${h(v.created)}</td>
          <td>${pill(v.status)}</td><td>${action("answer",v.id,v.status==="已完成"?"查看":"处理")}</td></tr>`));
    } else $("#results").innerHTML = itemTable(list);
  }

  function render() {
    navigation();
    const inbox = page==="inbox", sale = page==="sales";
    document.title = pages[page] + " · 太璞展馆管理";
    $("#pageHead").innerHTML = `<h1>${pages[page]}</h1><div class="head-actions">
      ${page==="home"||sale?action("sell","","登记售出",sale?"primary":"secondary"):""}
      ${page==="service"?action("settings","","编辑客服","primary"):inbox||sale?"":action("new",page==="home"?"product":page,icon("plus")+"新增"+(kinds[page]||"单品"),"primary")}</div>`;
    if (page==="home") { $("#content").innerHTML = dashboard(); return; }
    if (page==="service") {
      $("#content").innerHTML = `<section class="panel settings"><header><h2>前台客服信息</h2></header>
        <dl>${Object.entries({name:"客服名称",hours:"服务时间",contact:"联系方式"}).map(([k,label])=>`<dt>${label}</dt><dd>${h(db.service[k])}</dd>`).join("")}</dl>
        <p>两馆共用。咨询与回复仅保存在当前浏览器，演示时请使用虚构信息。</p></section>`;
      return;
    }
    const filters = sale?["product","series"]:inbox?statuses:page==="raw"?["展示中","已下架"]:["在售","已售出","已下架"];
    if (page === "series") filters.push("暂停展示");
    $("#content").innerHTML = `<section class="panel">
      <div class="tools">
        <label class="search">${icon("search")}<input type="search" id="query" aria-label="搜索" value="${h(query)}" placeholder="${sale||inbox?"搜索展品、昵称或联系方式":"搜索名称、分类或产地"}"></label>
        <select id="filter" aria-label="筛选">${opt("",sale?"全部分类":"全部状态",filter)}${filters.map(k=>opt(k,kinds[k]||k,filter)).join("")}</select>
        <span id="count"></span>
      </div>
      <div id="results"></div></section>`;
    $("#query").oninput = e=>{query=e.target.value;renderList()};
    $("#filter").onchange = e=>{filter=e.target.value;renderList()};
    renderList();
  }

  function field(name,label,value="",attrs="",wide="") {
    return `<label class="${wide}">${label}<input name="${name}" value="${h(value)}" ${attrs}></label>`;
  }
  function area(name,label,value,attrs="") {
    return `<label class="wide">${label}<textarea rows="3" name="${name}" ${attrs.includes("maxlength") ? "" : 'maxlength="500"'} ${attrs}>${h(value)}</textarea></label>`;
  }
  function pick(name,label,options,value,attrs="") {
    return `<label>${label}<select name="${name}" ${attrs}>${Object.entries(options).map(([k,l])=>opt(k,l,value)).join("")}</select></label>`;
  }
  function edit(label,body,saveLabel,save) {
    $("#editorTitle").textContent = label;
    $("#fields").innerHTML = body;
    $("#fields").scrollTop = 0;
    $("#formError").textContent = "";
    $("#confirm").textContent = saveLabel;
    $("#confirm").disabled = false;
    $("#del").hidden = true;
    form.onsubmit = event => {
      event.preventDefault();
      const fields = new FormData(form);
      const values = Object.fromEntries([...fields].map(([k,v])=>[k,typeof v === "string"?v.trim():v]));
      if ([...form.querySelectorAll("[required]:enabled")].some(c=>!c.value.trim())) {
        $("#formError").textContent = "请完整填写必填项。";
        return;
      }
      save(values,fields);
    };
    if (!dialog.open) dialog.showModal();
  }

  function saleEditor(id) {
    const selected = itemById(id);
    const candidates = selected ? [selected] : db.items.filter(v=>matchesHall(v) && !v.buyer && v.kind!=="raw");
    if (!candidates.length) return notify("暂无可登记的展品");
    const buyer = selected?.buyer;
    edit(buyer?"买家信息":"登记售出",`
      <label class="wide">展品<select name="id" required>
        ${candidates.map(v=>opt(v.id,halls[v.realm]+" · "+kinds[v.kind]+" · "+title(v),id)).join("")}
      </select></label>
      ${field("nickname","买家昵称",buyer?.nickname,'maxlength="24" required')}
      ${field("date","售出日期",buyer?.date||now().slice(0,10),'type="date" required max="'+now().slice(0,10)+'"')}
      ${field("contact","联系方式",buyer?.contact,'maxlength="50" minlength="3" placeholder="手机或微信号" required',"wide")}
      <p class="note wide">系列与单品分别登记。前台显示买家昵称，联系方式部分隐藏。本地演示请使用虚构信息。</p>
    `,buyer?"保存修改":"确认售出",v=>{
      if(v.contact.length<3) {$("#formError").textContent="联系方式至少填写三位。";return;}
      commit(next=>{
        const target = next.items.find(item=>item.id===v.id);
        if (!target || target.kind==="raw" || (!buyer && target.buyer)) throw Error("展品状态已变更，请重新选择。");
        target.buyer = {nickname:v.nickname,date:v.date,contact:v.contact};
      },"已保存售出记录");
    });
    if (buyer) {
      $("#del").hidden = false;
      $("#del").textContent = "撤销售出";
      $("#del").onclick = ()=>edit("撤销售出",`<p class="wide">确认将「${h(title(selected))}」恢复为未售状态并移除这条买家记录？</p>`,"确认撤销",()=>{
        commit(next=>{next.items.find(v=>v.id===id).buyer=null},"已撤销售出");
      });
    }
  }

  function answer(id) {
    const msg = db.inquiries.find(v=>v.id===id);
    edit("处理咨询",`<div class="summary wide">
       <strong>${h(msg.itemName)} · ${halls[msg.realm]}</strong>
       <small>${h(msg.created)}　${h(msg.nickname)}　${h(msg.contact)}</small>
       <p>${h(msg.message)}</p></div>
      ${pick("status","跟进状态",Object.fromEntries(statuses.map(s=>[s,s])),msg.status)}
      ${area("reply","客服回复",msg.reply,'placeholder="输入回复，前台可在我的咨询中查看"')}
      <p class="note wide">保存后更新本地咨询记录，不会发送短信或微信。</p>`,"保存处理",v=>{
      commit(next=>{
        const row = next.inquiries.find(m=>m.id===id);
        row.status = v.reply && v.status==="待处理"?"跟进中":v.status;
        row.reply = v.reply;
      },"已更新咨询");
    });
  }

  function settings() {
    edit("编辑客服信息",
      field("name","客服名称",db.service.name,'maxlength="24" required',"wide")+
      field("hours","服务时间",db.service.hours,'maxlength="40" required',"wide")+
      field("contact","联系方式",db.service.contact,'maxlength="60" required',"wide"),"保存修改",v=>{
        commit(next=>{next.service={name:v.name,hours:v.hours,contact:v.contact}},"已更新两馆客服信息");
      });
  }

  async function compress(file) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1400 / Math.max(bitmap.width,bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width*scale));
    canvas.height = Math.max(1, Math.round(bitmap.height*scale));
    canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);
    bitmap.close();
    return canvas.toDataURL("image/webp",.87);
  }

  function itemEditor(kind,id) {
    const item = itemById(id) || {realm:hall==="all"?"stone":hall,published:true,name:"",members:[]};
    const raw = kind==="raw", series = kind==="series";
    let image = item.image;
    const order = [...(item.members||[])];
    const presets = lib.initial().items.filter(v=>v.kind===kind);
    const productFields = kind==="product" ?
      field("subtitle","副标题",item.name.split(" · ")[1],'maxlength="36" placeholder="例如 灵璧立峰"') +
      field("certNo","编号",item.certNo,'maxlength="32" placeholder="留空自动生成"')+
      field("grade","质地",item.grade,'maxlength="60"')+
      field("mounting","配件",item.mounting,'maxlength="60"')+
      field("stock","库存",item.stock||1,'type="number" min="1" max="9999" required')+
      pick("featured","精选排序",{"0":"普通","1":"精选"},item.featured?"1":"0") : "";
    edit((id?"编辑":"新增")+kinds[kind],`
      ${pick("realm","展馆",halls,item.realm,id?"disabled":"")}
      ${pick("published","展示状态",{"1":"已上架","0":"已下架"},item.published?"1":"0")}
      ${field("title",kinds[kind]+"名称",title(item),'required maxlength="18" placeholder="请输入名称"')}
      ${raw?"":field("price","价格（元）",item.price,'type="number" min="1" step="0.01" required')}
      ${series?`<fieldset class="wide"><legend>关联单品</legend><p class="note">按勾选顺序排列，第一件作为系列封面。单品下架时，关联的系列会暂停展示。</p><div id="members"></div></fieldset>`:
        field("category","分类",item.category,'required maxlength="24"')+
        field("origin","产地",item.origin,'maxlength="40"')+
        field("weight","重量",item.weight,'maxlength="20" placeholder="例如 2.3 千克"')+
        field("dimensions","尺寸",item.dimensions,'maxlength="36"')+productFields+`
          <fieldset class="wide"><legend>展示图片</legend><div id="choices"></div>
          <label class="upload">上传图片<input id="upload" type="file" accept="image/png,image/jpeg,image/webp"></label></fieldset>`}
      ${area("summary","介绍",item.summary,'maxlength="160"')}
      ${raw?'<p class="note wide">原石仅接受咨询，前台不显示价格。</p>':""}
    `,"保存",v=>{
      const realm = id ? item.realm : v.realm;
      const updated = {id:id||kind+"-"+lib.uid(),realm,kind,published:v.published==="1",summary:v.summary,name:v.title};
      if (v.title.includes(" · ")) {$("#formError").textContent="请将名称和副标题分开填写。";return;}
      if (!raw) {
        updated.price = Number(v.price);
        updated.buyer = item.buyer||null;
      }
      if (series) {
        if (!order.length) {$("#formError").textContent = "请至少选择一件关联单品。";return;}
        updated.members = order.slice();
      } else {
        if (!image) {$("#formError").textContent = "请选择或上传展示图片。";return;}
        Object.assign(updated,{image,origin:v.origin,category:v.category,weight:v.weight,dimensions:v.dimensions});
        if (!raw) {
          if(v.subtitle) updated.name += " · " + v.subtitle;
          if(item.scene && image===item.image) updated.scene=item.scene;
          Object.assign(updated, {certNo:v.certNo||("太璞"+Date.now()),grade:v.grade,mounting:v.mounting,
            featured:v.featured==="1",stock:Number(v.stock)});
        }
      }
      commit(next=>{
        const index = next.items.findIndex(row=>row.id===id);
        if(id && index<0) throw Error("展品已被删除。");
        if(updated.certNo && next.items.some(row=>row.id!==id && row.certNo===updated.certNo)) throw Error("编号重复，请更换编号。");
        if(series && lib.members(updated,next).length!==order.length) throw Error("关联单品已变更，请重新选择。");
        if(series && updated.published && !inView(updated,next)) throw Error("请先上架所选单品，或将系列保存为下架。");
        if(index>=0) {
          if (!raw) updated.buyer=next.items[index].buyer;
          next.items[index]=updated;
        } else next.items.push(updated);
      },!updated.published && kind==="product" && db.items.some(v=>v.members?.includes(id) && inView(v)) ? "已保存，关联系列将暂停展示" : "已保存"+kinds[kind]);
    });
    const realmSelect=form.elements.realm;
    if(series) {
      const paint=()=>{
        const list=db.items.filter(v=>v.kind==="product"&&v.realm===realmSelect.value);
        $("#members").innerHTML=list.map(p=>`<label class="member">
          <input type="checkbox" value="${p.id}" ${order.includes(p.id)?"checked":""}>
          <img src="${h(p.image)}" alt=""><span>${h(title(p))}<small>${status(p)}</small></span>
          <b>${order.includes(p.id)?order.indexOf(p.id)+1:""}</b></label>`).join("")||'<p class="note">请先新增单品。</p>';
      };
      paint();
      $("#members").onchange=e=>{
        const key=e.target.value;
        if(e.target.checked) order.push(key); else order.splice(order.indexOf(key),1);
        paint();
        Array.from($("#members").querySelectorAll("input")).find(c=>c.value===key)?.focus({preventScroll:true});
      };
      realmSelect.onchange=()=>{order.length=0;paint()};
    } else {
      const paint=()=>{
        const options=presets.filter(v=>v.realm===realmSelect.value).map(v=>({image:v.image,name:title(v)}));
        if(image && !options.some(v=>v.image===image)) options.push({image,name:"自选图片"});
        $("#choices").innerHTML=options.map((v,i)=>`<button type="button" data-option="${i}" aria-pressed="${v.image===image}" title="${h(v.name)}"><img src="${h(v.image)}" alt="${h(v.name)}"></button>`).join("");
        $("#choices").onclick=e=>{
          const btn=e.target.closest("button");
          if(!btn) return;
          image=options[Number(btn.dataset.option)].image;
          paint();
        };
      };
      paint();
      realmSelect.onchange=()=>{image=null;paint()};
      $("#upload").onchange=async e=>{
        const file=e.target.files[0];
        if(!file)return;
        $("#confirm").disabled=true;
        try {
          const data=await compress(file);
          if (!e.target.isConnected) return;
          image=data; paint(); $("#formError").textContent="";
        } catch { $("#formError").textContent="无法读取，请选择有效图片。"; }
        finally { $("#confirm").disabled=false; }
      };
    }
    if (id) {
      $("#del").hidden=false;
      $("#del").textContent = "删除";
      $("#del").onclick=()=>edit("删除"+kinds[kind],`<p class="wide">确认删除「${h(title(item))}」？此操作会从两馆的本地数据中移除该记录。</p>`,"确认删除",()=>{
        commit(next=>{
          if(next.items.find(v=>v.id===id)?.buyer) throw Error("已售展品请使用下架，以保留买家信息。");
          if(next.items.some(v=>v.members?.includes(id))) throw Error("该单品仍有关联系列，请先解除关联。");
          next.items=next.items.filter(v=>v.id!==id);
        },"已删除");
      });
    }
  }

  function navOpen(show) {
    document.body.classList.toggle("menu-open",show);
    $(".menu").setAttribute("aria-expanded",String(show));
  }
  function changePage() {
    page=route(); filter="";query="";
    navOpen(false);
    if(dialog.open)dialog.close();
    render();
    window.scrollTo(0,0);
  }

  document.addEventListener("click",e=>{
    const btn=e.target.closest("button,a");
    if (!btn) return;
    const d=btn.dataset;
    if (btn.closest("#sidebar")) navOpen(false);
    if (btn.matches(".menu")) navOpen(true);
    if (btn.id==="shade") navOpen(false);
    if ("close" in d) dialog.close();
    if (d.hall) {hall=d.hall;render()}
    if ("new" in d) itemEditor(d.new);
    if (d.edit) itemEditor(itemById(d.edit).kind,d.edit);
    if ("sell" in d) saleEditor(d.sell);
    if ("settings" in d) settings();
    if (d.answer) answer(d.answer);
    if (d.toggle) {
      const item=itemById(d.toggle);
      function toggle() {
        commit(next=>{
          const v=next.items.find(r=>r.id===item.id);
          v.published=!item.published;
          if (v.published && !inView(v,next)) throw Error("请先上架系列中全部单品。");
        },item.published?"已下架":"已上架");
      }
      const related=db.items.filter(v=>v.members?.includes(item.id) && inView(v));
      if(item.published && related.length) {
        edit("下架单品",`<p class="wide">下架「${h(title(item))}」会同步暂停展示「${related.map(v=>h(title(v))).join("、")}」。重新上架单品后，完整的系列将恢复展示。</p>`,"确认下架",toggle);
      } else toggle();
    }
  });
  window.addEventListener("hashchange",changePage);
  window.addEventListener("keydown",e=>{if(e.key==="Escape")navOpen(false)});
  function sync() {db=lib.read();render()}
  window.addEventListener("storage",e=>{if(e.key===lib.key)sync()});
  window.addEventListener("pageshow",e=>{if(e.persisted)sync()});
  $(".close").innerHTML=icon("close");
  $(".menu").innerHTML=icon("menu");
  $(".mountains").innerHTML = `<svg viewBox="0 0 215 170" preserveAspectRatio="none">
    ${Array.from({length:28},(_,i)=>`<path d="M-20 ${100+i*2.8} Q24 ${25+i*3.5} 62 ${76+i*2.9} T141 ${64+i*3.4} T240 ${42+i*2.9}"/>`).join("")}
    ${Array.from({length:19},(_,i)=>`<path d="M-16 ${65+i*4} Q17 ${132+i*2.1} 60 ${109+i*2.6} T146 ${109+i*2} T240 ${90+i*3.2}"/>`).join("")}</svg>`;
  render();
})();
