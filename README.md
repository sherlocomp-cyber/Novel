# Pembaca Novel

PWA pembaca novel/ebook: tempel URL bab (infinite scroll, auto next), buka EPUB/TXT/MD/HTML/FB2/DOCX/PDF, TTS, highlight & catatan, library, statistik baca. Data tersimpan di perangkat (IndexedDB/localStorage).

## Struktur
- `index.html` kerangka halaman
- `css/app.css` seluruh gaya (tema, komponen, keterbacaan)
- `js/*.js` dimuat berurutan: pwa, core (fetch/ekstraksi), library, catatan, tts, ui (event/stat/beranda), extras (ebook/edge/native), init
- `sw.js`, `manifest.webmanifest`, `icons/` untuk PWA/offline

Tanpa build: file disajikan apa adanya oleh GitHub Pages. Saat menambah file, daftarkan di `CORE` pada `sw.js` dan naikkan versi cache `V`.

## Jalankan lokal
`python3 -m http.server 8000` lalu buka http://localhost:8000
