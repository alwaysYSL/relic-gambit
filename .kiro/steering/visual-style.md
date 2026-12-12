# Arah visual Relic Gambit

Aturan ini berlaku untuk semua layar, HUD, dialog, dan komponen UI baru.

## Platform

- Game untuk ponsel Android, dibungkus dengan Capacitor.
- Orientasi selalu potret. Tata letak dirancang untuk lebar 360 sampai 430 px dan dibatasi 540 px di layar lebar.
- Semua kontrol memakai sentuhan. Target sentuh minimal 48 px. Jangan bergantung pada hover atau keyboard.

## Gaya: dark fantasy

- UI tidak boleh flat dan tidak boleh terlihat seperti komponen web bawaan. Jangan memakai persegi polos bersudut bulat, warna rata, atau font sistem.
- Permukaan adalah batu gelap bertekstur dengan bingkai besi dan garis emas. Pakai kelas yang sudah ada di `src/ui/styles.css`:
  - `.plaque` untuk panel dan dialog (bingkai `src/ui/assets/frame.svg`, sudut terpotong).
  - `.btn` lewat `plaqueButton()` untuk tombol, `.rune-btn` untuk tombol ikon, `.choice` untuk pilihan.
  - `.title-gold` untuk judul, `divider()` dan `sigil()` di `src/ui/icons.ts` untuk ornamen.
- Komponen baru harus punya kedalaman: gradasi, tekstur `--tex-stone`, bayangan dalam, dan bingkai. Sudut dipotong (chamfer), bukan dibulatkan.
- Font: Cinzel untuk judul dan label, EB Garamond untuk teks. Keduanya dibundel lewat `@fontsource`.
- Palet ada di variabel CSS `:root`: arang, tulang, emas kusam untuk pemain, merah darah untuk lawan dan bahaya, hijau pucat untuk langkah legal.
- Belum ada aset gambar. Semua ikon, ornamen, tekstur, dan model bidak dibuat lewat kode (SVG, canvas, geometri Three.js).

## Efek pixel

- Adegan 3D digambar pada resolusi rendah (sekitar 200 px lebar) lalu diperbesar tanpa penghalusan. Efek pixelnya sedikit saja.
- Ikon bidak di HUD memakai siluet pixel dari `src/render/pieceIcon.ts`.
- Teks dan bingkai UI tetap tajam pada resolusi penuh.

## Bahasa

- Teks dalam game berbahasa Indonesia. Semua string ada di `src/i18n/id.ts` dan dipanggil lewat `t()`, supaya bahasa Inggris bisa ditambahkan nanti.
