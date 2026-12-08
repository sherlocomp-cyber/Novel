/* ===== Utilitas ===== */
const $ = id => document.getElementById(id);
const RM = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
const store = {
  get(k, d){ try{ const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }
};

/* ===== Proxy pribadi (ubah di satu tempat ini) ===== */
const PROXY_PRIBADI = "https://proxy-novel.syahbuan1525.workers.dev/?url=";

/* ===== Pengaturan ===== */
const DEFAULTS = {
  theme:"ombak", fs:19, ff:"Georgia,serif", lh:17.5, ps:10, w:680, mg:20, ta:"left",
  proxies:["https://corsproxy.io/?url=","https://api.allorigins.win/raw?url=","https://api.codetabs.com/v1/proxy?quest="],
  myproxy:PROXY_PRIBADI, voice:"", rate:1, asp:6, ttsNext:true, mode:"infinite", auto:true, pre:2, delay:1, goal:30, sel:{}, skipChars:"", footers:["If you find any errors ( Ads popup, ads redirect, broken links, non-standard content, etc.. ), Please let us know < report chapter > so we can fix it as soon as possible."]
};
const S = Object.assign({}, DEFAULTS, store.get("settings", {}));
if(!S.v11){ S.theme = "ombak"; S.v11 = 1; }   // v11: tema Ombak jadi tampilan awal
if(!S.myproxy) S.myproxy = DEFAULTS.myproxy;  // proxy bawaan bila kolom kosong
if(!S.v12){ if(!(S.footers || []).length) S.footers = DEFAULTS.footers.slice(); S.v12 = 1; }   // v12: footer contoh NovelFull
const THEMES = ["ombak","buih","otomatis","terang","gelap","sepia","amoled","kertas"];

function applySettings(){
  const r = document.documentElement, s = r.style;
  r.dataset.theme = S.theme; r.dataset.skin = (S.theme === "ombak" || S.theme === "buih") ? "ombak" : "";
  s.setProperty("--fs", S.fs+"px"); s.setProperty("--ff", S.ff);
  s.setProperty("--lh", S.lh/10); s.setProperty("--ps", S.ps/10+"em");
  s.setProperty("--w", S.w+"px"); s.setProperty("--mg", S.mg+"px"); s.setProperty("--ta", S.ta); updateThemeColor();
  store.set("settings", S);
}

function buildPanel(){
  $("themes").innerHTML = "";
  THEMES.forEach(t => {
    const b = document.createElement("button");
    b.textContent = t[0].toUpperCase() + t.slice(1);
    b.className = t === S.theme ? "on" : ""; b.setAttribute("aria-pressed", String(t === S.theme));
    b.onclick = () => { S.theme = t; applySettings(); buildPanel(); };
    $("themes").appendChild(b);
  });
  ["fs","lh","ps","w","mg"].forEach(k => { $(k).value = S[k]; $(k).oninput = e => { S[k] = +e.target.value; applySettings(); }; });
  ["ff","ta"].forEach(k => { $(k).value = S[k]; $(k).onchange = e => { S[k] = e.target.value; applySettings(); }; });
  $("proxies").value = S.proxies.join("\n");
  $("proxies").onchange = e => { S.proxies = e.target.value.split("\n").map(x => x.trim()).filter(Boolean); applySettings(); };
  $("skipc").value = S.skipChars || "";
  $("skipc").onchange = e => { S.skipChars = e.target.value.replace(/\s/g, ""); applySettings(); toast("Berlaku saat TTS memutar bab berikutnya."); };
  $("foot").value = (S.footers || []).join("\n");
  $("foot").onchange = e => { S.footers = e.target.value.split("\n").map(x => x.trim()).filter(Boolean); applySettings(); document.querySelectorAll("#doc section.ch > div").forEach(hideFooters); };
  $("myproxy").value = S.myproxy;
  $("myproxy").onchange = e => { S.myproxy = e.target.value.trim(); applySettings(); };
}

/* ===== Pengambilan halaman lewat proxy (retry + pindah proxy) ===== */
async function fetchHTML(url){
  const errs = [];
  const one = async p => {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 12000);
    try{
      const res = await fetch(p + encodeURIComponent(url), {signal:ctl.signal});
      if(!res.ok) throw new Error("HTTP " + res.status);
      const text = await res.text();
      if(text.length < 200) throw new Error("respons terlalu pendek");
      return text;
    }catch(e){
      errs.push(host(p) + ": " + (e.name === "AbortError" ? "waktu habis" : e.message === "Failed to fetch" ? "diblokir/CORS" : e.message));
      throw e;
    }finally{ clearTimeout(t); }
  };
  /* Proxy sendiri dicoba dulu; lalu proxy publik dicoba bersamaan, yang tercepat dipakai */
  for(const group of [S.myproxy ? [S.myproxy] : [], S.proxies]){
    if(!group.length) continue;
    try{ return await Promise.any(group.map(one)); }catch(e){}
  }
  throw new Error(errs.length ? errs.join(" | ") : "Tidak ada proxy yang diatur.");
}

/* ===== Cache IndexedDB ===== */
let dbp;
function db(){
  return dbp || (dbp = new Promise(res => {
    try{
      const r = indexedDB.open("novel", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("ch", {keyPath:"url"});
      r.onsuccess = () => res(r.result); r.onerror = () => res(null);
    }catch(e){ res(null); }
  }));
}
async function cacheGet(url){
  const d = await db(); if(!d) return null;
  return new Promise(res => { const q = d.transaction("ch").objectStore("ch").get(url); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); });
}
let putN = 0;
async function cachePut(ch){ const d = await db(); if(d) d.transaction("ch", "readwrite").objectStore("ch").put(ch); if(++putN % 20 === 0) cachePrune(); }

/* ===== Deteksi tombol Next (selector manual, rel=next, teks link, pola angka) ===== */
const host = u => { try{ return new URL(u).hostname; }catch(e){ return ""; } };
const NEXT_RE = /^(next( chapter| page)?|selanjutnya|berikutnya|lanjut|(chapter|bab) (berikutnya|selanjutnya)|下一章|下一页|下一頁|下章)$/i;
function absUrl(h, base){
  if(!h || h[0] === "#" || /^javascript:/i.test(h)) return null;
  try{ return new URL(h, base).href; }catch(e){ return null; }
}
function detectNext(doc, url){
  const sel = S.sel[host(url)];
  if(sel){ try{ const m = doc.querySelector(sel); const u = m && absUrl(m.getAttribute("href"), url); if(u) return u; }catch(e){} }
  const rel = doc.querySelector("link[rel~=next],a[rel~=next]");
  if(rel){ const u = absUrl(rel.getAttribute("href"), url); if(u) return u; }
  for(const a of doc.querySelectorAll("a[href]")){
    const t = a.textContent.replace(/[\s›»>→«<←]+/g, " ").trim();
    if(NEXT_RE.test(t)){ const u = absUrl(a.getAttribute("href"), url); if(u && u !== url) return u; }
  }
  const m = url.match(/^(.*?)(\d+)(\D*)$/);  // angka bab terakhir pada URL
  return m ? m[1] + (+m[2] + 1) + m[3] : null;
}

/* ===== Ekstraksi konten: Readability, lalu fallback paragraf ===== */
function extract(html, url){
  const doc = new DOMParser().parseFromString(html, "text/html");
  const base = doc.createElement("base"); base.href = url; doc.head.prepend(base);
  const next = detectNext(doc, url);
  let title = (doc.title || "").trim(), content = "";
  try{
    if(window.Readability){
      const a = new Readability(doc.cloneNode(true)).parse();
      if(a && a.textContent && a.textContent.length > 200){ title = a.title || title; content = a.content; }
    }
  }catch(e){}
  if(!content) content = [...doc.querySelectorAll("p")].filter(p => p.textContent.trim().length > 20).map(p => "<p>" + p.innerHTML + "</p>").join("");
  if(!content) throw new Error("Konten bab tidak ditemukan di halaman ini.");
  return {title, content, next};
}
const clean = h => DOMPurify.sanitize(h, {FORBID_TAGS:["style","form","iframe"], FORBID_ATTR:["style","class","id"]});

/* ===== Ambil bab: cache dulu, lalu jaringan (tanpa request ganda) ===== */
const inflight = {};
function getChapter(url){
  return inflight[url] || (inflight[url] = (async () => {
    try{
      const hit = await cacheGet(url); if(hit) return hit;
      if(isBook(url)) throw new Error("Isi buku ini tidak ada di perangkat. Buka ulang file ebook lewat tombol Buka ebook.");
      const x = extract(await fetchHTML(url), url);
      const ch = {url, title:x.title, content:clean(x.content), next:x.next, t:Date.now()};
      cachePut(ch); return ch;
    }finally{ delete inflight[url]; }
  })());
}

/* ===== Status bab ===== */
let chs = [], tail = null, curEl = null, busy = false, failed = false, pf = 0, trail = [];

function fill(sec, ch){
  sec.innerHTML = "";
  const h = document.createElement("h1"); h.textContent = ch.title || ch.url;
  const b = document.createElement("div"); b.innerHTML = ch.content;
  sec.append(h, b); hideFooters(b); applyMarks(sec);
}
/* Sembunyikan paragraf footer (mis. promosi situs) dan buang karakter tertentu dari suara */
function hideFooters(root){
  root.querySelectorAll("[data-ft]").forEach(e => { e.hidden = false; e.removeAttribute("data-ft"); });
  const nz = x => x.toLowerCase().replace(/\s+/g, " ").trim();   // abaikan beda spasi/huruf besar
  const pats = (S.footers || []).map(nz).filter(Boolean);
  if(!pats.length) return;
  root.querySelectorAll("p,li,div,blockquote").forEach(e => {
    if(e.querySelector("p,li,div,blockquote")) return;
    const t = nz(e.textContent);
    if(pats.some(p => t.includes(p))){ e.hidden = true; e.setAttribute("data-ft", "1"); }
  });
}
function speakText(t){
  const cs = [...new Set([...(S.skipChars || "")].filter(c => !/\s/.test(c)))];
  if(!cs.length) return t;
  const re = new RegExp("[" + cs.map(c => c.replace(/[\\\]\[^-]/g, "\\$&")).join("") + "]", "g");
  return t.replace(re, "").replace(/\s{2,}/g, " ").trim();
}
function sectionFor(ch){
  const s = document.createElement("section");
  s.className = "ch"; s.dataset.url = ch.url; s.dataset.title = ch.title || "";
  fill(s, ch); return s;
}
function skeleton(){ $("doc").setAttribute("aria-busy", "true");
  $("doc").innerHTML = '<div class="sk"><div style="width:60%;height:26px"></div>' +
    Array.from({length:9}, (_, i) => '<div style="width:' + (i % 4 === 3 ? 70 : 100) + '%"></div>').join("") + "</div>";
}

/* Bagian bawah: pesan status + tombol navigasi sesuai mode */
function renderTail(msg){
  tail.innerHTML = "";
  if(msg){ const p = document.createElement("p"); p.className = "empty"; p.style.padding = "16px 0"; p.textContent = msg; tail.appendChild(p); }
  const last = chs[chs.length - 1], nav = document.createElement("div"); nav.className = "nav";
  const mk = (t, fn) => { const b = document.createElement("button"); b.textContent = t; b.onclick = fn; nav.appendChild(b); };
  if(S.mode !== "infinite" && trail.length > 1) mk("‹ Bab sebelumnya", () => { trail.pop(); openChapter(trail[trail.length - 1]); });
  if(last && last.next){
    if(S.mode !== "infinite") mk("Bab berikutnya ›", () => { trail.push(last.next); openChapter(last.next); });
    else if(!S.auto || failed) mk("Muat bab berikutnya", () => { failed = false; loadMore(true); });
  }
  if(nav.children.length) tail.appendChild(nav);
}

function mountFirst(ch, off){
  if(T.on && !T.adv) ttsStop();
  const doc = $("doc"); doc.removeAttribute("aria-busy"); doc.innerHTML = "";
  chs = [ch]; failed = false; pf++;
  const sec = sectionFor(ch); doc.appendChild(sec);
  tail = document.createElement("div"); doc.appendChild(tail);
  curEl = sec; syncCurrent(sec); renderTail();
  window.scrollTo(0, off ? sec.getBoundingClientRect().top + scrollY + off : 0);
  lastY = scrollY; $("bar").classList.add("hide"); prefetch(ch);
  setTimeout(onScroll, 300);
}

/* Sinkronkan judul, URL, dan posisi dengan bab yang sedang terlihat */
function syncCurrent(el){
  const u = el.dataset.url;
  if(/^https?:/.test(u)) $("url").value = u;
  document.title = el.dataset.title || "Pembaca Novel";
  try{ history.replaceState(history.state, "", "#" + u); }catch(e){}
  store.set("last", u); track(u, el.dataset.title); if(/^(https?:|book:)/.test(u)) countCh(u);
}

/* Prefetch 1-3 bab ke depan dengan jeda antar request */
async function prefetch(ch){
  const my = pf; let c = ch;
  for(let i = 0; i < S.pre; i++){
    if(!c.next || isBook(c.next)) return;
    try{ c = await getChapter(c.next); }catch(e){ return; }
    await new Promise(r => setTimeout(r, S.delay * 1000));
    if(my !== pf) return;
  }
}

/* Tambahkan bab berikutnya di bawah (infinite scroll) */
async function loadMore(force){
  if(busy || S.mode !== "infinite" || (!S.auto && !force) || (failed && !force)) return;
  const last = chs[chs.length - 1];
  if(!last.next){ renderTail(isBook(last.url) ? "Akhir buku." : "Tidak ada bab berikutnya. Jika seharusnya ada, isi selector Next di Pengaturan."); return; }
  if(chs.some(c => c.url === last.next)) return;
  busy = true; renderTail("Memuat bab berikutnya…");
  try{
    const ch = await getChapter(last.next);
    chs.push(ch); $("doc").insertBefore(sectionFor(ch), tail); renderTail(); prefetch(ch);
  }catch(e){ failed = true; renderTail("Berhenti: " + e.message); }
  busy = false;
}

/* Lepas bab jauh dari DOM (virtualisasi), pulihkan saat didekati lagi */
function manage(secs){
  if(secs.length < 4) return;
  const ci = secs.indexOf(curEl);
  secs.forEach((s, i) => {
    const r = s.getBoundingClientRect(), far = r.bottom < -innerHeight * 1.5 || r.top > innerHeight * 2.5;
    if(!s.classList.contains("gone")){
      if(far && Math.abs(i - ci) > 1){ s.style.height = r.height + "px"; s.innerHTML = ""; s.classList.add("gone"); }
    }else if(!far){
      const c = chs.find(x => x.url === s.dataset.url);
      if(c){ fill(s, c); s.classList.remove("gone"); s.style.height = ""; }
    }
  });
}

let tick = false, saveT, lastY = 0;
function onScroll(){
  if(tick) return; tick = true;
  requestAnimationFrame(() => {
    tick = false;
    const secs = [...document.querySelectorAll(".ch")]; if(!secs.length) return;
    let cur = secs[0];
    for(const s of secs) if(s.getBoundingClientRect().top <= innerHeight * 0.4) cur = s;
    if(cur !== curEl){ curEl = cur; syncCurrent(cur); }
    const y = scrollY, dy = y - lastY, rc = cur.getBoundingClientRect();
    $("prog").style.transform = "scaleX(" + Math.max(0, Math.min(1, -rc.top / Math.max(1, rc.height - innerHeight))).toFixed(3) + ")";
    $("fabs").classList.toggle("on", y > 300); if(fm.classList.contains("on")) placeFm();
    if(Math.abs(dy) > 10){
      if(!$("home").classList.contains("on") && !document.querySelector(".sheet.on") && !$("bar").classList.contains("url")) $("bar").classList.toggle("hide", dy > 0 && y > 80);
      lastY = y;
    }
    const r = secs[secs.length - 1].getBoundingClientRect();
    if((innerHeight - r.top) / r.height >= 0.8) loadMore();
    manage(secs);
    clearTimeout(saveT);
    saveT = setTimeout(() => savePos(cur), 500);
  });
}

/* ===== Buka bab & galat ===== */
async function openChapter(url, off){
  url = (url || "").trim();
  if(!/^https?:\/\//i.test(url) && !isBook(url)){ showError("URL harus diawali http:// atau https://", url); return; }
  skeleton();
  try{ mountFirst(await getChapter(url), off); }
  catch(e){ showError(e.message, url); }
}
function start(url, off){ hideHome(); $("bar").classList.remove("url"); if(T.on) ttsStop(); if(AS.on) asStop(); trail = [url.trim()]; return openChapter(url, off); }

function showError(msg, url){ $("doc").removeAttribute("aria-busy");
  $("doc").innerHTML = '<div class="err" role="alert"><strong>Gagal memuat bab.</strong><p>' + msg.replace(/</g, "&lt;") +
    '</p><p>Coba ganti urutan proxy atau isi proxy sendiri di Pengaturan. Situs dengan Cloudflare, login, atau konten JS tidak selalu bisa diambil. ' +
    'Sebagai gantinya, tempel HTML atau teks bab di bawah.</p><textarea id="manual" placeholder="Tempel HTML atau teks bab"></textarea>' +
    '<button id="mbtn" style="padding:9px 14px;border-radius:10px;background:var(--acc);color:var(--bg)">Tampilkan teks</button></div>';
  const er = h("div", "acts"), rt = h("button", "btn btn-p", "Coba lagi"), px = h("button", "btn btn-s", "Pengaturan proxy");
  rt.onclick = () => openChapter(url); px.onclick = () => $("cfg").click(); er.append(rt, px); $("doc").querySelector(".err").insertBefore(er, $("manual"));
  $("mbtn").onclick = () => {
    const raw = $("manual").value.trim(); if(!raw) return;
    const html = /<\w+[^>]*>/.test(raw) ? raw : raw.split(/\n+/).map(l => "<p>" + l.replace(/</g, "&lt;") + "</p>").join("");
    trail = []; mountFirst({url:url || "manual:" + Date.now(), title:"Bab (tempel manual)", content:clean(html), next:null});
  };
}

/* ===== Helper DOM, unduh ===== */
function h(tag, cls, text){ const e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e; }
function download(name, text, type){
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], {type}));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
}

