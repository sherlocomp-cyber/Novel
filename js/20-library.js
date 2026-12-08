/* ===== Library novel ===== */
let lib = store.get("lib", {}), hls = store.get("hls", []), bms = store.get("bms", []);
const isBook = u => /^book:/.test(u || "");
const novelKey = u => { if(isBook(u)) return u.replace(/[^/]*$/, ""); if(/\d+\D*$/.test(u)) return u.replace(/\d+\D*$/, ""); const m = u.match(/^(https?:\/\/[^/]+\/.+\/)[^/]+\/?$/); return m ? m[1] : u; };
const hash = t => [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const cleanTitle = t => (t || "").split(/\s[-–|:]\s|[|:]\s/)[0].trim();
function track(url, title){
  if(!/^(https?:|book:)/.test(url)) return;
  const k = novelKey(url);
  const n = lib[k] || (lib[k] = {key:k, title:cleanTitle(title) || host(url), site:host(url), hue:hash(k) % 360, fav:false, done:false, tags:[], prog:0, off:0});
  n.url = url; n.chTitle = title; n.t = Date.now(); store.set("lib", lib);
}
function savePos(sec){
  const off = -sec.getBoundingClientRect().top, n = lib[novelKey(sec.dataset.url)];
  store.set("pos", {url:sec.dataset.url, off});
  if(n){ n.off = off; n.prog = Math.max(0, Math.min(1, off / (sec.offsetHeight || 1))); if(n.book && n.total) n.prog = Math.min(1, ((+sec.dataset.url.split("/").pop() || 1) - 1 + n.prog) / n.total); store.set("lib", lib); }
}
async function cacheKeys(){
  const d = await db(); if(!d) return [];
  return new Promise(res => { const q = d.transaction("ch").objectStore("ch").getAllKeys(); q.onsuccess = () => res(q.result); q.onerror = () => res([]); });
}
async function cacheDel(prefix){
  const d = await db(); if(!d) return;
  const st = d.transaction("ch", "readwrite").objectStore("ch");
  (await cacheKeys()).filter(k => k.startsWith(prefix)).forEach(k => st.delete(k));
}
async function cacheInfo(){
  const d = await db(); if(!d) return [];
  return new Promise(res => { const q = d.transaction("ch").objectStore("ch").getAll(); q.onsuccess = () => res(q.result.map(c => ({url:c.url, len:(c.content || "").length}))); q.onerror = () => res([]); });
}
const fmtSize = b => b < 1048576 ? Math.max(1, Math.round(b / 1024)) + " KB" : (b / 1048576).toFixed(1) + " MB";
function arm(b, fn){   // dua ketukan menggantikan confirm()
  if(b.dataset.arm){ delete b.dataset.arm; fn(); return; }
  const t0 = b.textContent; b.dataset.arm = 1; b.textContent = "Ketuk lagi";
  setTimeout(() => { if(b.isConnected && b.dataset.arm){ delete b.dataset.arm; b.textContent = t0; } }, 3000);
}
function editForm(n, inf){
  inf.innerHTML = "";
  const t = h("input", "field"), hu = h("input"), tg = h("input", "field"), ok = h("button", "btn btn-p", "Simpan"), no = h("button", "btn btn-s", "Batal"), row = h("div", "acts");
  t.value = n.title; t.setAttribute("aria-label", "Judul"); tg.value = n.tags.join(", "); tg.placeholder = "Tag, pisah koma"; tg.setAttribute("aria-label", "Tag");
  hu.type = "range"; hu.min = 0; hu.max = 360; hu.value = n.hue; hu.setAttribute("aria-label", "Warna cover"); hu.style.cssText = "width:100%;min-height:44px;accent-color:var(--cy)";
  ok.onclick = () => { n.title = t.value.trim() || n.title; n.hue = +hu.value; n.tags = tg.value.split(",").map(x => x.trim()).filter(Boolean); store.set("lib", lib); renderLib(); };
  no.onclick = renderLib; row.append(ok, no); inf.append(t, hu, tg, row);
}
async function renderLib(){
  const q = $("lq").value.toLowerCase(), f = $("lfilter").value, so = $("lsort").value, info = await cacheInfo();
  let items = Object.values(lib).filter(n => (n.title + " " + n.site + " " + n.tags.join(" ")).toLowerCase().includes(q));
  if(f === "fav") items = items.filter(n => n.fav);
  if(f === "read") items = items.filter(n => !n.done);
  if(f === "done") items = items.filter(n => n.done);
  items.sort(so === "judul" ? (a, b) => a.title.localeCompare(b.title) : so === "progres" ? (a, b) => b.prog - a.prog : (a, b) => b.t - a.t);
  const box = $("llist"); box.innerHTML = "";
  if(!items.length){
    const any = Object.keys(lib).length, em = h("div", "empty");
    em.append(h("h2", "", any ? "Tidak ada novel yang cocok" : "Library masih kosong"), h("p", "", any ? "Ubah kata kunci atau filter." : "Novel masuk otomatis saat kamu membuka bab."));
    if(!any){ const b = h("button", "btn btn-p", "Tempel tautan bab"); b.onclick = () => { $("lsheet").classList.remove("on"); showHome(); }; em.appendChild(b); const b2 = h("button", "btn btn-s", "Buka ebook"); b2.onclick = () => $("fbook").click(); em.appendChild(b2); }
    box.appendChild(em); return;
  }
  items.forEach(n => {
    const c = h("div", "lcard"), cv = h("div", "cover", n.title), mine = info.filter(k => k.url.startsWith(n.key));
    cv.style.background = "linear-gradient(135deg,hsl(" + n.hue + " 45% 38%),hsl(" + (n.hue + 40) + " 50% 20%))";
    if(n.book) cacheGet(n.key).then(m => { if(m && m.cover){ cv.style.background = "url(" + m.cover + ") center/cover"; cv.textContent = ""; cv.setAttribute("role", "img"); cv.setAttribute("aria-label", "Sampul " + n.title); } });
    const inf = h("div"); inf.append(h("h4", "", (n.fav ? "★ " : "") + n.title),
      h("small", "", n.site + (n.tags.length ? " · " + n.tags.join(", ") : "")),
      h("small", "", (n.chTitle || "") + " · " + (n.book ? "Bab " + n.url.split("/").pop() + "/" + (n.total || "?") + " · " + Math.round(n.prog * 100) + "% buku" : Math.round(n.prog * 100) + "% bab ini")),
      h("small", "", (n.book ? Math.max(0, mine.length - 1) + " bab ebook" : mine.length + " bab ter-cache") + " · " + fmtSize(mine.reduce((a, k) => a + k.len, 0))));
    const a = h("div", "acts"), a2 = h("div", "acts"); a2.hidden = true;
    const mk = (box2, t, fn, cls, armed) => { const b = h("button", cls, t); b.onclick = armed ? () => arm(b, fn) : fn; box2.appendChild(b); };
    mk(a, "Lanjut baca", () => { $("lsheet").classList.remove("on"); start(n.url, n.off); }, "pri");
    mk(a, n.fav ? "Hapus favorit" : "Favorit", () => { n.fav = !n.fav; store.set("lib", lib); renderLib(); });
    mk(a, n.done ? "Belum selesai" : "Tandai selesai", () => { n.done = !n.done; store.set("lib", lib); renderLib(); });
    mk(a, "Kelola", () => { a2.hidden = !a2.hidden; });
    mk(a2, "Edit", () => editForm(n, inf));
    if(!n.book) mk(a2, "Hapus cache", async () => { await cacheDel(n.key); renderLib(); }, "", true);
    mk(a2, "Hapus", n.book ? async () => { delete lib[n.key]; store.set("lib", lib); await cacheDel(n.key); renderLib(); toast("Ebook dihapus dari perangkat."); } : () => {
      const bak = lib[n.key]; delete lib[n.key]; store.set("lib", lib); renderLib();
      toast("Novel dihapus dari library.", "Urungkan", () => { lib[n.key] = bak; store.set("lib", lib); renderLib(); });
    }, "", !!n.book);
    inf.append(a, a2); c.append(cv, inf); box.appendChild(c);
  });
}

