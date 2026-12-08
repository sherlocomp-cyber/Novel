/* ===== Text-to-Speech (Web Speech API) ===== */
/* WebView aplikasi bisa tidak punya speechSynthesis; di APK suara lewat plugin native, jadi sediakan pengganti kosong agar semua kode TTS tetap terpasang */
const CAPN = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
if(!("speechSynthesis" in window) && CAPN){
  window.speechSynthesis = {cancel(){}, speak(){}, pause(){}, resume(){}, getVoices(){ return []; }, speaking:false, pending:false, paused:false, onvoiceschanged:null};
}
const TTS_OK = "speechSynthesis" in window;
const T = {on:false, list:[], i:0, tok:0, sec:null, adv:false, q:null};
const DL = []; function dlog(m){ DL.push(new Date().toTimeString().slice(3, 8) + " " + m); if(DL.length > 6) DL.shift(); const e = document.getElementById("tlog"); if(e){ e.textContent = DL.join("\n"); e.scrollTop = e.scrollHeight; } }
const SENT = /[^.!?…。！？\n]+[.!?…。！？]*["”’')\]]*\s*/g;
const ICON_PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>', ICON_PAUSE = '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>';

/* Pecah bab menjadi kalimat, tiap kalimat punya Range untuk disorot */
function sentencesOf(sec){
  const out = [];
  sec.querySelectorAll("h1,p,li").forEach(b => {
    if(b.closest("[hidden]")) return;
    const nodes = [], w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); let txt = "";
    while(w.nextNode()){ nodes.push({n:w.currentNode, s:txt.length}); txt += w.currentNode.data; }
    if(!nodes.length) return;
    const at = o => { let k = nodes.length - 1; while(k > 0 && nodes[k].s > o) k--; return [nodes[k].n, o - nodes[k].s]; };
    for(const m of txt.matchAll(SENT)){
      const t = speakText(m[0].trim()); if(!/[\p{L}\p{N}]/u.test(t)) continue;
      const a = at(m.index), end = m.index + m[0].trimEnd().length, z = at(end - 1), r = document.createRange();
      r.setStart(a[0], a[1]); r.setEnd(z[0], z[1] + 1); out.push({text:t, range:r});
    }
  });
  return out;
}
function ungone(sec){
  if(!sec.classList.contains("gone")) return;
  const c = chs.find(x => x.url === sec.dataset.url);
  if(c){ fill(sec, c); sec.classList.remove("gone"); sec.style.height = ""; }
}
function ttsMark(range){
  document.querySelectorAll(".tts-on").forEach(e => e.classList.remove("tts-on"));
  if(window.CSS && CSS.highlights && window.Highlight) CSS.highlights.set("tts", new Highlight(range));
  else{ const el = range.startContainer.parentElement && range.startContainer.parentElement.closest("p,h1,li"); if(el) el.classList.add("tts-on"); }
  const r = range.getBoundingClientRect();
  if(r.top < 90 || r.bottom > innerHeight - 60 - document.querySelector(".dock").offsetHeight) window.scrollBy({top:r.top - innerHeight * 0.3, behavior:RM() ? "auto" : "smooth"});
}
function ttsUI(){ $("tplay").innerHTML = T.on ? ICON_PAUSE : ICON_PLAY; $("tplay").setAttribute("aria-label", T.on ? "Jeda" : "Putar"); ttsInfo(); mediaSync(); }

function say(){
  if(!T.on) return;
  if(AS.on) asStop();
  if(T.sleepAt && Date.now() > T.sleepAt){ ttsStop(); toast("Timer tidur: TTS dihentikan."); return; }
  awake(true); keepAlive(true);
  if(T.i >= T.list.length){ ttsEnd(); return; }
  const s = T.list[T.i];
  if(S.edgeOn && S.edgeUrl && !T.edgeOff){ dlog("mesin: edge"); edgeSay(s, ++T.tok); return; }
  if(NM){ dlog("mesin: perangkat (native)"); nativeSay(s, ++T.tok); return; }
  dlog("mesin: speechSynthesis web");
  const u = new SpeechSynthesisUtterance(s.text), my = ++T.tok, v = pickVoice();
  if(v){ u.voice = v; u.lang = v.lang; } else if(!S.voiceSet) u.lang = "en-US";
  u.rate = S.rate; ttsMark(s.range); ttsInfo();
  u.onend = () => { if(my === T.tok && T.on){ T.retried = false; T.i++; say(); } };
  u.onerror = e => {
    if(my !== T.tok || e.error === "interrupted" || e.error === "canceled") return;
    if(v && !T.retried){ T.retried = true; T.noVoice = true; toast("Suara gagal, memakai suara lokal."); say(); return; }
    T.on = false; ttsUI(); toast("TTS berhenti: " + (e.error || "galat"));
  };
  speechSynthesis.speak(u);
}
function ttsHalt(){ T.msg = ""; T.on = false; T.tok++; speechSynthesis.cancel(); ttsUI(); awake(AS.on); keepAlive(false); }
function ttsPause(){ ttsHalt(); }
function ttsStop(){
  ttsHalt(); T.list = []; T.i = 0; T.sec = null; T.noVoice = false; T.retried = false; T.sleepAt = 0; T.sleepCh = false; $("tsleep").value = "0"; ttsInfo(); mediaSync();
  if(window.CSS && CSS.highlights) CSS.highlights.delete("tts");
  document.querySelectorAll(".tts-on").forEach(e => e.classList.remove("tts-on"));
}
function ttsStart(){
  if(!curEl){ toast("Buka bab dulu, lalu tekan putar."); return; }
  T.sec = curEl; T.list = sentencesOf(T.sec); T.i = 0;
  const k = T.list.findIndex(x => x.range.getBoundingClientRect().bottom > 90);  // mulai dari yang terlihat
  if(k > 0) T.i = k;
  dlog("kalimat: " + T.list.length);
  if(!T.list.length){ toast("Tidak ada teks yang bisa dibaca di bab ini."); return; }
  T.noVoice = false; T.retried = false; T.edgeOff = false; $("asbar").classList.remove("on"); $("tts").classList.add("on");
  T.on = true; ttsUI(); say();
}
function ttsPlay(){
  if(T.list.length && document.contains(T.sec)){ T.on = true; ttsUI(); say(); } else ttsStart();
}
/* Akhir bab: lanjut ke bab berikutnya bila "Lanjut otomatis" aktif */
async function ttsEnd(){
  if(T.sleepCh){ ttsStop(); toast("Timer tidur: berhenti di akhir bab."); return; }
  if(!S.ttsNext){ ttsStop(); return; }
  const secs = [...document.querySelectorAll(".ch")], last = chs[chs.length - 1];
  let nx = secs[secs.indexOf(T.sec) + 1];
  if(!nx){
    if(!last || !last.next){ ttsStop(); return; }
    T.adv = true;
    try{
      if(S.mode === "infinite"){ failed = false; await loadMore(true); nx = document.querySelectorAll(".ch")[secs.length]; }
      else{ trail.push(last.next); await openChapter(last.next); nx = document.querySelector(".ch"); }
    }finally{ T.adv = false; }
  }
  if(!nx || !T.on){ ttsStop(); return; }
  ungone(nx); T.sec = nx; T.list = sentencesOf(nx); T.i = 0;
  if(!T.list.length){ ttsStop(); return; }
  say();
}
function ttsJump(d){
  if(!T.list.length){ ttsStart(); return; }
  T.i = Math.max(0, Math.min(T.list.length - 1, T.i + d)); T.tok++; speechSynthesis.cancel(); T.on = true; ttsUI(); say();
}
function bestVoice(vs){
  const sc = v => (/^en[-_]US$/i.test(v.lang) ? 4 : /^en/i.test(v.lang) ? 2 : 0) + (/natural/i.test(v.name) ? 5 : 0);
  let b = null, bs = 0; vs.forEach(v => { const s = sc(v); if(s > bs){ b = v; bs = s; } });
  return b;
}
/* Prioritas: pilihan pengguna (tidak ditimpa) > otomatis Natural English (US) > en-US > en */
function pickVoice(){
  const vs = speechSynthesis.getVoices();
  if(T.noVoice) return vs.find(v => /^en/i.test(v.lang) && v.localService) || null;
  const cur = S.voice && vs.find(v => v.voiceURI === S.voice);
  if(cur) return cur;
  return S.voiceSet ? null : bestVoice(vs);
}
function voiceHint(){ const v = pickVoice(); $("tvhint").textContent = v ? "Dipakai: " + v.name + (v.localService ? "" : " (online)") : "Suara bawaan perangkat"; }
function loadVoices(){
  const vs = speechSynthesis.getVoices(), sel = $("tvoice");
  if(!vs.length){ sel.innerHTML = '<option value="">Memuat suara…</option>'; return false; }
  sel.innerHTML = "";
  const add = (v, t) => { const o = h("option", "", t); o.value = v; sel.appendChild(o); };
  add("__auto", "Otomatis (Natural English US bila ada)"); add("", "Suara bawaan perangkat");
  const sc = v => (/natural/i.test(v.name) ? 0 : 2) + (/^en[-_]US$/i.test(v.lang) ? 0 : /^en/i.test(v.lang) ? .5 : /^id/i.test(v.lang) ? 1 : 3);
  vs.slice().sort((a, b) => sc(a) - sc(b) || a.name.localeCompare(b.name)).forEach(v => add(v.voiceURI, v.name + " (" + v.lang + ")" + (v.localService ? "" : " · online")));
  sel.value = S.voice && vs.some(v => v.voiceURI === S.voice) ? S.voice : S.voiceSet ? "" : "__auto";
  voiceHint(); return true;
}
function ttsInfo(){
  const n = T.list.length, t = (T.sec && T.sec.dataset.title) || (curEl && curEl.dataset.title) || "Bab";
  $("ttitle").textContent = t;
  $("tpos").textContent = (n ? (T.i + 1) + " / " + n + " kalimat" + (T.on ? "" : " · jeda") : "Siap") + (T.msg ? " · " + T.msg : "");
  $("tprog").style.transform = "scaleX(" + (n ? Math.min(1, (T.i + 1) / n) : 0).toFixed(3) + ")";
}
if(!TTS_OK) $("btts").hidden = true;
else{
  $("btts").onclick = () => { $("tts").classList.add("on"); T.on ? ttsPause() : ttsPlay(); };
  $("tmore").onclick = () => { const s = $("tset"); s.hidden = !s.hidden; $("tmore").setAttribute("aria-expanded", String(!s.hidden)); };
  $("tsleep").onchange = e => { const v = e.target.value; T.sleepCh = v === "bab"; T.sleepAt = +v > 0 ? Date.now() + v * 60000 : 0; if(+v > 0) toast("TTS berhenti dalam " + v + " menit."); };
  $("tplay").onclick = () => { dlog("klik putar (on=" + T.on + ")"); try{ if(T.on) ttsPause(); else{ toast("Memulai…"); ttsPlay(); } }catch(e){ toast("Galat putar: " + (e && e.message || e)); } };
  $("tstop").onclick = ttsStop;
  $("tprev").onclick = () => ttsJump(-1); $("tnext").onclick = () => ttsJump(1);
  $("trate").value = S.rate * 10; $("trv").textContent = S.rate.toFixed(1) + "x";
  $("trate").oninput = e => { S.rate = e.target.value / 10; $("trv").textContent = S.rate.toFixed(1) + "x"; applySettings(); };
  $("tauto").checked = S.ttsNext; $("tauto").onchange = e => { S.ttsNext = e.target.checked; applySettings(); };
  $("tvoice").onchange = e => { const v = e.target.value; S.voice = v === "__auto" ? "" : v; S.voiceSet = v !== "__auto"; T.noVoice = false; applySettings(); voiceHint(); };
  speechSynthesis.onvoiceschanged = loadVoices; let vTry = 0; const vTm = setInterval(() => { if(loadVoices() || ++vTry > 12) clearInterval(vTm); }, 500);
  addEventListener("pagehide", () => speechSynthesis.cancel());
}

/* ===== Latar belakang: audio senyap + Media Session agar TTS tetap hidup saat layar mati ===== */
let kaEl = null, kaTitle = "";
function silentWav(){
  const rate = 8000, n = rate, b = new DataView(new ArrayBuffer(44 + n * 2));
  const w = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); b.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); b.setUint32(16, 16, true);
  b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true);
  b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, "data"); b.setUint32(40, n * 2, true);
  for(let i = 0; i < n; i++) b.setInt16(44 + i * 2, i % 2 ? 2 : -2, true);  // amplitudo sangat kecil, tidak terdengar
  return URL.createObjectURL(new Blob([b], {type:"audio/wav"}));
}
function keepAlive(on){
  if(!kaEl){ kaEl = new Audio(silentWav()); kaEl.loop = true; }
  if(on){ if(kaEl.paused) kaEl.play().catch(() => {}); } else kaEl.pause();
  if(!("mediaSession" in navigator)) return;
  navigator.mediaSession.playbackState = on ? "playing" : "paused";
  const title = (T.sec && T.sec.dataset.title) || "Bab";
  if(on && title !== kaTitle){ kaTitle = title; try{ navigator.mediaSession.metadata = new MediaMetadata({title, artist:((T.sec && lib[novelKey(T.sec.dataset.url)]) || {}).title || "Pembaca Novel"}); }catch(e){} }
}
if("mediaSession" in navigator){
  [["play", () => ttsPlay()], ["pause", ttsPause], ["previoustrack", () => ttsJump(-1)], ["nexttrack", () => ttsJump(1)], ["stop", ttsStop], ["seekbackward", () => ttsJump(-3)], ["seekforward", () => ttsJump(3)]]
    .forEach(([a, f]) => { try{ navigator.mediaSession.setActionHandler(a, f); }catch(e){} });
}

/* ===== Ketuk dua kali: mulai TTS dari kalimat yang diketuk ===== */
function ttsFrom(x, y){
  let node, off;
  if(document.caretPositionFromPoint){ const c = document.caretPositionFromPoint(x, y); if(c){ node = c.offsetNode; off = c.offset; } }
  else if(document.caretRangeFromPoint){ const c = document.caretRangeFromPoint(x, y); if(c){ node = c.startContainer; off = c.startOffset; } }
  if(!node) return;
  const sec = (node.nodeType === 1 ? node : node.parentNode).closest(".ch"); if(!sec) return;
  const list = sentencesOf(sec), cmp = s => { try{ return s.range.comparePoint(node, off); }catch(e){ return 9; } };
  let k = list.findIndex(s => cmp(s) === 0);
  if(k < 0) k = list.findIndex(s => cmp(s) < 0);   // ketukan di spasi antar kalimat: mulai dari kalimat berikutnya
  if(k < 0) return;
  if(AS.on) asStop();
  T.tok++; speechSynthesis.cancel(); T.sec = sec; T.list = list; T.i = k; T.on = true;
  ttsUI(); $("tts").classList.add("on"); say();
}
let lastTap = {t:0, x:0, y:0};
$("doc").addEventListener("click", e => {
  const now = Date.now(), dbl = now - lastTap.t < 350 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30;
  lastTap = {t:now, x:e.clientX, y:e.clientY};
  if(!dbl || !TTS_OK || e.target.closest("mark,a,button,input,textarea")) return;
  lastTap.t = 0; getSelection().removeAllRanges(); ttsFrom(e.clientX, e.clientY);
});

/* ===== Auto-scroll ===== */
const AS = {on:false, hold:false, acc:0, last:0};
let wl = null;
async function awake(on){   // layar tetap menyala selama TTS atau auto-scroll
  try{
    if(on && !wl && navigator.wakeLock) wl = await navigator.wakeLock.request("screen");
    else if(!on && wl){ wl.release(); wl = null; }
  }catch(e){ wl = null; }
}
function asUI(){ $("aplay").innerHTML = AS.on ? ICON_PAUSE : ICON_PLAY; }
function asLoop(t){
  if(!AS.on) return;
  const dt = Math.min(.1, (t - AS.last) / 1000); AS.last = t;
  if(!AS.hold){
    AS.acc += S.asp * 8 * dt;
    const px = Math.floor(AS.acc);
    if(px > 0){ window.scrollBy(0, px); AS.acc -= px; }
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2, last = chs[chs.length - 1];
    if(atEnd && !busy && !(S.mode === "infinite" && S.auto && last && last.next && !failed)){ asStop(); return; }
  }
  requestAnimationFrame(asLoop);
}
function asStart(){
  if(T.on) ttsPause();
  AS.on = true; AS.acc = 0; AS.last = performance.now(); asUI(); awake(true);
  $("bar").classList.add("hide"); requestAnimationFrame(asLoop);
}
function asStop(){ AS.on = false; asUI(); awake(T.on); }
$("bauto").onclick = () => { $("asbar").classList.toggle("on"); };
$("aplay").onclick = () => AS.on ? asStop() : asStart();
$("aspd").value = S.asp; $("asv").textContent = S.asp;
$("aspd").oninput = e => { S.asp = +e.target.value; $("asv").textContent = S.asp; applySettings(); };
/* Sentuhan manual menjeda sebentar agar tidak berebut dengan scroll otomatis */
let holdT;
addEventListener("pointerdown", () => { clearTimeout(holdT); AS.hold = true; }, {passive:true});
["pointerup", "pointercancel"].forEach(ev => addEventListener(ev, () => { clearTimeout(holdT); holdT = setTimeout(() => { AS.hold = false; }, 800); }, {passive:true}));

/* ===== Bantuan: kode Cloudflare Worker ===== */
const WORKER = `export default {
  async fetch(req){
    const cors = {"Access-Control-Allow-Origin":"*"};
    if(req.method === "OPTIONS") return new Response(null, {headers:cors});
    const t = new URL(req.url).searchParams.get("url");
    if(!/^https?:\\/\\//.test(t || "")) return new Response("url?", {status:400, headers:cors});
    const r = await fetch(t, {headers:{"User-Agent":"Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/124 Mobile Safari/537.36", "Accept-Language":"en"}});
    const h = new Headers(r.headers); h.set("Access-Control-Allow-Origin", "*");
    h.delete("content-security-policy");
    return new Response(r.body, {status:r.status, headers:h});
  }
}`;
$("wk").textContent = WORKER;
$("wkc").onclick = () => { try{ navigator.clipboard.writeText(WORKER); $("wkc").textContent = "Tersalin"; }catch(e){} };

