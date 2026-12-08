/* ===== Event ===== */
$("read").onclick = () => start($("url").value);
$("url").addEventListener("keydown", e => { if(e.key === "Enter") start($("url").value); });
function siteHost(){ return host(curEl && /^https?:/.test(curEl.dataset.url) ? curEl.dataset.url : $("url").value); }
$("cfg").onclick = () => {
  const hs = siteHost();
  $("sel").value = hs ? (S.sel[hs] || "") : ""; $("sel").disabled = !hs;
  $("selsite").textContent = hs ? "Berlaku untuk situs " + hs + ". Kosongkan bila tombol Next sudah terdeteksi otomatis." : "Buka satu bab dulu untuk mengatur selector situsnya.";
  $("sheet").classList.add("on");
};
$("close").onclick = () => $("sheet").classList.remove("on");
$("sheet").addEventListener("click", e => { if(e.target === $("sheet")) $("sheet").classList.remove("on"); });
$("mode").onchange = e => { S.mode = e.target.value; applySettings(); if(chs.length) renderTail(); };
$("auto").onchange = e => { S.auto = e.target.checked; applySettings(); if(chs.length) renderTail(); };
$("pre").oninput = e => { S.pre = +e.target.value; applySettings(); };
$("delay").oninput = e => { S.delay = +e.target.value; applySettings(); };
$("goal").oninput = e => { S.goal = +e.target.value; applySettings(); };
$("sel").onchange = e => {
  const h = siteHost(); if(!h) return;
  if(e.target.value.trim()) S.sel[h] = e.target.value.trim(); else delete S.sel[h];
  applySettings();
};
$("mode").value = S.mode; $("auto").checked = S.auto; $("pre").value = S.pre; $("delay").value = S.delay; $("goal").value = S.goal;

/* Ketuk tengah layar: tampil/sembunyi toolbar */
let barTap = 0;
document.addEventListener("click", e => {
  if(e.target.closest(".bar,.sheet,#home,button,a,textarea,input")) return;
  const nt = Date.now(); if(nt - barTap < 350){ barTap = 0; return; } barTap = nt;   // ketuk dua kali tidak menggeser toolbar dua kali
  const x = e.clientX / innerWidth, y = e.clientY / innerHeight;
  if(x > .25 && x < .75 && y > .25 && y < .75) $("bar").classList.toggle("hide");
});
addEventListener("scroll", onScroll, {passive:true});

/* Mode halaman: geser kiri di akhir bab = berikutnya, geser kanan di awal = sebelumnya */
let tx = null, ty = 0;
addEventListener("touchstart", e => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, {passive:true});
addEventListener("touchend", e => {
  if(S.mode !== "halaman" || tx === null || !chs.length) return;
  const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; tx = null;
  if(Math.abs(dx) < 80 || Math.abs(dy) > 60) return;
  const nx = chs[0].next;
  if(dx < 0 && nx && innerHeight + scrollY >= document.documentElement.scrollHeight - 40){ trail.push(nx); openChapter(nx); }
  else if(dx > 0 && scrollY < 40 && trail.length > 1){ trail.pop(); openChapter(trail[trail.length - 1]); }
}, {passive:true});

/* ===== Statistik baca (kunci stats, v1) ===== */
const dayKey = t => { const d = new Date(t || Date.now()); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
let stats = Object.assign({v:1, days:{}}, store.get("stats", {}));
stats.nov = stats.nov || {};
function sday(){ const k = dayKey(); return stats.days[k] || (stats.days[k] = {s:0, c:0, u:[]}); }
function countCh(url){
  const d = sday(); d.u = d.u || []; if(d.u.includes(url)) return;
  d.u.push(url); d.c++;
  for(const k in stats.days) if(k !== dayKey()) delete stats.days[k].u;
  store.set("stats", stats);
}
let lastAct = Date.now();
["scroll", "pointerdown", "keydown"].forEach(ev => addEventListener(ev, () => { lastAct = Date.now(); }, {passive:true}));
setInterval(() => {   // hitung waktu baca aktif tiap 5 detik
  if(document.hidden || !chs.length || $("home").classList.contains("on")) return;
  if(Date.now() - lastAct < 60000 || T.on || AS.on){ sday().s += 5; if(curEl && /^(https?:|book:)/.test(curEl.dataset.url)){ const nk = novelKey(curEl.dataset.url); stats.nov[nk] = (stats.nov[nk] || 0) + 5; } store.set("stats", stats); }
}, 5000);
const weekSecs = () => Array.from({length:7}, (_, i) => (stats.days[dayKey(Date.now() - (6 - i) * 864e5)] || {s:0}).s);
function streak(){
  const ok = i => ((stats.days[dayKey(Date.now() - i * 864e5)] || {}).s || 0) >= 60;
  let i = ok(0) ? 0 : 1, n = 0; while(ok(i)){ n++; i++; } return n;
}
const mins = s => s < 3600 ? [Math.round(s / 60), "mnt"] : [(s / 3600).toFixed(1), "jam"];

/* ===== Beranda ===== */
function ring(p){
  return '<svg class="ring" viewBox="0 0 36 36" role="img" aria-label="Progres ' + p + ' persen"><circle cx="18" cy="18" r="15" stroke="#ffffff33" stroke-width="3.4"/><circle class="v" cx="18" cy="18" r="15" stroke="#22d3d0" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="' + (p * .9425).toFixed(1) + ' 94.2" transform="rotate(-90 18 18)"/><text x="18" y="21" text-anchor="middle" font-size="8" font-weight="700" fill="#fff" stroke="none">' + p + '%</text></svg>';
}
function spark(v){
  const mx = Math.max(60, ...v), d = v.map((y, i) => (i ? "L" : "M") + (i * 20) + " " + (33 - y / mx * 28).toFixed(1)).join("");
  return '<svg class="spark" viewBox="0 0 120 36" preserveAspectRatio="none" aria-hidden="true"><path d="' + d + 'L120 36L0 36Z" fill="currentColor" opacity=".18" stroke="none"/><path d="' + d + '" stroke="currentColor"/></svg>';
}
const hideHome = () => $("home").classList.remove("on");
function toast(m, label, fn){
  const t = $("toast"); t.textContent = m; t.classList.toggle("act", !!label);
  if(label){ const b = h("button", "btn btn-g", label); b.onclick = () => { fn(); t.classList.remove("on"); }; t.append(b); }
  t.classList.add("on"); clearTimeout(t.k); t.k = setTimeout(() => t.classList.remove("on"), label ? 6000 : 2600);
}
function resume(n){ hideHome(); if(!(curEl && curEl.dataset.url === n.url)) start(n.url, n.off); }
function showHome(){ homeView = "beranda"; renderHome(); $("home").classList.add("on"); $("bar").classList.remove("hide"); }
let homeView = "beranda";
function setView(v){ homeView = v; renderHome(); }
function pnav(box){
  const n = h("nav", "pnav"); n.setAttribute("aria-label", "Navigasi utama");
  [["Beranda", () => setView("beranda"), homeView === "beranda"], ["Library", () => { renderLib(); $("lsheet").classList.add("on"); }, 0],
   ["Statistik", () => setView("statistik"), homeView === "statistik"], ["Pengaturan", () => $("cfg").click(), 0]].forEach(([t, f, on]) => {
    const b = h("button", "pill" + (on ? " on" : ""), t); if(on) b.setAttribute("aria-current", "page"); b.onclick = f; n.appendChild(b);
  });
  box.appendChild(n);
}
const NS = "http://www.w3.org/2000/svg", HARI = ["M", "S", "S", "R", "K", "J", "S"];
function renderStats(box){
  const g = h("div", "hgrid"); box.appendChild(g);
  const days = Array.from({length:14}, (_, i) => { const t = Date.now() - (13 - i) * 864e5, d = stats.days[dayKey(t)] || {}; return {t, s:d.s || 0, c:d.c || 0}; });
  const wk = days.slice(7), tot = wk.reduce((a, x) => a + x.s, 0), chap = wk.reduce((a, x) => a + x.c, 0), tm = mins(tot);
  const G = S.goal * 60, mx = Math.max(G, ...days.map(x => x.s));
  const hero = h("section", "card card-hero wide"), big = h("div", "big", String(tm[0]));
  big.appendChild(h("small", "", " " + tm[1] + " dalam 7 hari"));
  hero.append(h("div", "lbl", "Ringkasan minggu ini"), big, h("small", "", chap + " bab dibaca · streak " + streak() + " hari"));
  const bc = h("section", "card"); bc.appendChild(h("h3", "", "Waktu baca harian"));
  let bars = "";
  wk.forEach((x, i) => { const ht = x.s / mx * 84, last = i === 6;
    bars += '<rect x="' + (i * 40 + 8) + '" y="' + (96 - ht).toFixed(1) + '" width="24" height="' + Math.max(2, ht).toFixed(1) + '" rx="6" fill="var(' + (last ? "--bl" : "--cy") + ')"/><text x="' + (i * 40 + 20) + '" y="112" text-anchor="middle" fill="currentColor">' + HARI[new Date(x.t).getDay()] + "</text>"; });
  const sv = document.createElementNS(NS, "svg"); sv.setAttribute("viewBox", "0 0 280 120"); sv.setAttribute("class", "chart bars"); sv.setAttribute("role", "img");
  sv.setAttribute("aria-label", "Grafik batang waktu baca 7 hari: " + wk.map(x => HARI[new Date(x.t).getDay()] + " " + Math.round(x.s / 60) + " menit").join(", ")); sv.innerHTML = bars; bc.appendChild(sv);
  const dc = h("section", "card"), p = Math.min(100, Math.round(days[13].s / G * 100)), row = h("div", "hrow"), tx = h("div"), rg = h("div", "ringw");
  dc.appendChild(h("h3", "", "Target harian"));
  tx.append(h("b", "", p + "% tercapai"), h("small", "", "Target " + S.goal + " menit per hari"));
  rg.innerHTML = '<svg class="ring" viewBox="0 0 36 36" role="img" aria-label="Target harian ' + p + ' persen"><circle cx="18" cy="18" r="15" stroke="var(--cb)" stroke-width="3.4"/><circle class="v" cx="18" cy="18" r="15" stroke="var(--cy)" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="' + (p * .9425).toFixed(1) + ' 94.2" transform="rotate(-90 18 18)"/><text x="18" y="21" text-anchor="middle" font-size="8" font-weight="700" fill="currentColor" stroke="none">' + p + '%</text></svg>';
  row.append(tx, rg); dc.appendChild(row);
  const tc = h("section", "card wide"); tc.appendChild(h("h3", "", "Tren 14 hari"));
  const pts = days.map((x, i) => [i * 280 / 13 + 0, 100 - x.s / mx * 90]);
  const ls = document.createElementNS(NS, "svg"); ls.setAttribute("viewBox", "0 -4 280 120"); ls.setAttribute("class", "chart"); ls.setAttribute("role", "img"); ls.setAttribute("aria-label", "Grafik garis waktu baca 14 hari, menit per hari: " + days.map(x => Math.round(x.s / 60)).join(", "));
  ls.innerHTML = '<path d="' + pts.map((q, i) => (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1)).join("") + '" fill="none" stroke="var(--cy)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>' +
    pts.map(q => '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="3" fill="var(--bl)"/>').join("");
  tc.appendChild(ls);
  const nc = h("section", "card wide"); nc.appendChild(h("h3", "", "Novel teratas"));
  const top = Object.values(lib).sort((a, b) => (stats.nov[b.key] || 0) - (stats.nov[a.key] || 0) || (b.prog || 0) - (a.prog || 0)).slice(0, 3);
  if(!top.length) nc.appendChild(h("small", "", "Belum ada novel. Buka satu bab dari Beranda untuk memulai."));
  top.forEach(x => {
    const r = h("button", "lrow"), cv = h("div", "mc"), inf = h("div"), pb = h("div", "pbar"), bi = h("i"), pc = Math.round((x.prog || 0) * 100);
    cv.style.background = "linear-gradient(135deg,hsl(" + x.hue + " 45% 38%),hsl(" + (x.hue + 40) + " 50% 20%))"; bi.style.width = pc + "%"; pb.appendChild(bi);
    const tt = mins(stats.nov[x.key] || 0); inf.append(h("b", "", x.title), h("small", "", x.site + " · " + pc + "% · " + tt[0] + " " + tt[1]), pb); r.append(cv, inf); r.onclick = () => resume(x); nc.appendChild(r);
  });
  g.append(hero, bc, dc, tc, nc);
}
function renderHome(){
  const box = $("home"); box.innerHTML = ""; pnav(box);
  if(homeView === "statistik") return renderStats(box);
  const g = h("div", "hgrid"); box.appendChild(g);
  const items = Object.values(lib).sort((a, b) => b.t - a.t), n = items[0], d = stats.days[dayKey()] || {s:0, c:0};
  const hero = h("section", "card card-hero wide"); hero.appendChild(h("div", "lbl", "Lanjutkan membaca"));
  if(n){
    const row = h("div", "hrow"), tx = h("div"), rg = h("div", "ringw");
    tx.append(h("h2", "", n.title), h("small", "", n.chTitle || n.site)); rg.innerHTML = ring(Math.round((n.prog || 0) * 100)); row.append(tx, rg);
    const sp = h("div", "spk"); sp.innerHTML = spark(weekSecs());
    const b = h("button", "btn btn-p", "Lanjutkan"); b.onclick = () => resume(n);
    hero.append(row, sp, h("small", "", "Waktu baca 7 hari terakhir"), b);
  }else hero.append(h("h2", "", "Belum ada bacaan"), h("small", "", "Tempel tautan bab pertama di kartu bawah untuk mulai."));
  const td = h("section", "card"), m = h("div", "metrics"), mt = mins(d.s); td.appendChild(h("h3", "", "Hari ini"));
  [["Waktu baca", mt[0], mt[1]], ["Bab", d.c, "bab"], ["Streak", streak(), "hari"]].forEach(x => {
    const c = h("div"), v = h("div", "big", String(x[1])); v.appendChild(h("small", "", " " + x[2])); c.append(h("div", "lbl", x[0]), v); m.appendChild(c);
  });
  td.appendChild(m);
  const lb = h("section", "card"); lb.appendChild(h("h3", "", "Library"));
  if(!items.length) lb.appendChild(h("small", "", "Library masih kosong. Novel masuk otomatis saat kamu membuka bab."));
  items.slice(0, 3).forEach(x => {
    const r = h("button", "lrow"), cv = h("div", "mc"), inf = h("div"), pb = h("div", "pbar"), bi = h("i"), pc = Math.round((x.prog || 0) * 100);
    cv.style.background = "linear-gradient(135deg,hsl(" + x.hue + " 45% 38%),hsl(" + (x.hue + 40) + " 50% 20%))";
    bi.style.width = pc + "%"; pb.appendChild(bi);
    inf.append(h("b", "", x.title), h("small", "", x.site + " · " + pc + "%"), pb);
    r.append(cv, inf); r.onclick = () => resume(x); lb.appendChild(r);
  });
  const all = h("button", "btn btn-g", "Lihat semua"); all.onclick = () => { renderLib(); $("lsheet").classList.add("on"); }; lb.appendChild(all);
  const ps = h("section", "card wide"), pr = h("div", "paste"), f = h("input", "field"); ps.appendChild(h("h3", "", "Tempel tautan"));
  f.type = "url"; f.placeholder = "https://…/bab-1"; f.inputMode = "url"; f.setAttribute("aria-label", "URL bab");
  const go = () => { let u = f.value.trim(); if(!u) return toast("Tempel tautan bab dulu."); if(!/^https?:\/\//i.test(u)) u = "https://" + u; start(u); };
  const rd = h("button", "btn btn-p", "Baca"), pc = h("button", "btn btn-s", "Tempel dari clipboard");
  rd.onclick = go; f.onkeydown = e => { if(e.key === "Enter") go(); };
  pc.onclick = async () => { try{ f.value = (await navigator.clipboard.readText()).trim(); }catch(e){ toast("Izin clipboard ditolak. Tempel manual."); } };
  pr.append(f, pc, rd); ps.appendChild(pr);
  const eb = h("section", "card wide"), ea = h("div", "acts"), eo = h("button", "btn btn-p", "Pilih file ebook"); eo.onclick = () => $("fbook").click(); ea.appendChild(eo);
  eb.append(h("h3", "", "Buka file ebook"), h("small", "", "EPUB, TXT, Markdown, HTML, FB2, DOCX, atau PDF. File dibaca di perangkat, tidak diunggah."), ea);
  const inst = typeof installCard === "function" ? installCard() : null; if(inst) g.appendChild(inst);
  g.append(hero, td, lb, eb, ps);
  if(!items.length){
    const ob = h("section", "card wide"), ol = h("ol", "steps"); ob.appendChild(h("h3", "", "Cara memulai"));
    ["Tempel tautan bab pertama di kartu di atas, lalu ketuk Baca.", "Ketuk tengah layar untuk menampilkan atau menyembunyikan toolbar.", "Ketuk dua kali pada kalimat untuk mendengarkan lewat TTS.", "Pilih teks untuk menyorot atau mencatat."].forEach(x => ol.appendChild(h("li", "", x)));
    ob.appendChild(ol); g.appendChild(ob);
  }
}
$("burl").onclick = () => { const b = $("bar"); b.classList.remove("hide"); b.classList.toggle("url"); if(b.classList.contains("url")) $("url").focus(); };
$("btop").onclick = () => window.scrollTo({top:0, behavior:matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth"});
$("bcl").onclick = () => {
  const box = $("clist"); box.innerHTML = "";
  chs.forEach((c, i) => {
    const b = h("button", "crow" + (curEl && curEl.dataset.url === c.url ? " cur" : ""), (i + 1) + ". " + (c.title || c.url));
    b.onclick = () => {
      $("csheet").classList.remove("on");
      const sec = [...document.querySelectorAll(".ch")].find(x => x.dataset.url === c.url);
      if(sec){ ungone(sec); window.scrollTo(0, sec.getBoundingClientRect().top + scrollY); }
    };
    box.appendChild(b);
  });
  if(!chs.length) box.appendChild(h("p", "empty", "Belum ada bab yang dibuka."));
  $("csheet").classList.add("on"); savedList(box);
};
async function savedList(box){
  if(!curEl) return;
  if(isBook(curEl.dataset.url)) return bookToc(box);
  const k = novelKey(curEl.dataset.url), have = new Set(chs.map(c => c.url)), d = await db(); if(!d) return;
  const all = await new Promise(res => { const q = d.transaction("ch").objectStore("ch").getAll(); q.onsuccess = () => res(q.result); q.onerror = () => res([]); });
  const list = all.filter(c => c.url.startsWith(k) && !have.has(c.url)).sort((a, b) => a.url.localeCompare(b.url, undefined, {numeric:true})).slice(0, 300);
  if(!list.length || box.querySelector(".grp") || !$("csheet").classList.contains("on")) return;
  box.appendChild(h("div", "grp", "Tersimpan di perangkat (" + list.length + ")"));
  list.forEach(c => { const b = h("button", "crow", c.title || c.url); b.onclick = () => { $("csheet").classList.remove("on"); start(c.url); }; box.appendChild(b); });
}
$("bhome").onclick = () => $("home").classList.contains("on") && chs.length ? hideHome() : showHome();

/* Wake lock hilang saat tab tersembunyi: ambil lagi; tinggi dock untuk posisi tombol mengambang */
document.addEventListener("visibilitychange", () => { wl = null; if(!document.hidden && (T.on || AS.on)) awake(true); });
addEventListener("error", e => { try{ toast("Galat: " + (e.message || "tidak dikenal")); }catch(_){} });
/* Diagnostik sentuhan + cadangan: bila klik tombol pemutar tidak terpicu, pakai pointerup */
document.addEventListener("pointerdown", e => { const t = e.target; dlog("sentuh: " + ((t.closest && t.closest("button") && t.closest("button").id) || t.id || (t.tagName + "." + String(t.className && t.className.baseVal !== undefined ? t.className.baseVal : t.className).slice(0, 20)))); }, true);
/* Android sering membatalkan gestur (pointercancel) sehingga klik tak pernah terpicu: aktifkan tombol saat disentuh */
["tplay", "tprev", "tnext", "tstop", "tmore"].forEach(id => { const b = $(id), f = b && b.onclick; if(!f) return; let last = 0;
  const run = how => { const n = Date.now(); if(n - last < 450) return; last = n; dlog("tombol " + id + " (" + how + ")"); f.call(b); };
  b.onclick = () => run("klik");
  b.addEventListener("pointerdown", () => run("sentuh"));
});
/* Pemutar TTS selalu tampil di bawah layar */
$("tts").classList.add("on");
/* Cadangan untuk WebView tanpa :has(): tampilkan dock lewat kelas */
(() => { const dk = document.querySelector(".dock"), bars = document.querySelectorAll(".ttsbar");
  const sync = () => { const on = [...bars].some(b => b.classList.contains("on")); dk.classList.toggle("on", on); dk.style.display = on ? "block" : ""; document.body.classList.toggle("dock-on", on); };
  if(window.MutationObserver) bars.forEach(b => new MutationObserver(sync).observe(b, {attributes:true, attributeFilter:["class"]})); sync(); })();
if(window.ResizeObserver){ const dk = document.querySelector(".dock"); new ResizeObserver(() => document.documentElement.style.setProperty("--dockh", dk.offsetHeight + "px")).observe(dk); }
