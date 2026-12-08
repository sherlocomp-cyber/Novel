/* ===== Highlight, catatan, bookmark (Tahap 5) ===== */
const HLC = ["#ffe86b", "#8fe3a0", "#8ec5ff", "#ffa6c9", "#ffb87a"], CTX = 20;
let HS = null;
function textMap(sec){
  const nodes = [], w = document.createTreeWalker(sec, NodeFilter.SHOW_TEXT); let txt = "";
  while(w.nextNode()){ const n = w.currentNode; nodes.push({n, s:txt.length}); txt += n.data; }
  return {nodes, txt};
}
/* Bungkus teks pada offset [s,e) (relatif teks bab) dengan <mark> */
function wrapOffsets(sec, s, e, color, id, note){
  const segs = [];
  textMap(sec).nodes.forEach(o => {
    const a = o.s, b = a + o.n.length;
    if(b <= s || a >= e) return;
    segs.push([o.n, Math.max(s, a) - a, Math.min(e, b) - a]);
  });
  segs.forEach(([n, so, eo]) => {
    const part = n.data.slice(so, eo);
    if(eo <= so || (!/\S/.test(part) && /\n/.test(part))) return;
    const rr = document.createRange(); rr.setStart(n, so); rr.setEnd(n, eo);
    const m = h("mark"); m.dataset.id = id; m.dataset.c = color; if(note) m.dataset.n = 1;
    try{ rr.surroundContents(m); }catch(err){}
  });
}
/* Cari posisi highlight: offset tersimpan dulu, lalu teks + konteks; data lama (pieces) dimigrasi ke v2 */
function locate(x, full){
  const key = x.v === 2 ? x.text : (x.pieces && x.pieces.length ? x.pieces.join("") : x.text);
  const len = x.v === 2 ? (x.len || key.length) : key.length;
  if(x.v === 2 && full.substr(x.s, key.length) === key) return [[x.s, x.s + len]];
  if(key){
    let i = full.indexOf(key), first = -1;
    while(i >= 0){
      if(first < 0) first = i;
      if(!x.pre || full.slice(Math.max(0, i - x.pre.length), i) === x.pre) break;
      i = full.indexOf(key, i + 1);
    }
    const at = i >= 0 ? i : first;
    if(at >= 0){ Object.assign(x, {v:2, s:at, len, text:key.slice(0, 500), pre:full.slice(Math.max(0, at - CTX), at)}); delete x.pieces; return [[at, at + len]]; }
  }
  if(x.pieces){
    let cur = 0; const out = [];
    x.pieces.forEach(pc => { const i = full.indexOf(pc, cur); if(i >= 0){ out.push([i, i + pc.length]); cur = i + pc.length; } });
    return out;
  }
  return [];
}
function applyMarks(sec, only){
  const list = hls.filter(x => x.url === sec.dataset.url && (!only || x.id === only) && !sec.querySelector('mark[data-id="' + x.id + '"]'));
  let dirty = false;
  list.forEach(x => {
    const sig = x.v + ":" + x.s;
    locate(x, textMap(sec).txt).forEach(([s, e]) => wrapOffsets(sec, s, e, x.color, x.id, x.note));
    if(sig !== x.v + ":" + x.s) dirty = true;
  });
  if(dirty) store.set("hls", hls);
}
function addHl(color, note, rng){
  const sel = getSelection();
  const r = rng || (sel.rangeCount && !sel.isCollapsed ? sel.getRangeAt(0).cloneRange() : null); if(!r) return null;
  const el = n => n.nodeType === 1 ? n : n.parentNode;
  const sec = el(r.startContainer).closest(".ch"), sec2 = el(r.endContainer).closest(".ch");
  if(!sec) return null;
  if(sec !== sec2){ toast("Pilih teks di dalam satu bab."); return null; }
  const pre = document.createRange(); pre.selectNodeContents(sec); pre.setEnd(r.startContainer, r.startOffset);
  const s = pre.toString().length, txt = r.toString();
  if(!txt.trim()) return null;
  const x = {id:Date.now().toString(36), url:sec.dataset.url, title:sec.dataset.title, text:txt.slice(0, 500), len:txt.length, s, pre:textMap(sec).txt.slice(Math.max(0, s - CTX), s), color, note:note || "", t:Date.now(), v:2};
  wrapOffsets(sec, s, s + txt.length, color, x.id, x.note); hls.push(x); store.set("hls", hls);
  sel.removeAllRanges(); hideFm(); return x;
}
function delHl(id){
  const i = hls.findIndex(v => v.id === id); if(i < 0) return;
  const bak = hls[i]; hls.splice(i, 1); store.set("hls", hls);
  document.querySelectorAll('mark[data-id="' + id + '"]').forEach(k => k.replaceWith(...k.childNodes));
  renderNotes();
  toast("Highlight dihapus.", "Urungkan", () => {
    hls.push(bak); store.set("hls", hls);
    document.querySelectorAll(".ch:not(.gone)").forEach(s => { if(s.dataset.url === bak.url) applyMarks(s, bak.id); });
    renderNotes();
  });
}
function delBm(id){
  const i = bms.findIndex(v => v.id === id); if(i < 0) return;
  const bak = bms[i]; bms.splice(i, 1); store.set("bms", bms); renderNotes();
  toast("Bookmark dihapus.", "Urungkan", () => { bms.push(bak); store.set("bms", bms); renderNotes(); });
}

/* Lembar catatan (pengganti prompt/confirm) */
function drawCols(){
  const box = $("hcols"); box.innerHTML = "";
  HLC.forEach((c, i) => {
    const b = h("button", "dot" + (HS.color === i ? " sel" : "")); b.style.setProperty("--dc", c);
    b.setAttribute("aria-label", "Warna " + (i + 1)); b.setAttribute("aria-pressed", String(HS.color === i));
    b.onclick = () => { HS.color = i; drawCols(); }; box.appendChild(b);
  });
}
function openHl(mode, o){
  HS = {mode, color:+o.color || 0, range:o.range || null, id:o.id || null};
  $("htitle").textContent = mode === "new" ? "Catatan baru" : "Edit highlight";
  const t = (o.text || "").replace(/\s+/g, " ").trim(); $("hq").textContent = t.length > 200 ? t.slice(0, 200) + "…" : t;
  $("hnote").value = o.note || ""; $("hdel").hidden = mode !== "edit"; drawCols(); $("hsheet").classList.add("on");
  if(mode === "new") setTimeout(() => $("hnote").focus(), 80);
}
$("hsave").onclick = () => {
  if(!HS) return; const note = $("hnote").value.trim();
  if(HS.mode === "new"){ if(!addHl(HS.color, note, HS.range)) return; }
  else{
    const x = hls.find(v => v.id === HS.id);
    if(x){
      x.note = note; x.color = HS.color; store.set("hls", hls);
      document.querySelectorAll('mark[data-id="' + x.id + '"]').forEach(m => { m.dataset.c = x.color; if(note) m.dataset.n = 1; else delete m.dataset.n; });
      renderNotes();
    }
  }
  $("hsheet").classList.remove("on"); HS = null;
};
$("hdel").onclick = () => { if(HS && HS.id) delHl(HS.id); $("hsheet").classList.remove("on"); HS = null; };

/* Menu seleksi: di bawah seleksi (menu bawaan Edge di atas), selalu di dalam layar */
const fm = $("fm"), hideFm = () => fm.classList.remove("on");
function noteFromSel(){
  const sel = getSelection(); if(!sel.rangeCount || sel.isCollapsed) return;
  const r = sel.getRangeAt(0).cloneRange(), t = r.toString();
  sel.removeAllRanges(); hideFm(); openHl("new", {range:r, text:t});
}
const r1 = h("div", "fmr"), r2 = h("div", "fmr");
HLC.forEach((c, i) => {
  const b = h("button", "dot"); b.style.setProperty("--dc", c);
  b.setAttribute("aria-label", "Highlight warna " + (i + 1)); b.onclick = () => addHl(i); r1.appendChild(b);
});
[["Catat", noteFromSel],
 ["Salin", () => { const t = getSelection().toString(); hideFm(); try{ navigator.clipboard.writeText(t).then(() => toast("Disalin.")); }catch(e){} }],
 ["Cari", () => window.open("https://www.google.com/search?q=" + encodeURIComponent(getSelection().toString()), "_blank")],
 ["Terjemahkan", () => window.open("https://translate.google.com/?sl=auto&tl=id&text=" + encodeURIComponent(getSelection().toString()), "_blank")]]
  .forEach(([t, fn]) => { const b = h("button", "", t); b.onclick = fn; r2.appendChild(b); });
fm.append(r1, r2);
fm.addEventListener("pointerdown", e => e.preventDefault());
function placeFm(){
  const sel = getSelection();
  if(!sel.rangeCount || sel.isCollapsed || !$("doc").contains(sel.anchorNode)){ hideFm(); return; }
  const r = sel.getRangeAt(0).getBoundingClientRect(), vh = window.visualViewport ? visualViewport.height : innerHeight;
  const dk = document.querySelector(".dock"), br = $("bar").getBoundingClientRect();
  const top0 = $("bar").classList.contains("hide") ? 8 : br.bottom + 8, bot = vh - (dk ? dk.offsetHeight : 0) - 8;
  if(r.bottom < top0 || r.top > bot){ hideFm(); return; }
  fm.classList.add("on");
  const fh = fm.offsetHeight, fw = fm.offsetWidth;
  let y = r.bottom + 32;                       // ruang untuk handle seleksi
  if(y + fh > bot) y = r.top - fh - 56;        // tak muat di bawah: di atas, menyisakan ruang menu bawaan
  fm.style.top = Math.max(top0, Math.min(y, bot - fh)) + "px";
  fm.style.left = Math.max(8, Math.min(innerWidth - fw - 8, r.left)) + "px";
}
let selT;
document.addEventListener("selectionchange", () => { clearTimeout(selT); selT = setTimeout(placeFm, 250); });
$("doc").addEventListener("click", e => {
  const m = e.target.closest("mark"); if(!m || !getSelection().isCollapsed) return;
  const x = hls.find(v => v.id === m.dataset.id); if(!x) return;
  openHl("edit", {id:x.id, text:x.text, note:x.note, color:x.color});
});
function addBookmark(){
  if(!curEl) return;
  bms.push({id:Date.now().toString(36), url:curEl.dataset.url, title:curEl.dataset.title, off:-curEl.getBoundingClientRect().top, t:Date.now()});
  store.set("bms", bms); renderNotes(); toast("Bookmark ditambahkan.");
}
function curNovel(){ return curEl ? novelKey(curEl.dataset.url) : null; }
function renderNotes(){
  const k = curNovel(), box = $("nlist"); box.innerHTML = "";
  const hs = hls.filter(x => !k || novelKey(x.url) === k), bs = bms.filter(x => !k || novelKey(x.url) === k);
  if(!hs.length && !bs.length){ box.appendChild(h("p", "empty", "Belum ada bookmark atau highlight. Pilih teks untuk menyorot atau mencatat.")); return; }
  const row = (txt, sub, acts, color) => {
    const d = h("div", "note"); if(color) d.style.borderLeftColor = color;
    d.appendChild(h("div", "", txt)); if(sub) d.appendChild(h("small", "", sub));
    const a = h("div", "acts"); acts.forEach(([t, fn]) => { const b = h("button", "", t); b.onclick = fn; a.appendChild(b); });
    d.appendChild(a); box.appendChild(d);
  };
  bs.forEach(b => row("🔖 " + (b.title || b.url), "", [["Buka", () => { $("nsheet").classList.remove("on"); start(b.url, b.off); }], ["Hapus", () => delBm(b.id)]]));
  hs.forEach(x => row("“" + x.text + "”", x.note ? "Catatan: " + x.note : x.title, [
    ["Buka", () => { $("nsheet").classList.remove("on"); start(x.url).then(() => { const m = document.querySelector('mark[data-id="' + x.id + '"]'); if(m) window.scrollTo(0, m.getBoundingClientRect().top + scrollY - 120); }); }],
    ["Edit", () => openHl("edit", {id:x.id, text:x.text, note:x.note, color:x.color})],
    ["Hapus", () => delHl(x.id)]], HLC[x.color]));
}
function exportNotes(fmt){
  const k = curNovel(), hs = hls.filter(x => !k || novelKey(x.url) === k), bs = bms.filter(x => !k || novelKey(x.url) === k);
  const n = lib[k] ? lib[k].title : "novel";
  if(fmt === "json") return download("catatan-" + n + ".json", JSON.stringify({bookmarks:bs, highlights:hs}, null, 2), "application/json");
  const md = "# " + n + "\n\n## Bookmark\n\n" + bs.map(b => "- [" + (b.title || b.url) + "](" + b.url + ")").join("\n") +
    "\n\n## Highlight dan catatan\n\n" + hs.map(x => "> " + x.text.replace(/\n/g, " ") + "\n\n" + (x.note ? "Catatan: " + x.note + "\n\n" : "") + "— [" + (x.title || "bab") + "](" + x.url + ")").join("\n\n") + "\n";
  download("catatan-" + n + ".md", md, "text/markdown");
}

/* ===== Backup JSON ===== */
$("bexp").onclick = () => download("backup-novel.json", JSON.stringify({lib, hls, bms, stats, settings:S, pos:store.get("pos", null), last:store.get("last", "")}), "application/json");
$("bimp").onclick = () => $("fimp").click();
/* Impor backup: pratinjau, lalu Gabung (default) atau Timpa semua */
let pend = null;
function impShow(){
  const b = $("impbox"); b.innerHTML = ""; b.hidden = !pend; if(!pend) return;
  b.appendChild(h("p", "", "Backup siap: " + Object.keys(pend.lib || {}).length + " novel, " + (pend.hls || []).length + " highlight, " + (pend.bms || []).length + " bookmark."));
  const a = h("div", "acts"), g = h("button", "btn btn-p", "Gabung"), o = h("button", "btn btn-s", "Timpa semua"), c = h("button", "btn btn-g", "Batal");
  g.onclick = () => impDo(true); o.onclick = () => arm(o, () => impDo(false)); c.onclick = () => { pend = null; impShow(); };
  a.append(g, o, c); b.appendChild(a);
}
function mergeData(d){
  const newer = (a, b) => (!a || (b.t || 0) > (a.t || 0)) ? b : a;
  const lb = Object.assign({}, lib); Object.entries(d.lib || {}).forEach(([k, v]) => { lb[k] = newer(lb[k], v); });
  const uni = (a, b) => { const m = new Map(); (a || []).concat(b || []).forEach(x => { if(x && x.id && !m.has(x.id)) m.set(x.id, x); }); return [...m.values()]; };
  const st = {v:1, days:Object.assign({}, stats.days), nov:Object.assign({}, stats.nov)}, ds = d.stats || {};
  Object.entries(ds.days || {}).forEach(([k, v]) => { const c = st.days[k]; st.days[k] = c ? {s:Math.max(c.s || 0, v.s || 0), c:Math.max(c.c || 0, v.c || 0), u:c.u} : v; });
  Object.entries(ds.nov || {}).forEach(([k, v]) => { st.nov[k] = Math.max(st.nov[k] || 0, +v || 0); });
  lib = lb; hls = uni(hls, d.hls); bms = uni(bms, d.bms); stats = st;
  store.set("lib", lib); store.set("hls", hls); store.set("bms", bms); store.set("stats", stats);
  if(!store.get("last", "") && typeof d.last === "string") store.set("last", d.last);
  if(!store.get("pos", null) && d.pos) store.set("pos", d.pos);
}
function impDo(merge){
  const d = pend; pend = null; impShow();
  if(merge){ mergeData(d); toast("Backup digabung."); renderLib(); if($("home").classList.contains("on")) renderHome(); return; }
  ["lib", "hls", "bms", "settings", "stats", "pos"].forEach(k => { if(d[k]) store.set(k, d[k]); });
  if(typeof d.last === "string" && d.last) store.set("last", d.last);
  if(d.lib) lib = d.lib; if(d.hls) hls = d.hls; if(d.bms) bms = d.bms;
  if(d.stats){ stats = Object.assign({v:1, days:{}}, d.stats); stats.nov = stats.nov || {}; }
  toast("Backup dipulihkan. Memuat ulang…"); setTimeout(() => location.reload(), 900);
}
$("fimp").onchange = async e => {
  try{
    const d = JSON.parse(await e.target.files[0].text()), ob = x => x && typeof x === "object" && !Array.isArray(x);
    if(!ob(d) || (d.lib && !ob(d.lib)) || (d.hls && !Array.isArray(d.hls)) || (d.bms && !Array.isArray(d.bms)) || (d.settings && !ob(d.settings)) || (d.stats && !ob(d.stats)) || !(d.lib || d.hls || d.bms || d.settings || d.stats)) throw 0;
    pend = d; impShow();
  }catch(err){ toast("File backup tidak valid."); }
  e.target.value = "";
};

/* ===== Event library & catatan ===== */
$("blib").onclick = () => { renderLib(); $("lsheet").classList.add("on"); };
$("bnote").onclick = () => { renderNotes(); $("nsheet").classList.add("on"); };
["lq", "lsort", "lfilter"].forEach(i => $(i).addEventListener("input", renderLib));
$("lseg").onclick = e => { const b = e.target.closest("button"); if(!b) return; $("lfilter").value = b.dataset.v; [...$("lseg").children].forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); }); renderLib(); };
$("addbm").onclick = addBookmark;
$("xmd").onclick = () => exportNotes("md"); $("xjs").onclick = () => exportNotes("json");
document.querySelectorAll(".sheet").forEach(sh => sh.addEventListener("click", e => { if(e.target === sh || e.target.closest("[data-close]")) sh.classList.remove("on"); }));

