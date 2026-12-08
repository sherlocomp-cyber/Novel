/* ===== Pasang dari browser (PWA) ===== */
window.__ip = null;
const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); window.__ip = e; if($("home").classList.contains("on")) renderHome(); });
addEventListener("appinstalled", () => { window.__ip = null; toast("Aplikasi terpasang."); if($("home").classList.contains("on")) renderHome(); });
function installCard(){
  if(isStandalone()) return null;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if(!window.__ip && !ios) return null;
  const c = h("section", "card wide"), row = h("div", "hrow"), tx = h("div");
  tx.append(h("h3", "", "Pasang di layar utama"), h("small", "", window.__ip ? "Buka seperti aplikasi biasa, tanpa bilah browser, dan tetap bisa dibuka saat offline." : "Di Safari: ketuk Bagikan, lalu Tambah ke Layar Utama."));
  row.appendChild(tx);
  if(window.__ip){ const b = h("button", "btn btn-p", "Pasang"); b.onclick = async () => { const p = window.__ip; window.__ip = null; p.prompt(); await p.userChoice.catch(() => {}); renderHome(); }; row.appendChild(b); }
  c.appendChild(row); return c;
}
