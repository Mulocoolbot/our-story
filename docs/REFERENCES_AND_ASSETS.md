# Referensi Teknis & Katalog Aset — `our-story`

Dokumen ini merangkum hasil riset studi kasus WebGL kelas Awwwards/FWA, sumber tekstur PBR & HDRI berlisensi CC0, sumber model 3D minimalis beserta pipeline kompresinya, serta referensi audio untuk pengembangan virtual museum `our-story`. Seluruh tautan telah diverifikasi aktif saat penyusunan Fase 0.1.

---

## 1. Studi Kasus UI/UX & 3D WebGL (6 Referensi Terverifikasi)

| No | Referensi / Studio | URL Terverifikasi | Catatan Teknis yang Diadopsi ke `our-story` |
| :--- | :--- | :--- | :--- |
| 1 | **Lusion** | https://lusion.co/ | Fisika *inertia-damped scroll* yang halus, penggunaan post-processing yang sangat hemat, *progressive asset streaming*, serta disiplin anggaran frame-time agar stabil di 60 FPS. |
| 2 | **Active Theory** | https://activetheory.net/ | Arsitektur berbasis *game engine* dengan pemisahan state pameran dan rig kamera, serta manajemen siklus hidup audio spasial yang mengikuti transisi antar-ruangan. |
| 3 | **Monopo (London & Tokyo)** | https://monopo.london/ / https://monopo.co.jp/ | Tata letak editorial broadsheet dengan kontras tipografi serif-sans yang tenang di atas kanvas WebGL, menjadi acuan desain plakat kuratorial dan HUD navigasi bab. |
| 4 | **Codrops — Scroll-Reactive 3D Gallery & Infinite Circular Gallery** | https://tympanus.net/codrops/2026/03/09/building-a-scroll-reactive-3d-gallery-with-three-js-velocity-and-mood-based-backgrounds/ & https://tympanus.net/codrops/2021/02/23/creating-an-infinite-circular-gallery-using-webgl-with-ogl-and-glsl-shaders/ | Lintasan kamera berbasis `CatmullRomCurve3` yang disinkronkan dengan scroll ternormalisasi (`0..1`), sinyal kecepatan scroll (*clamped velocity*) untuk micro-parallax lembut, dan interpolasi atmosfer pencahayaan antar-ruang. |
| 5 | **Theatre.js** | https://www.theatrejs.com/ | Pola koreografi spline kamera & keyframe Bezier yang dipisahkan secara deklaratif dari logika rendering, relevan sebagai pola desain waypoint pada `src/data/rooms.config.ts`. |
| 6 | **Poimandres Drei (`@react-three/drei`)** | https://github.com/pmndrs/drei | Komponen performa siap pakai untuk React Three Fiber: `<AdaptiveDpr pixelated />`, `<PerformanceMonitor />`, serta `<Environment files="..." />` berbasis HDRI 1K untuk Image-Based Lighting (IBL). |

---

## 2. Tekstur PBR & HDRI (CC0 — Poly Haven & AmbientCG)

Seluruh tekstur dipilih beresolusi **1K (`1024x1024`)** agar ukuran unduhan per file jauh di bawah 2 MB namun tetap tajam untuk arsitektur galeri.

### A. Lantai Batu / Travertine (1K)
- **Aset Utama (Sudah Diunduh ke `public/textures/floor-stone/`)**:
  - **Poly Haven — Marble 01** (Kreator: Rob Tuytel, Lisensi: CC0 1.0)
  - Halaman aset: https://polyhaven.com/a/marble_01
  - Albedo/Diffuse 1K: https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_diff_1k.jpg
  - Normal (OpenGL) 1K: https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_nor_gl_1k.jpg
  - Roughness 1K: https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_rough_1k.jpg
  - *Catatan*: Warna krem batu hangat menyatu langsung dengan palet Warm Gallery Stone (`#F4F2EE`).
- **Alternatif Travertine (Terverifikasi)**:
  - **AmbientCG — Travertine001** (Lisensi: CC0 1.0)
  - Halaman aset: https://ambientcg.com/view?id=Travertine001
  - Paket 1K-JPG: https://ambientcg.com/get?file=Travertine001_1K-JPG.zip

### B. Dinding Plaster Halus (1K)
- **Aset Utama (Sudah Diunduh ke `public/textures/wall-plaster/`)**:
  - **Poly Haven — Painted Plaster Wall** (Kreator: Amal Kumar, Lisensi: CC0 1.0)
  - Halaman aset: https://polyhaven.com/a/painted_plaster_wall
  - Albedo/Diffuse 1K: https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/painted_plaster_wall/painted_plaster_wall_diff_1k.jpg
  - Normal (OpenGL) 1K: https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/painted_plaster_wall/painted_plaster_wall_nor_gl_1k.jpg
  - Roughness 1K: https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/painted_plaster_wall/painted_plaster_wall_rough_1k.jpg
- **Alternatif Plaster (Terverifikasi)**:
  - **AmbientCG — Plaster001** (Lisensi: CC0 1.0)
  - Halaman aset: https://ambientcg.com/view?id=Plaster001
  - Paket 1K-JPG: https://ambientcg.com/get?file=Plaster001_1K-JPG.zip

### C. HDRI Pencahayaan Galeri Lembut (1K)
- **Aset Utama (Sudah Diunduh ke `public/textures/hdri/`)**:
  - **Poly Haven — Studio Small 08** (Kreator: Sergej Majboroda, Lisensi: CC0 1.0)
  - Halaman aset: https://polyhaven.com/a/studio_small_08
  - File 1K HDR: https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/studio_small_08_1k.hdr
  - *Catatan*: Pencahayaan studio difus tanpa kontras ekstrem, ideal sebagai IBL netral untuk memantulkan aksen Muted Brass (`#A68A64`) dan menjaga keterbacaan foto kenangan.

---

## 3. Sumber Aset 3D (CC0 / MIT) & Pipeline Kompresi `gltf-transform`

### A. Sumber Aset Pedestal & Bingkai Minimalis
1. **Poly Haven 3D Models (CC0 1.0)** — https://polyhaven.com/models
   - `Hanging Picture Frame 01` (James Ray Cock): https://polyhaven.com/a/hanging_picture_frame_01 (versi 1K glTF tersedia langsung untuk diekspor/dikompresi ke `.glb`).
   - `Standing Picture Frame 01` (James Ray Cock): https://polyhaven.com/a/standing_picture_frame_01.
2. **Sketchfab CC0 Downloadable Collection** — https://sketchfab.com/3d-models?features=downloadable&licenses=7c23a1ba438d4306920229c12afcc5f9
   - Menyediakan berbagai model *museum plinth / pedestal* dan pindaian artefak klasik berlisensi CC0 (termasuk koleksi museum publik) dengan opsi unduh `.glb`.
3. **Pmndrs Market Assets & Khronos Sample Assets (MIT / CC0)**:
   - *Catatan verifikasi*: Domain web `https://market.pmnd.rs/` saat ini tidak aktif (HTTP 404), namun repositori arsip asetnya tetap dapat diakses di GitHub: https://github.com/pmndrs/market-assets (HTTP 200).
   - Referensi struktur glTF standar & PBR validation: https://github.com/KhronosGroup/glTF-Sample-Assets.
   - *Rekomendasi arsitektur*: Untuk plint/pedestal balok minimalis dan bingkai tipis seragam, prioritaskan **geometri prosedural Three.js + `InstancedMesh`** pada Sprint awal untuk menghemat payload jaringan dan menekan *draw calls*.

### B. Panduan Pipeline Kompresi `gltf-transform`
Dokumentasi resmi: https://gltf-transform.dev/

Setiap aset `.glb`/`.gltf` eksternal yang masuk ke `public/models/` wajib diproses dengan `gltf-transform` sebelum di-commit:

```bash
# 1. Inspeksi jumlah draw call, vertex, dan ukuran tekstur sebelum optimasi
npx @gltf-transform/cli inspect input.glb

# 2. Pipeline optimasi penuh: dedup + weld + prune + Draco geometry + WebP textures (max 1024px)
npx @gltf-transform/cli optimize input.glb output.glb \
  --compress draco \
  --texture-compress webp \
  --texture-size 1024
```

**Target Anggaran Aset 3D**:
- Ukuran file `.glb` final: `< 500 KB` per properti/bingkai.
- Resolusi tekstur tertanam: maks. `1024x1024` (WebP).
- Pada React Three Fiber (`useGLTF`), aktifkan decoder Draco lokal atau CDN resmi yang konsisten serta pastikan cleanup dipanggil saat unmount sesuai Skill 2.

---

## 4. Temporary Backsound & Foley Audio (Public Domain / CC0)

### A. Aset Audio Terverifikasi yang Sudah Diunduh (`public/audio/`)
1. **Ambient Piano Instrumental**:
   - **Chopin — Prelude Op. 28 No. 23 (F major)**, dibawakan oleh Giorgi Latsabidze
   - Halaman sumber: https://commons.wikimedia.org/wiki/File:Chopin_Prelude_Op_28_N_23_Giorgi_Latsabidze_performs.ogg
   - URL langsung: https://upload.wikimedia.org/wikipedia/commons/1/1d/Chopin_Prelude_Op_28_N_23_Giorgi_Latsabidze_performs.ogg
   - Lisensi: `PD-self` (Public Domain) | Durasi: ~62.4 detik | Ukuran: ~1.45 MB (Ogg Vorbis).
   - *Catatan lintas-browser*: Safari tidak selalu mendekode `.ogg` secara native; pada implementasi Howler.js (Skill 4), siapkan pasangan `.mp3`/`.m4a` bila nanti dikonversi atau biarkan fallback Web Audio API aktif otomatis pada browser tanpa dukungan Ogg Vorbis.
2. **Foley Klik Halus Interaksi Artefak**:
   - **Karabiner Click 02** oleh Rudmer_Rotteveel (asal Freesound #457456, diarsipkan di Wikimedia Commons)
   - Halaman sumber: https://commons.wikimedia.org/wiki/File:457456_rudmer-rotteveel_karabiner-click-02.wav
   - URL langsung: https://upload.wikimedia.org/wikipedia/commons/4/44/457456_rudmer-rotteveel_karabiner-click-02.wav
   - Lisensi: CC0 1.0 (Public Domain) | Format: WAV PCM 16-bit 44.1kHz | Ukuran: ~199 KB.

### B. Direktori Audio Cadangan untuk Kurasi Final
- **Freesound (Filter CC0)**: https://freesound.org/
- **Mixkit Free Click SFX**: https://mixkit.co/free-sound-effects/click/
- **Pixabay Ambient Piano** *(catatan: proteksi Cloudflare/403 untuk akses skrip otomatis, gunakan browser manual bila ingin mengunduh lagu kustom)*: https://pixabay.com/music/search/ambient%20piano/
