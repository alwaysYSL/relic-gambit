# Relic Gambit

Catur roguelite bergaya dark fantasy untuk ponsel Android (potret). Judul masih judul kerja.

Status: tahap 1 dan 2 dari enam tahap di GDD. Yang sudah ada adalah catur standar melawan AI tingkat Mudah. Sistem relic, skor, dan suara belum ada.

## Menjalankan

Butuh Node.js 24 atau lebih baru.

```bash
npm install
npm run dev        # buka di browser, pakai mode perangkat seluler
npm test           # uji perft dan aturan akhir permainan
npm run build      # periksa tipe lalu build ke dist/
```

## APK Android

Setiap push menjalankan workflow **Android APK** di GitHub Actions. Buka tab Actions, pilih run terbaru, lalu unduh `relic-gambit-debug-apk` dari bagian Artifacts. Isinya `app-debug.apk` yang bisa dipasang langsung di ponsel.

Untuk build di komputer sendiri (butuh Android Studio dan JDK 21):

```bash
npm run android:sync
cd android && ./gradlew assembleDebug
```

## Struktur

| Folder | Isi |
| --- | --- |
| `src/engine/` | Papan, pembangkit langkah, skak, akhir permainan. Murni logika. |
| `src/ai/` | Evaluasi, pencarian negamax, dan Web Worker. |
| `src/game/` | Alur giliran satu pertandingan. |
| `src/render/` | Adegan Three.js: papan, bidak, kamera, input sentuh. |
| `src/ui/` | Layar, HUD, dialog, dan gaya visual. |
| `src/i18n/` | Teks dalam game. |
| `tests/` | Uji perft dan aturan. |
| `android/` | Proyek Android dari Capacitor. |
| `docs/mockup/` | Mockup tata letak yang disetujui. |
