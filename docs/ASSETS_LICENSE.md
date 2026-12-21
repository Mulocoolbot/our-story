# Audit Lisensi & Asal Aset — `our-story`

Dokumen ini mencatat seluruh aset media pihak ketiga yang berada di direktori `public/textures/` dan `public/audio/` lengkap dengan kreator, lisensi, URL sumber terverifikasi, ukuran file aktual, serta checksum integritas. Seluruh aset memenuhi batas `< 2 MB` per file dan berlisensi bebas pakai (**CC0 1.0** atau **Public Domain**).

---

## 1. Inventaris Tekstur PBR & HDRI (`public/textures/`)

| Path Lokal | Nama Aset & Map | Ukuran Aktual | Kreator | Lisensi | Halaman Sumber | URL Unduh Langsung | Checksum (MD5) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `public/textures/floor-stone/marble_01_diff_1k.jpg` | Marble 01 — Diffuse (1K JPG) | 305,029 B (~298 KB) | Rob Tuytel | CC0 1.0 | https://polyhaven.com/a/marble_01 | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_diff_1k.jpg | `04325ced5018eb8a2e598a4ef69cb176` |
| `public/textures/floor-stone/marble_01_nor_gl_1k.jpg` | Marble 01 — Normal GL (1K JPG) | 110,230 B (~108 KB) | Rob Tuytel | CC0 1.0 | https://polyhaven.com/a/marble_01 | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_nor_gl_1k.jpg | `fa073d722cde733c1bd6cc6e8897c8e3` |
| `public/textures/floor-stone/marble_01_rough_1k.jpg` | Marble 01 — Roughness (1K JPG) | 91,848 B (~90 KB) | Rob Tuytel | CC0 1.0 | https://polyhaven.com/a/marble_01 | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_rough_1k.jpg | `59cef1be1b7376c9d0dcc7a64adf7882` |
| `public/textures/wall-plaster/painted_plaster_wall_diff_1k.jpg` | Painted Plaster Wall — Diffuse (1K JPG) | 686,726 B (~671 KB) | Amal Kumar | CC0 1.0 | https://polyhaven.com/a/painted_plaster_wall | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/painted_plaster_wall/painted_plaster_wall_diff_1k.jpg | `15ba8c1f63a5ab412b1eabe31728540a` |
| `public/textures/wall-plaster/painted_plaster_wall_nor_gl_1k.jpg` | Painted Plaster Wall — Normal GL (1K JPG) | 900,461 B (~879 KB) | Amal Kumar | CC0 1.0 | https://polyhaven.com/a/painted_plaster_wall | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/painted_plaster_wall/painted_plaster_wall_nor_gl_1k.jpg | `43fff290583dbdfc9bfa088a2750e840` |
| `public/textures/wall-plaster/painted_plaster_wall_rough_1k.jpg` | Painted Plaster Wall — Roughness (1K JPG) | 354,762 B (~346 KB) | Amal Kumar | CC0 1.0 | https://polyhaven.com/a/painted_plaster_wall | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/painted_plaster_wall/painted_plaster_wall_rough_1k.jpg | `e076a6360329a2bc18c7397dc50c074a` |
| `public/textures/hdri/studio_small_08_1k.hdr` | Studio Small 08 — Lighting HDRI (1K HDR) | 1,508,872 B (~1.44 MB) | Sergej Majboroda | CC0 1.0 | https://polyhaven.com/a/studio_small_08 | https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/studio_small_08_1k.hdr | `de3ba64222895aca876b1d1c2e0cf81a` |

### 1.1 Tekstur PBR WebP Teroptimasi (`public/textures/pbr/` — total `778,658 B` / `~760.4 KB` / `0.74 MB`)

Diunduh dan dioptimasi secara otomatis oleh `scripts/fetch-pbr-textures.mjs` (resolusi `1024×1024` untuk arsitektur batu/plaster dan `512×512` untuk *micro-grain* kuningan & kulit, format WebP tanpa metadata EXIF).

| Path Lokal | Nama Aset & Map | Ukuran Aktual | Kreator | Lisensi | Halaman Sumber | URL Unduh Langsung | Checksum (MD5) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `public/textures/pbr/stone_albedo.webp` | Marble 01 — Albedo (`1024×1024` WebP, q=82) | 53,228 B (~52.0 KB) | Rob Tuytel | CC0 1.0 | https://polyhaven.com/a/marble_01 | https://dl.polyhaven.org/file/ph-assets/Textures/png/1k/marble_01/marble_01_diff_1k.png | `edd59095cf69ce0bc7f506433d2081b7` |
| `public/textures/pbr/stone_normal.webp` | Marble 01 — Normal GL (`1024×1024` WebP, q=82) | 6,668 B (~6.5 KB) | Rob Tuytel | CC0 1.0 | https://polyhaven.com/a/marble_01 | https://dl.polyhaven.org/file/ph-assets/Textures/png/1k/marble_01/marble_01_nor_gl_1k.png | `6203ec2568e434cb1cae594bd684de9f` |
| `public/textures/pbr/stone_roughness.webp` | Marble 01 — Roughness (`1024×1024` WebP, q=82) | 14,320 B (~14.0 KB) | Rob Tuytel | CC0 1.0 | https://polyhaven.com/a/marble_01 | https://dl.polyhaven.org/file/ph-assets/Textures/png/1k/marble_01/marble_01_rough_1k.png | `058f3fc276914dd5d24cf30aa1e5e79c` |
| `public/textures/pbr/plaster_albedo.webp` | Plaster Grey 04 — Albedo (`1024×1024` WebP, q=82) | 139,760 B (~136.5 KB) | Rob Tuytel | CC0 1.0 | https://polyhaven.com/a/plaster_grey_04 | https://dl.polyhaven.org/file/ph-assets/Textures/png/1k/plaster_grey_04/plaster_grey_04_diff_1k.png | `9f860184d6b36988d5fa5b47719ea4d6` |
| `public/textures/pbr/plaster_normal.webp` | Plaster Grey 04 — Normal GL (`1024×1024` WebP, q=76) | 222,810 B (~217.6 KB) | Rob Tuytel | CC0 1.0 | https://polyhaven.com/a/plaster_grey_04 | https://dl.polyhaven.org/file/ph-assets/Textures/png/1k/plaster_grey_04/plaster_grey_04_nor_gl_1k.png | `bcd44c3dd975703bfc1d4df62ecfde24` |
| `public/textures/pbr/plaster_roughness.webp` | Plaster Grey 04 — Roughness (`1024×1024` WebP, q=82) | 126,580 B (~123.6 KB) | Rob Tuytel | CC0 1.0 | https://polyhaven.com/a/plaster_grey_04 | https://dl.polyhaven.org/file/ph-assets/Textures/png/1k/plaster_grey_04/plaster_grey_04_rough_1k.png | `2aca571241644b17c6aabd615556f8f7` |
| `public/textures/pbr/brass_normal.webp` | Metal 046B — Normal GL (`512×512` WebP, q=95) | 38,038 B (~37.1 KB) | Lennart Demes (ambientCG) | CC0 1.0 | https://ambientcg.com/a/Metal046B | https://ambientcg.com/get?file=Metal046B_1K-JPG.zip | `e8a084cdef13090a0190e1a88a54c80e` |
| `public/textures/pbr/brass_roughness.webp` | Metal 046B — Roughness (`512×512` WebP, q=82) | 20,516 B (~20.0 KB) | Lennart Demes (ambientCG) | CC0 1.0 | https://ambientcg.com/a/Metal046B | https://ambientcg.com/get?file=Metal046B_1K-JPG.zip | `31ba5b94ce30d5af4b6c6a1e4b012de4` |
| `public/textures/pbr/leather_normal.webp` | Brown Leather — Normal GL (`512×512` WebP, q=82) | 46,126 B (~45.0 KB) | Rob Tuytel | CC0 1.0 | https://polyhaven.com/a/brown_leather | https://dl.polyhaven.org/file/ph-assets/Textures/png/1k/brown_leather/brown_leather_nor_gl_1k.png | `590bb1075cbb0b955d0f6f709a7701f5` |
| `public/textures/pbr/leather_roughness.webp` | Brown Leather — Roughness (`512×512` WebP, q=82) | 110,612 B (~108.0 KB) | Rob Tuytel | CC0 1.0 | https://polyhaven.com/a/brown_leather | https://dl.polyhaven.org/file/ph-assets/Textures/png/1k/brown_leather/brown_leather_rough_1k.png | `5e28d3b7983a4a35d2176f014f6bad03` |

---

## 2. Inventaris Audio Sementara (`public/audio/`)

| Path Lokal | Nama Aset | Ukuran Aktual | Kreator / Performer | Lisensi | Halaman Sumber | URL Unduh Langsung | Checksum (SHA-1) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `public/audio/gallery-ambient-piano.ogg` | Chopin Prelude Op. 28 No. 23 (Ogg Vorbis, 62.4s) | 1,518,408 B (~1.45 MB) | Komposer: Frederic Chopin; Performer: Giorgi Latsabidze | Public Domain (`PD-self`) | https://commons.wikimedia.org/wiki/File:Chopin_Prelude_Op_28_N_23_Giorgi_Latsabidze_performs.ogg | https://upload.wikimedia.org/wikipedia/commons/1/1d/Chopin_Prelude_Op_28_N_23_Giorgi_Latsabidze_performs.ogg | `4106724a51d68b75673dbf3979be03792ab40d10` |
| `public/audio/artifact-click.wav` | Karabiner Click 02 (WAV PCM 16-bit 44.1kHz) | 204,232 B (~199 KB) | Rudmer_Rotteveel (Freesound #457456) | CC0 1.0 | https://commons.wikimedia.org/wiki/File:457456_rudmer-rotteveel_karabiner-click-02.wav | https://upload.wikimedia.org/wikipedia/commons/4/44/457456_rudmer-rotteveel_karabiner-click-02.wav | `f091e53699f4c28af4dc4d377c251329f8253203` |

---

## 3. Inventaris Tipografi 3D (`public/fonts/`)

| Path Lokal | Nama Aset | Ukuran Aktual | Kreator / Paket | Lisensi | Halaman Sumber | URL Unduh Langsung | Checksum (SHA-1) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `public/fonts/jetbrains-mono-latin-400.woff` | JetBrains Mono Regular 400 (WOFF) | 27,848 B (~27 KB) | JetBrains / `@fontsource/jetbrains-mono@5.2.5` | SIL OFL 1.1 | https://github.com/JetBrains/JetBrainsMono | https://cdn.jsdelivr.net/npm/@fontsource/jetbrains-mono@5.2.5/files/jetbrains-mono-latin-400-normal.woff | `7098996ef3204b4fbc20241f2784790f8dcee3b5` |
| `public/fonts/instrument-serif-latin-400.woff` | Instrument Serif Regular 400 (WOFF) | 18,344 B (~18 KB) | Instrument / `@fontsource/instrument-serif@5.2.5` | SIL OFL 1.1 | https://github.com/Instrument/instrument-serif | https://cdn.jsdelivr.net/npm/@fontsource/instrument-serif@5.2.5/files/instrument-serif-latin-400-normal.woff | `2eaa7e0d750c3195daa06231f0ee545d6b9fcf63` |

---

## 4. Ketentuan Atribusi & Kebijakan Penambahan Aset

1. **Atribusi**: Seluruh aset di atas berlisensi **CC0 1.0 Universal** atau **Public Domain (`PD-self`)**, sehingga tidak mewajibkan atribusi di UI publik galeri, namun pencatatan sumber tetap dipelihara di dokumen ini demi ketertelusuran.
2. **Batas Ukuran File**: Setiap file aset baru yang ditambahkan ke `public/` wajib berukuran **< 2 MB** setelah kompresi (WebP/JPEG untuk tekstur & foto; Draco `.glb` untuk model; Ogg/MP3 terkompresi untuk audio).
3. **Privasi Foto Kenangan (Skill 5)**: Setiap foto personal yang ditambahkan di sprint implementasi wajib dibersihkan metadata EXIF-nya (terutama koordinat GPS dan info perangkat) sebelum masuk ke repositori publik, serta dicatat status kepemilikannya di bagian baru pada dokumen ini.
