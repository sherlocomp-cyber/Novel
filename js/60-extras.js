/* ===== Tahap E: Edge Android ===== */
/* Tombol Back menutup panel: tiap panel terbuka = satu entri riwayat; kedalaman dicocokkan di popstate */
const OV = [];
function ovCheck(el){
  const on = el.classList.contains("on"), i = OV.indexOf(el);
  if(on && i < 0){
    if(el.id === "home" && !chs.length) return;
    OV.push(el); el._ret = document.activeElement; syncInert();
    try{ history.pushState({ov:OV.length}, ""); }catch(e){}
    const p = el.id !== "hsheet" && el.querySelector(".panel"); if(p){ p.tabIndex = -1; p.focus({preventScroll:true}); }
  }else if(!on && i >= 0){
    OV.splice(i, 1); syncInert();
    try{ history.back(); }catch(e){}
    const r = el._ret; if(r && r.isConnected && r.focus) try{ r.focus({preventScroll:true}); }catch(e){}
  }
}
const ovObs = new MutationObserver(rs => rs.forEach(r => ovCheck(r.target)));
document.querySelectorAll(".sheet,#home").forEach(el => ovObs.observe(el, {attributes:true, attributeFilter:["class"]}));
addEventListener("popstate", () => {
  const d = (history.state && history.state.ov) || 0;
  while(OV.length > d) OV.pop().classList.remove("on");
  syncInert();
  hideFm();
});
if(history.state && history.state.ov) try{ history.replaceState(null, ""); }catch(e){}
/* Focus trap sederhana untuk panel teratas */
addEventListener("keydown", e => {
  if(e.key !== "Tab" || !OV.length) return;
  const el = OV[OV.length - 1], f = [...el.querySelectorAll("button,input,select,textarea,summary,a[href]")].filter(x => !x.disabled && !x.hidden && x.offsetParent !== null);
  if(!f.length) return;
  const a = document.activeElement, first = f[0], last = f[f.length - 1];
  if(!el.contains(a)){ e.preventDefault(); first.focus(); }
  else if(e.shiftKey && a === first){ e.preventDefault(); last.focus(); }
  else if(!e.shiftKey && a === last){ e.preventDefault(); first.focus(); }
});
/* Simpan posisi dan statistik saat app disembunyikan/ditutup */
function flushPos(){ try{ if(curEl && /^(https?:|book:)/.test(curEl.dataset.url)) savePos(curEl); store.set("stats", stats); }catch(e){} }
document.addEventListener("visibilitychange", () => { if(document.hidden) flushPos(); });
addEventListener("pagehide", flushPos);
addEventListener("pageshow", e => { if(e.persisted && T.on) ttsPause(); });
/* Warna bilah status mengikuti tema */
function updateThemeColor(){
  const m = document.querySelector("meta[name=theme-color]"), c = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  if(m && c) m.content = c;
}
matchMedia("(prefers-color-scheme:dark)").addEventListener("change", updateThemeColor);
/* Cache: batas 400 bab (yang terlama dibuang), minta penyimpanan persisten */
const CACHE_MAX = 400;
async function cachePrune(){
  const d = await db(); if(!d) return;
  const all = await new Promise(res => { const q = d.transaction("ch").objectStore("ch").getAll(); q.onsuccess = () => res(q.result.filter(c => !isBook(c.url)).map(c => ({url:c.url, t:c.t || 0}))); q.onerror = () => res([]); });
  if(all.length <= CACHE_MAX) return;
  all.sort((a, b) => a.t - b.t);
  const st = d.transaction("ch", "readwrite").objectStore("ch"); all.slice(0, all.length - CACHE_MAX).forEach(c => st.delete(c.url));
}
try{ if(navigator.storage && navigator.storage.persist) navigator.storage.persist(); }catch(e){}
setTimeout(cachePrune, 8000);
/* ===== Tahap 8: aksesibilitas ===== */
/* Latar di belakang panel dibuat inert agar fokus dan pembaca layar tidak "bocor" */
function syncInert(){
  const top = OV[OV.length - 1], sheet = OV.some(el => el.classList.contains("sheet"));
  ["main", "bar", "fabs", "home"].forEach(id => { $(id).inert = sheet; });
  document.querySelector(".dock").inert = sheet;
  document.querySelectorAll(".sheet").forEach(s => { s.inert = OV.includes(s) && s !== top; });
}
/* Label untuk kontrol di baris pengaturan, status tombol toggle */
document.querySelectorAll(".row").forEach(r => {
  const sp = r.querySelector(":scope > span"), c = r.querySelector("input,select,textarea");
  if(sp && c && !c.getAttribute("aria-label")) c.setAttribute("aria-label", sp.textContent.trim());
});
[...$("lseg").children].forEach(x => x.setAttribute("aria-pressed", String(x.classList.contains("on"))));
const watch = (el, fn) => { new MutationObserver(fn).observe(el, {attributes:true, attributeFilter:["class"]}); fn(); };
watch($("bar"), () => $("burl").setAttribute("aria-expanded", String($("bar").classList.contains("url"))));
watch($("tts"), () => $("btts").setAttribute("aria-expanded", String($("tts").classList.contains("on"))));
watch($("asbar"), () => $("bauto").setAttribute("aria-expanded", String($("asbar").classList.contains("on"))));
/* ===== Pembaca ebook lokal: EPUB, TXT, Markdown, HTML, FB2, DOCX, PDF ===== */
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/";
const HEAD_RE = /^(?:(?:chapter|bab|part|bagian|volume|vol\.?)\s*(?:\d+|[ivxlc]+\b|(?:one|two|three|four|five|six|seven|eight|nine|ten|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh)\b).{0,60}|(?:prolog(?:ue)?|epilog(?:ue)?|prakata)\b.{0,40}|第[0-9零一二三四五六七八九十百千两]+[章节回卷].{0,40})$/i;
function decodeText(buf){
  const u = new Uint8Array(buf);
  if(u[0] === 255 && u[1] === 254) return new TextDecoder("utf-16le").decode(u);
  if(u[0] === 254 && u[1] === 255) return new TextDecoder("utf-16be").decode(u);
  try{ return new TextDecoder("utf-8", {fatal:true}).decode(u); }catch(e){ return new TextDecoder("windows-1252").decode(u); }
}
async function unzip(buf){
  const v = new DataView(buf), u8 = new Uint8Array(buf), td = new TextDecoder(), files = {};
  let e = u8.length - 22; while(e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if(e < 0) throw new Error("File ZIP rusak.");
  let n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true);
  while(n--){
    const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true);
    files[td.decode(u8.subarray(p + 46, p + 46 + nl))] = {m:v.getUint16(p + 10, true), cs:v.getUint32(p + 20, true), lo:v.getUint32(p + 42, true)};
    p += 46 + nl + xl + cl;
  }
  const get = async name => {
    const f = files[name]; if(!f) return null;
    const s = f.lo + 30 + v.getUint16(f.lo + 26, true) + v.getUint16(f.lo + 28, true), raw = u8.subarray(s, s + f.cs);
    if(f.m === 0) return raw;
    if(f.m !== 8) throw new Error("Kompresi ZIP tidak didukung.");
    return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
  };
  return {get, text: async n => { const d = await get(n); return d ? td.decode(d) : null; }};
}
function fin(html){
  const b = new DOMParser().parseFromString(clean(html), "text/html").body;
  b.querySelectorAll("img").forEach(i => { if(!/^data:/.test(i.getAttribute("src") || "")) i.remove(); });
  return b.innerHTML;
}
function pack(t, ps, out){   // pecah bagian terlalu panjang menjadi beberapa bab
  const total = ps.reduce((a, x) => a + x.length, 0); let g = [], len = 0, k = 1;
  const push = () => { if(g.length){ out.push({t:k > 1 ? t + " (" + k + ")" : t, h:g.join("")}); k++; g = []; len = 0; } };
  for(const x of ps){ g.push(x); len += x.length; if(total > 45000 && len > 30000) push(); }
  push();
}
/* TXT */
function txtBook(buf, title){
  const L = decodeText(buf).replace(/\r\n?/g, "\n").split("\n"), blank = L.filter(x => !x.trim()).length > L.length * .25, out = [];
  let t = title, ps = [], buf2 = [];
  const fl = () => { if(buf2.length){ ps.push("<p>" + esc(buf2.join(" ")) + "</p>"); buf2 = []; } };
  const dn = () => { fl(); if(ps.length) pack(t, ps, out); ps = []; };
  for(const l of L){
    const s = l.trim();
    if(s && s.length < 80 && HEAD_RE.test(s)){ dn(); t = s; }
    else if(!s) fl(); else{ buf2.push(s); if(!blank) fl(); }
  }
  dn(); return {title, ch:out};
}
/* Markdown */
const mdIn = s => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (m, a, b) => "<b>" + (a || b) + "</b>")
  .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<i>$2</i>").replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, "<a href=\"$2\">$1</a>");
function mdBook(buf, title){
  const L = decodeText(buf).replace(/\r\n?/g, "\n").split("\n"), out = []; let t = title, ps = [], para = [], li = [], code = null;
  const fp = () => {
    if(para.length){ ps.push("<p>" + mdIn(para.join(" ")) + "</p>"); para = []; }
    if(li.length){ ps.push("<ul>" + li.map(x => "<li>" + mdIn(x) + "</li>").join("") + "</ul>"); li = []; }
  };
  const dn = () => { fp(); if(ps.length) pack(t, ps, out); ps = []; };
  for(const l of L){
    if(/^\s*```/.test(l)){ if(code){ ps.push("<pre>" + esc(code.join("\n")) + "</pre>"); code = null; }else{ fp(); code = []; } continue; }
    if(code){ code.push(l); continue; }
    let m;
    if((m = l.match(/^(#{1,6})\s+(.*?)\s*#*$/))){ if(m[1].length < 3){ dn(); t = m[2]; }else{ fp(); ps.push("<h3>" + mdIn(m[2]) + "</h3>"); } }
    else if(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(l)){ fp(); ps.push("<hr>"); }
    else if((m = l.match(/^\s*(?:[-*+]|\d+[.)])\s+(.*)/))){ if(para.length) fp(); li.push(m[1]); }
    else if((m = l.match(/^>\s?(.*)/))){ fp(); ps.push("<blockquote>" + mdIn(m[1]) + "</blockquote>"); }
    else if(!l.trim()) fp();
    else{ if(li.length) fp(); para.push(l.trim()); }
  }
  dn(); return {title, ch:out};
}
/* HTML / XHTML: dipecah per judul h1/h2 */
function htmlBook(buf, title){
  const d = new DOMParser().parseFromString(decodeText(buf), "text/html"), out = [];
  d.querySelectorAll("script,style,nav,iframe").forEach(x => x.remove());
  const t = (d.title || title).trim();
  d.body.innerHTML.split(/(?=<h[12][\s>])/i).forEach((p, i) => {
    const m = p.match(/^<h[12][^>]*>([\s\S]*?)<\/h[12]>/i), ct = m ? m[1].replace(/<[^>]*>/g, "").trim() : "";
    out.push({t:ct || (i ? "Bagian " + (i + 1) : t), h:m ? p.slice(m[0].length) : p});
  });
  return {title:t, ch:out};
}
/* FB2 */
function fb2Book(buf, title){
  const d = new DOMParser().parseFromString(decodeText(buf), "application/xml"), out = [];
  if(d.querySelector("parsererror")) throw new Error("File FB2 tidak valid.");
  const sec = (s, ps) => { for(const c of s.children){ const n = c.localName;
    if(n === "title" || n === "subtitle") ps.push("<h3>" + esc(c.textContent.trim()) + "</h3>");
    else if(n === "p" || n === "v") ps.push("<p>" + esc(c.textContent) + "</p>");
    else if(n === "empty-line") ps.push("<p>&nbsp;</p>");
    else if(/^(section|epigraph|cite|poem|stanza)$/.test(n)) sec(c, ps); } };
  d.querySelectorAll("body:not([name=notes]) > section").forEach((s, i) => {
    const ti = s.querySelector(":scope > title"), ps = [];
    const t = ti ? ([...ti.children].map(x => x.textContent.trim()).join(" ") || ti.textContent.trim()) : "Bagian " + (i + 1);
    if(ti) ti.remove(); sec(s, ps); pack(t, ps, out);
  });
  if(!out.length){ const ps = [], b = d.querySelector("body"); if(b) sec(b, ps); pack(title, ps, out); }
  const bt = d.querySelector("book-title"), au = d.querySelector("author");
  return {title:bt ? bt.textContent.trim() : title, author:au ? au.textContent.trim().replace(/\s+/g, " ") : "", ch:out};
}
/* DOCX: judul (Heading 1/2, Title) memulai bab baru */
async function docxBook(buf, title){
  const z = await unzip(buf), x = await z.text("word/document.xml"); if(!x) throw new Error("File DOCX tidak valid.");
  const d = new DOMParser().parseFromString(x, "application/xml"), out = []; let t = title, ps = [];
  const dn = () => { if(ps.length) pack(t, ps, out); ps = []; };
  for(const p of d.getElementsByTagNameNS("*", "p")){
    const st = p.getElementsByTagNameNS("*", "pStyle")[0], sv = st ? st.getAttribute("w:val") || "" : "";
    const s = [...p.getElementsByTagNameNS("*", "t")].map(n => n.textContent).join("").trim(); if(!s) continue;
    if(/^(heading1|heading2|title|judul1|judul2)$/i.test(sv)){ dn(); t = s; } else ps.push("<p>" + esc(s) + "</p>");
  }
  dn(); return {title, ch:out};
}
/* PDF: teks diekstrak per 10 halaman (pdf.js dimuat dari CDN saat dibutuhkan) */
async function pdfBook(buf, title){
  if(!window.pdfjsLib){
    await new Promise((ok, no) => { const s = document.createElement("script"); s.src = PDFJS + "pdf.min.js"; s.onload = ok;
      s.onerror = () => no(new Error("PDF.js gagal dimuat. Sambungkan internet untuk membuka PDF.")); document.head.appendChild(s); });
    pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.js";
  }
  const pdf = await pdfjsLib.getDocument({data:new Uint8Array(buf)}).promise, N = pdf.numPages, out = []; let ps = [], a = 1;
  for(let i = 1; i <= N; i++){
    const tc = await (await pdf.getPage(i)).getTextContent(), L = []; let ln = "", y = null;
    for(const it of tc.items){ const yy = it.transform[5]; if(y !== null && Math.abs(yy - y) > 3){ L.push(ln); ln = ""; } ln += it.str; y = yy; }
    L.push(ln);
    const mx = Math.max(...L.map(q => q.trim().length), 1); let p = "";
    for(let q of L){
      q = q.trim(); if(!q) continue;
      p = /\w-$/.test(p) ? p.slice(0, -1) + q : (p ? p + " " : "") + q;
      if(q.length < mx * .7 && /[.!?:"”)]$/.test(q)){ ps.push("<p>" + esc(p) + "</p>"); p = ""; }
    }
    if(p) ps.push("<p>" + esc(p) + "</p>");
    if(i % 10 === 0 || i === N){ if(ps.length) pack("Halaman " + a + "–" + i, ps, out); ps = []; a = i + 1; }
    if(i % 5 === 0) bkp("Membaca PDF", .1 + .8 * i / N, "Halaman " + i + " dari " + N);
  }
  if(!out.length) throw new Error("PDF ini tidak berisi teks (mungkin hasil scan).");
  return {title, ch:out};
}
/* EPUB: spine, daftar isi (nav/NCX), gambar disematkan sebagai data URL */
const rp = (base, href) => { try{ return decodeURIComponent(new URL(href, "http://x/" + base).pathname.slice(1)); }catch(e){ return href; } };
const MIME = {png:"image/png", jpg:"image/jpeg", jpeg:"image/jpeg", gif:"image/gif", webp:"image/webp", svg:"image/svg+xml"};
async function imgData(z, path){
  const m = MIME[path.split(".").pop().toLowerCase()], d = m && await z.get(path); if(!d || d.length > 1.5e6) return null;
  let s = ""; for(let i = 0; i < d.length; i += 32768) s += String.fromCharCode.apply(null, d.subarray(i, i + 32768));
  return "data:" + m + ";base64," + btoa(s);
}
async function thumb(url){ try{ const b = await createImageBitmap(await (await fetch(url)).blob()), c = document.createElement("canvas"); c.width = 140; c.height = Math.round(b.height * 140 / b.width); c.getContext("2d").drawImage(b, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", .7); }catch(e){ return ""; } }
async function epubBook(buf, title){
  const z = await unzip(buf), P = new DOMParser(), xml = s => P.parseFromString(s || "<x/>", "application/xml");
  const cn = await z.text("META-INF/container.xml"), rf = cn && xml(cn).querySelector("rootfile"); if(!rf) throw new Error("File EPUB tidak valid.");
  const op = rf.getAttribute("full-path"), opf = xml(await z.text(op)), dir = op.replace(/[^/]*$/, ""), man = {}, toc = new Map();
  opf.querySelectorAll("manifest > item").forEach(i => { man[i.getAttribute("id")] = {h:i.getAttribute("href"), t:i.getAttribute("media-type") || "", p:i.getAttribute("properties") || ""}; });
  const dc = n => { const e = opf.getElementsByTagNameNS("*", n)[0]; return e ? e.textContent.trim() : ""; };
  const nav = Object.values(man).find(i => /\bnav\b/.test(i.p)), ncx = Object.values(man).find(i => /ncx/.test(i.t));
  try{
    if(nav){
      const np = rp(dir, nav.h), nd = P.parseFromString(await z.text(np) || "", "text/html");
      (nd.querySelector("nav[epub\\:type=toc]") || nd.querySelector("nav") || nd).querySelectorAll("a[href]").forEach(a => { const k = rp(np, a.getAttribute("href")); if(!toc.has(k)) toc.set(k, a.textContent.trim().replace(/\s+/g, " ")); });
    }else if(ncx){
      const np = rp(dir, ncx.h); xml(await z.text(np)).querySelectorAll("navPoint").forEach(p => {
        const c = p.querySelector("content"), t = p.querySelector("navLabel > text");
        if(c && t){ const k = rp(np, c.getAttribute("src")); if(!toc.has(k)) toc.set(k, t.textContent.trim()); } });
    }
  }catch(e){}
  let cover = ""; const cm = opf.querySelector("meta[name=cover]"), ci = Object.values(man).find(i => /cover-image/.test(i.p)) || (cm && man[cm.getAttribute("content")]);
  if(ci){ const u = await imgData(z, rp(dir, ci.h)); if(u) cover = await thumb(u); }
  const sp = [...opf.querySelectorAll("spine > itemref")], out = [], norm = s => s.replace(/\s+/g, " ").trim().toLowerCase();
  for(const ir of sp){
    bkp("Membaca ebook", .1 + .75 * out.length / sp.length, "Bab " + (out.length + 1) + " dari " + sp.length); if(out.length % 8 === 7) await new Promise(r => setTimeout(r));
    const it = man[ir.getAttribute("idref")]; if(!it || !/html|xml/.test(it.t)) continue;
    const path = rp(dir, it.h), raw = await z.text(path); if(!raw) continue;
    const d = P.parseFromString(raw, "text/html"); d.querySelectorAll("script,style,link,nav").forEach(x => x.remove());
    for(const im of [...d.querySelectorAll("img,image")]){
      const s = im.getAttribute("src") || im.getAttribute("href") || im.getAttribute("xlink:href"), u = s && await imgData(z, rp(path, s));
      if(u){ const n = d.createElement("img"); n.src = u; (im.closest("svg") || im).replaceWith(n); } else im.remove();
    }
    const b = d.body; if(!b) continue;
    const tt = toc.get(path) || "", hd = b.querySelector("h1,h2,h3"), ht = hd ? hd.textContent.trim().replace(/\s+/g, " ") : "";
    if(hd && ht && b.textContent.trim().startsWith(hd.textContent.trim()) && (!tt || norm(ht).includes(norm(tt)) || norm(tt).includes(norm(ht)))) hd.remove();
    out.push({t:(tt || ht || "Bagian " + (out.length + 1)).slice(0, 120), h:b.innerHTML});
  }
  return {title:dc("title") || title, author:dc("creator"), cover, ch:out};
}
const bkEl = document.createElement("div"); bkEl.id = "bkp"; bkEl.hidden = true; bkEl.setAttribute("role", "status"); bkEl.setAttribute("aria-live", "polite");
bkEl.innerHTML = '<div class="card"><h3></h3><div class="pbar"><i></i></div><small></small></div>'; document.body.appendChild(bkEl);
const bkSt = document.createElement("style"); bkSt.textContent = "#bkp{position:fixed;inset:0;z-index:90;display:grid;place-items:center;background:#0008;padding:24px}#bkp[hidden]{display:none}#bkp .card{width:min(360px,100%)}#bkp .pbar{margin:12px 0 8px}#bkp.drag{outline:3px dashed var(--cy);outline-offset:-14px}"; document.head.appendChild(bkSt);
function bkp(t, p, sub){ bkEl.hidden = false; bkEl.querySelector("h3").textContent = t; bkEl.querySelector("small").textContent = sub || ""; if(p != null) bkEl.querySelector("i").style.width = Math.round(p * 100) + "%"; }
const bkHide = () => { bkEl.hidden = true; bkEl.classList.remove("drag"); };
/* ===== Simpan ke IndexedDB + library, lalu buka ===== */
const BKF = {epub:epubBook, txt:txtBook, md:mdBook, markdown:mdBook, html:htmlBook, htm:htmlBook, xhtml:htmlBook, fb2:fb2Book, docx:docxBook, pdf:pdfBook};
const BKL = {epub:"EPUB", txt:"TXT", md:"Markdown", markdown:"Markdown", html:"HTML", htm:"HTML", xhtml:"HTML", fb2:"FB2", docx:"DOCX", pdf:"PDF"};
async function openBook(file){
  const ext = (file.name.split(".").pop() || "").toLowerCase(), fn = BKF[ext];
  if(!fn){ toast(/^(mobi|azw3?|kf8|prc)$/.test(ext) ? "MOBI/AZW belum didukung. Ubah ke EPUB dengan Calibre." : "Format ." + ext + " belum didukung."); return; }
  bkp("Membuka ebook", .03, file.name);
  try{
    const r = await fn(await file.arrayBuffer(), file.name.replace(/\.[^.]+$/, ""));
    bkp("Menyiapkan bab", .88, file.name);
    r.ch = r.ch.filter(c => c.h && (c.h.replace(/<[^>]*>/g, "").trim() || /<img/.test(c.h)));
    if(!r.ch.length) throw new Error("Tidak ada teks yang bisa dibaca di file ini.");
    const id = "b" + hash(file.name + file.size).toString(36), key = "book:" + id + "/", n = r.ch.length, d = await db();
    if(!d) throw new Error("Penyimpanan perangkat tidak tersedia.");
    r.ch.forEach((c, i) => { c.t = (c.t || "").trim() || "Bagian " + (i + 1); });
    bkp("Menyimpan ke perangkat", .93, n + " bab");
    await new Promise((ok, no) => {
      const tx = d.transaction("ch", "readwrite"), st = tx.objectStore("ch");
      st.put({url:key, meta:true, cover:r.cover || "", title:r.title, toc:r.ch.map(c => c.t), content:"", t:Date.now()});
      r.ch.forEach((c, i) => st.put({url:key + (i + 1), title:c.t, content:fin(c.h), next:i + 1 < n ? key + (i + 2) : null, t:Date.now()}));
      tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(new Error("Penyimpanan penuh atau gagal menyimpan."));
    });
    if(!lib[key]) lib[key] = {key, title:r.title, site:BKL[ext] + (r.author ? " · " + r.author : ""), hue:hash(id) % 360, fav:false, done:false, tags:["ebook"], prog:0, off:0, url:key + 1, chTitle:r.ch[0].t, t:Date.now(), book:true, total:n};
    else{ lib[key].t = Date.now(); lib[key].total = n; }
    store.set("lib", lib); $("lsheet").classList.remove("on");
    start(lib[key].url, lib[key].off); toast(r.title + " · " + n + " bab");
  }catch(e){ toast("Gagal membuka: " + e.message); }
  finally{ bkHide(); }
}
async function bookToc(box){   // daftar isi lengkap untuk buku yang sedang dibaca
  const key = novelKey(curEl.dataset.url), m = await cacheGet(key); if(!m || !m.toc) return;
  box.innerHTML = ""; box.appendChild(h("div", "grp", m.title + " · " + m.toc.length + " bab"));
  m.toc.forEach((t, i) => {
    const u = key + (i + 1), b = h("button", "crow" + (curEl.dataset.url === u ? " cur" : ""), (i + 1) + ". " + t);
    b.onclick = () => { $("csheet").classList.remove("on"); const s = [...document.querySelectorAll(".ch")].find(x => x.dataset.url === u); if(s){ ungone(s); window.scrollTo(0, s.getBoundingClientRect().top + scrollY); } else start(u); };
    box.appendChild(b);
  });
  const c = box.querySelector(".cur"); if(c) c.scrollIntoView({block:"center"});
}
$("fbook").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if(f) openBook(f); };
$("bbook").onclick = () => $("fbook").click();
let dg = 0;
addEventListener("dragenter", e => { if(e.dataTransfer && [...e.dataTransfer.types].includes("Files")){ dg++; bkEl.classList.add("drag"); bkp("Lepaskan file di sini", 0, "EPUB, TXT, MD, HTML, FB2, DOCX, PDF"); } });
addEventListener("dragleave", () => { if(--dg <= 0){ dg = 0; bkHide(); } });
addEventListener("dragover", e => e.preventDefault());
addEventListener("drop", e => { e.preventDefault(); dg = 0; bkHide(); const f = e.dataTransfer && e.dataTransfer.files[0]; if(f) openBook(f); });

const NATIVE = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
const NM = (() => {   // plugin native: Capacitor.Plugins (tanpa bundler), cadangan registerPlugin
  if(!NATIVE) return null;
  try{
    if(Capacitor.Plugins && Capacitor.Plugins.NovelMedia) return Capacitor.Plugins.NovelMedia;
    if(typeof Capacitor.registerPlugin === "function") return Capacitor.registerPlugin("NovelMedia");
  }catch(e){}
  return null;
})();
/* ===== Suara Microsoft Edge (online, lewat Cloudflare Worker pribadi) ===== */
const EDGE_URL_DEFAULT = "https://edge-tts.sherlocomp.workers.dev";   // isi dengan URL Worker agar tidak perlu mengetik di aplikasi
const EDGE = {au:new Audio(), c:new Map()};
if(TTS_OK){ const c0 = speechSynthesis.cancel.bind(speechSynthesis); speechSynthesis.cancel = () => { c0(); EDGE.au.pause(); if(NM) NM.stopSpeak().catch(() => {}); }; }
function edgeGet(text){
  const k = S.edgeVoice + "|" + S.rate + "|" + text;
  if(!EDGE.c.has(k)){
    const p = fetch(S.edgeUrl.replace(/\/+$/, "") + "/?voice=" + encodeURIComponent(S.edgeVoice) + "&rate=" + Math.round((S.rate - 1) * 100) + "&text=" + encodeURIComponent(text))
      .then(r => { if(!r.ok) throw new Error("HTTP " + r.status); return r.blob(); }).then(b => URL.createObjectURL(b));
    EDGE.c.set(k, p); p.catch(() => EDGE.c.delete(k));
    if(EDGE.c.size > 12){ const f = EDGE.c.keys().next().value; EDGE.c.get(f).then(u => URL.revokeObjectURL(u), () => {}); EDGE.c.delete(f); }
  }
  return EDGE.c.get(k);
}
function edgeSay(s, my){
  T.msg = "Edge memuat…"; ttsMark(s.range); ttsInfo(); mediaChk();
  const au = EDGE.au, nx = T.list[T.i + 1];
  const fail = e => { if(my !== T.tok || !T.on) return; T.edgeOff = true; T.msg = ""; toast("Suara Edge gagal (" + ((e && e.message) || "tidak bisa diputar") + "), memakai suara perangkat."); say(); };
  edgeGet(s.text).then(u => {
    if(my !== T.tok || !T.on) return;
    au.onended = () => { if(my === T.tok && T.on){ T.i++; say(); } };
    au.onerror = fail; au.src = u; au.onplaying = () => { T.msg = "Edge"; ttsInfo(); }; return au.play();
  }).catch(fail);
  if(nx) edgeGet(nx.text).catch(() => {});   // siapkan kalimat berikutnya agar tanpa jeda
}
function edgeUI(){ $("tedge").hidden = !S.edgeOn; $("tdev").hidden = !!S.edgeOn || !!NM; $("teng").value = S.edgeOn ? "edge" : "dev"; $("tev").value = S.edgeVoice; $("teu").value = S.edgeUrl; }
S.edgeVoice = S.edgeVoice || "id-ID-ArdiNeural"; S.edgeUrl = S.edgeUrl || EDGE_URL_DEFAULT;
if(!S.v5){ S.edgeOn = false; S.v5 = 1; applySettings(); }   // v5: suara perangkat jadi default
edgeUI();
$("teng").onchange = e => { S.edgeOn = e.target.value === "edge"; T.edgeOff = false; applySettings(); edgeUI(); if(S.edgeOn && !S.edgeUrl) toast("Isi URL Worker Edge TTS dulu."); };
$("tev").onchange = e => { S.edgeVoice = e.target.value; applySettings(); };
$("teu").onchange = e => { S.edgeUrl = e.target.value.trim(); T.edgeOff = false; applySettings(); };


/* ===== Native Android: TTS bawaan perangkat + notifikasi pemutar ===== */
let mediaOn = false, mediaT = "", askP = null;
const detectLang = t => ((t.match(/\b(the|and|was|his|her|that|with|you|had)\b/gi) || []).length >= 2 ? "en-US" : "id-ID");
async function mediaSync(){
  if(!NM) return;
  if(!T.on && !T.list.length){ if(mediaOn){ mediaOn = false; NM.hide().catch(() => {}); } return; }
  const sec = T.sec, title = (sec && sec.dataset.title) || "Bab", nov = (sec && lib[novelKey(sec.dataset.url)]) || {};
  mediaT = (sec && sec.dataset.title) || "";
  if(!askP) askP = NM.ask().catch(() => {});
  await askP;
  if(!T.on && !T.list.length) return;
  mediaOn = true; NM.show({title, text:nov.title || "Pembaca Novel", playing:T.on}).catch(() => {});
}
function mediaChk(){ if(NM && T.sec && (T.sec.dataset.title || "") !== mediaT) mediaSync(); }
/* Antrean native: ratusan kalimat dikirim sekaligus ke mesin suara HP, jadi bacaan terus jalan
   walau JavaScript ditahan Android saat aplikasi di latar belakang. id = "token:indeks". */
const Q_FIRST = 200, Q_MORE = 100;
function qItems(a, b){ const out = []; for(let k = a; k < b; k++) out.push({id:T.tok + ":" + k, text:T.list[k].text}); return out; }
function nativeSay(s, my){
  T.msg = "Perangkat memulai…"; ttsMark(s.range); ttsInfo(); mediaChk();
  const a = T.i, b = Math.min(T.list.length, a + Q_FIRST);
  T.q = {tok:my, end:b, over:false};
  clearTimeout(T.wd); T.wd = setTimeout(() => { if(my === T.tok && T.on && T.msg === "Perangkat memulai…") toast("Belum ada suara dari mesin HP. Cek volume media, atau pasang Google Speech Services."); }, 6000);
  const sample = T.list.slice(a, a + 5).map(x => x.text).join(" ");
  NM.speakQueue({items:qItems(a, b), lang:detectLang(sample), rate:S.rate, flush:true}).then(() => dlog("antrean " + a + "-" + b + " diterima mesin")).catch(e => {
    dlog("speak GAGAL: " + ((e && e.message) || JSON.stringify(e)));
    if(my === T.tok && T.on){ T.on = false; T.msg = ""; ttsUI(); toast("TTS perangkat gagal: " + ((e && e.message) || e)); }
  });
}
const qParse = id => { const m = /^(\d+):(\d+)$/.exec(String(id)); return m ? {tok:+m[1], idx:+m[2]} : null; };
function qAt(idx){   // kalimat idx mulai dibaca: sinkronkan penanda, isi ulang antrean bila hampir habis
  if(!T.q || idx >= T.list.length) return;
  T.i = idx; T.msg = "Perangkat"; ttsMark(T.list[idx].range); ttsInfo(); mediaChk();
  if(T.q.end - idx <= Q_MORE && T.q.end < T.list.length){
    const a = T.q.end, b = Math.min(T.list.length, a + Q_MORE); T.q.end = b;
    NM.speakQueue({items:qItems(a, b), lang:"", rate:S.rate, flush:false}).catch(() => {});
  }
}
function qFinished(){   // seluruh antrean habis: lanjut ke berikutnya (batch baru atau bab berikutnya)
  if(!T.q || T.q.over) return; T.q.over = true; T.i = T.q.end; say();
}
dlog("native=" + NATIVE + " NM=" + !!NM);
if(NM){
  NM.info && NM.info().then(r => dlog("info " + JSON.stringify(r))).catch(e => dlog("info gagal: " + ((e && e.message) || e)));
  NM.addListener("ttsStart", e => { const q = qParse(e.id); if(q && q.tok === T.tok && T.on) qAt(q.idx); });
  NM.addListener("ttsDone", e => { const q = qParse(e.id); if(q && q.tok === T.tok && T.on && T.q && q.idx === T.q.end - 1) qFinished(); });
  NM.addListener("ttsError", e => { const q = qParse(e.id); if(q && q.tok === T.tok && T.on){ T.on = false; ttsUI(); toast("Suara perangkat gagal. Coba lagi atau periksa mesin suara HP."); } });
  NM.addListener("mediaAction", e => { const f = {play:() => ttsPlay(), pause:ttsPause, next:() => ttsJump(1), prev:() => ttsJump(-1), stop:ttsStop}[e.action]; if(f) f(); });
  /* Saat aplikasi kembali tampil: sinkronkan posisi dengan mesin (event bisa terlewat saat JS ditahan) */
  const resync = () => { if(!T.on || !T.q) return; NM.status().then(r => {
    const q = qParse(r.id); if(!q || q.tok !== T.tok) return;
    qAt(q.idx); if(!r.speaking && q.idx >= T.q.end - 1) qFinished();
  }).catch(() => {}); };
  document.addEventListener("visibilitychange", () => { if(!document.hidden) resync(); });
  setInterval(() => { if(T.on) resync(); }, 4000);
}

