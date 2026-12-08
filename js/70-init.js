/* ===== Init: lanjutkan bab terakhir (dari cache bila offline) ===== */
const FMT = {fs:v => v + " px", lh:v => (v / 10).toFixed(1), ps:v => (v / 10).toFixed(1) + " em", w:v => v + " px", mg:v => v + " px", pre:v => v + " bab", delay:v => v + " dtk", goal:v => v + " mnt"};
function rangeVals(){
  Object.keys(FMT).forEach(k => {
    const el = $(k); let o = el.parentNode.querySelector("output.val");
    if(!o){ const w = h("div", "rng"); el.parentNode.insertBefore(w, el); o = h("output", "val"); w.append(el, o); el.addEventListener("input", () => { o.textContent = FMT[k](el.value); el.setAttribute("aria-valuetext", o.textContent); }); }
    o.textContent = FMT[k](el.value); el.setAttribute("aria-valuetext", o.textContent);
  });
}
function syncControls(){ buildPanel(); $("mode").value = S.mode; $("auto").checked = S.auto; $("pre").value = S.pre; $("delay").value = S.delay; $("goal").value = S.goal; rangeVals(); }
const RST_TXT = $("rst").textContent; let rstT;
$("rst").onclick = () => {   // dua ketukan menggantikan confirm()
  const b = $("rst");
  if(!b.dataset.arm){ b.dataset.arm = 1; b.textContent = "Ketuk lagi untuk mengembalikan"; rstT = setTimeout(() => { delete b.dataset.arm; b.textContent = RST_TXT; }, 3500); return; }
  clearTimeout(rstT); delete b.dataset.arm; b.textContent = RST_TXT;
  ["theme","fs","ff","lh","ps","w","mg","ta","mode","auto","pre","delay"].forEach(k => { S[k] = DEFAULTS[k]; });
  applySettings(); syncControls(); if(chs.length) renderTail(); toast("Tampilan dan bacaan dikembalikan ke bawaan.");
};
document.querySelectorAll(".sheet .panel").forEach(p => { p.setAttribute("role", "dialog"); p.setAttribute("aria-modal", "true"); const t = p.querySelector("h3"); if(t && !p.getAttribute("aria-label")) p.setAttribute("aria-label", t.firstChild.textContent.trim()); });
$("lq").setAttribute("aria-label", "Cari judul, situs, atau tag"); $("lsort").setAttribute("aria-label", "Urutkan library");
addEventListener("keydown", e => { if(e.key === "Escape"){ document.querySelectorAll(".sheet.on").forEach(x => x.classList.remove("on")); hideFm(); } });
applySettings(); buildPanel(); store.set("schema", 2); rangeVals();
const lastUrl = store.get("last", ""), pos = store.get("pos", null);
if(/^(https?:|book:)/.test(lastUrl)){ if(!isBook(lastUrl)) $("url").value = lastUrl; start(lastUrl, pos && pos.url === lastUrl ? pos.off : 0); }
else showHome();
