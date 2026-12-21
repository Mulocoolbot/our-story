# Laporan QA & Pengujian Black-Box Sprint 7 — `our-story`

Dokumen ini merangkum hasil implementasi **Headless Blender 4.5.18 LTS Asset Pipeline**, *local Draco glTF decoder*, integrasi aset `.glb` dengan *procedural fallback* serta *AABB bench colliders*, hasil pengujian Black-Box otomatis (**32/32 Green**), catatan temuan/perbaikan, serta metrik ukuran aset dan bundle produksi untuk **Sprint 7**.

---

## 1. Ringkasan Eksekutif

- **Tanggal Verifikasi**: 2026-12-21
- **Status Akhir**: **PASS (32/32 Green — 31 passed, 1 flaky `TC-22` passed on retry #1, 0 failed)** — durasi total eksekusi `29.1m` (`CI=true npx playwright test`, `workers=1`, exit code `0`)
- **Lingkungan Uji**:
  - Blender `4.5.18 LTS` (macOS Intel, headless `--background --factory-startup --python-exit-code 1`)
  - `@gltf-transform/cli` `v4.5.1` (`optimize --compress draco --texture-compress webp --texture-size 1024`)
  - Node.js `v26.2.0` / Next.js `16.5.0` (Turbopack, `npm run start` pada `http://127.0.0.1:3000`)
  - Playwright `@playwright/test` (`chromium`, headless SwiftShader WebGL via `--use-gl=angle --use-angle=swiftshader --enable-webgl --ignore-gpu-blocklist`)
- **Validasi Kualitas Kode (Setelah Edit Terakhir)**:
  - `npx tsc --noEmit`: **PASS** (`0` error)
  - `npm run lint` (`eslint`): **PASS** (`0` error, `0` warning)
  - `npm run build` (Next.js 16.5.0 Turbopack): **PASS** (exit code `0`, `15/15` rute)
  - `node scripts/blender/run-pipeline.mjs --check`: **PASS** (mendeteksi Blender `4.5.18 LTS`, `gltf-transform v4.5.1`, dan 3 file decoder Draco lokal di `public/draco/`)
  - Runtime hygiene di seluruh 32 test: `0` `console.error`, `0` shader compilation error (`THREE.WebGLProgram`), `0` `pageerror`, `0` `webglcontextlost`, `0` fallback `[GlbErrorBoundary]`, `0` request eksternal ke `gstatic.com/draco`, dan `0` HTTP response `>= 400` tak terduga.

---

## 2. Metrik Pipeline Blender 4.5.18 LTS, Kompresi & Baking AO

- **Total Waktu Pipeline (`npm run build:models`)**: `~26 detik` (mencakup pemodelan prosedural `bmesh`, *Cycles CPU Ambient Occlusion baking* `1024×1024` dengan `32` samples + `OPENIMAGEDENOISE`, ekspor glTF 2.0 `Y-up`, serta kompresi Draco + WebP untuk kedua model sekaligus).
- **Anggaran Ukuran `.glb`**: `2.50 MB` (`2,621,440` bytes) gabungan; peringatan per file di `2.00 MB`.

| Aset | Raw GLB | Final GLB (Draco + WebP 1K) | Rasio Reduksi | Tekstur AO | Bounding Box (Three.js `Y-up`) | Ekstensi glTF |
| :--- | ---: | ---: | ---: | :--- | :--- | :--- |
| `public/models/museum-exterior.glb` | `778.5 KB` (`0.76 MB`) | **`55.7 KB`** (`57,016` bytes) | `-92.8%` | `1× 1024×1024` WebP (`19.55 KB`, shared 4 material) | `[-14, -0.6, 5.59]` → `[14, 7.54, 22.00]` | `EXT_texture_webp`, `KHR_draco_mesh_compression`, `KHR_materials_emissive_strength` |
| `public/models/lobby-hub.glb` | `725.9 KB` (`0.71 MB`) | **`53.3 KB`** (`54,616` bytes) | `-92.7%` | `1× 1024×1024` WebP (`17.59 KB`, shared 4 material) | `[-8.36, -0.2, -8.18]` → `[8.36, 7.02, 8.00]` | `EXT_texture_webp`, `KHR_draco_mesh_compression`, `KHR_materials_emissive_strength` |
| **TOTAL GABUNGAN** | `1,504.4 KB` (`1.47 MB`) | **`109.0 KB`** (`111,632` bytes / `0.11 MB`) | **`-92.8%`** | `2` peta AO WebP | — | — |

### Aset Local Draco Decoder (`public/draco/`)
- `draco_decoder.js`: `512,465` bytes
- `draco_decoder.wasm`: `192,420` bytes
- `draco_wasm_wrapper.js`: `58,456` bytes

### Collider Bangku Galeri Hub (`src/lib/roomLayout.ts` & `src/lib/spatialCollision.ts`)
- `obstacle-hub-bench-left`: `minX=-5.78`, `maxX=-5.02`, `minY=0`, `maxY=0.46`, `minZ=-2.10`, `maxZ=0.50`, `blockStandingBody: true`
- `obstacle-hub-bench-right`: `minX=5.02`, `maxX=5.78`, `minY=0`, `maxY=0.46`, `minZ=-2.10`, `maxZ=0.50`, `blockStandingBody: true`
- Verifikasi matematis `resolveCameraCollision`: kamera di pusat bangku kiri `(-5.40, 1.72, -0.80)` didorong keluar ke `(-6.500, 1.720, -0.800)`; kanan `(5.40, 1.72, -0.80)` ke `(4.300, 1.720, -0.800)`; poros tengah `(0, 1.72, -0.80)` dan lorong sisi `(-6.90, 1.72, -0.80)` tetap bebas (`clamped=false`).

---

## 3. Hasil Pengujian Black-Box (`tests/blackbox.spec.ts`)

| ID | Test Case | Status | Durasi | Ringkasan Verifikasi |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Direct 3D Boot & Zero Errors | PASS | `12.1s` | Rute `/` langsung merender `<canvas>` 3D tanpa penghalang, bebas `"WebGL Context Interrupted"`, `0` runtime/shader/HTTP error. |
| **TC-02** | Ultra-Minimal Public HUD | PASS | `7.7s` | HUD publik minimalis tanpa tautan `/wishlist`, `<nav>`, atau tombol `"RETURN TO HUB"` saat di `exterior`. |
| **TC-03** | First-Gesture Audio Unlock & Toggle | PASS | `21.7s` | Gestur pertama membuka kunci audio dan toggle beralih bersih antara `SOUND ON` dan `SOUND OFF`. |
| **TC-04** | Exterior Scroll In to Hub & Scroll Out | PASS | `1.1m` | Scroll dari Exterior `.glb` masuk ke Hub `.glb` (`hub`) lalu kembali mulus ke `exterior` (`progress <= 0.15`). |
| **TC-05** | Fixed-Rail Drag Safety & Collision Integrity | PASS | `47.4s` | Drag di atas Peta 3D menjaga `data-nav-mode="hub"`, `data-camera-clipped="false"`, tanpa klik tak sengaja. |
| **TC-06** | Interactive Hub 3D Map -> Walking Glide to Wing 01 | PASS | `44.8s` | Klik baris `WING 01` di `MuseumDirectoryMap` (tepat di atas plinth `.glb`) memicu glide mulus ke `wing-a-sample`. |
| **TC-07** | Strict Sequential Scroll in Wing 01 | PASS | `1.2m` | Scroll bertahap `0% -> 100%` di `wing-a-sample` menelusuri eksibit secara berurutan dengan progressbar `>= 95%`. |
| **TC-08** | Multi-Media Inspect Drawer & Escape | PASS | `1.3m` | Klik bingkai gambar & video membuka `InspectDrawer` akurat; `Escape` menutup drawer dan memulihkan scroll. |
| **TC-09** | Return to Hub & Enter Wing 02 — Dynamic Room Length | PASS | `1.7m` | Kembali ke `hub` dan masuk ke `wing-b-sample` menelusuri seluruh slot secara dinamis (`>= 95%`). |
| **TC-10** | Legacy `/wishlist` Route Redirect to `/` | PASS | `22.4s` | `/wishlist` dan `/wishlist?preview=sample` diarahkan langsung ke `/`. |
| **TC-11** | Responsive Layout Audit — Desktop & Mobile | PASS | `1.1m` | Zero horizontal overflow di viewport Desktop (`1440×900`) dan Mobile (`390×844`). |
| **TC-12** | WebGL Cleanup & No Context Loss | PASS | `1.9m` | Perpindahan `Wing 01 -> Hub -> Wing 02 -> /curator -> /` bersih tanpa `webglcontextlost` maupun error. |
| **TC-13** | Public Isolation — Zero Curator UI | PASS | `8.1s` | Rute publik bebas UI maupun tautan `/curator` dan `/wishlist`. |
| **TC-14** | Server-Side Write Protection — 401 Unauthorized | PASS | `307ms` | Seluruh endpoint mutasi (`rooms`, `exhibits`, `upload`) menolak akses tanpa sesi dengan HTTP `401`. |
| **TC-15** | Hidden `/curator` Login Route & Auth Validation | PASS | `1.1s` | `/curator` menampilkan `"CURATOR ACCESS"` dan menolak kredensial invalid (`401`). |
| **TC-16** | Public Museum API & Fallback Readiness | PASS | `241ms` | `GET /api/museum` dan `GET /api/auth/me` mengembalikan `200` dengan payload valid. |
| **TC-17** | Zero Wall Clipping — Collision Integrity Audit | PASS | `2.0m` | `data-camera-clipped="false"` konsisten sepanjang perjalanan penuh termasuk Hub `.glb` dengan bench colliders. |
| **TC-18** | Mobile Pure Touch Vertical Scroll | PASS | `52.6s` | Touch scroll vertikal pada landscape `844×390` menggerakkan kamera mulus tanpa overflow. |
| **TC-19** | Smart POV Visibility Culling & 1.5s Hysteresis | PASS | `1.2m` | Setelah hysteresis `1.5s`, zona di luar POV (`exterior`, `wing-b-sample`) di-cull (`visible = false`) tanpa unmount. |
| **TC-20** | Zero Regression Security & Full Stability | PASS | `26.3s` | Verifikasi ulang keamanan endpoint, isolasi publik, dan `0` `webglcontextlost`. |
| **TC-21** | PWA Standalone Manifest & Mobile `100dvh` Viewport | PASS | `8.6s` | Manifest `landscape`/`standalone` dan `icon.svg` mengembalikan `200`, viewport mobile penuh tanpa overflow. |
| **TC-22** | Frontal Center View & Dwell Plateau Sequential Check | PASS (flaky, retry #1) | `2.0m` (attempt #1 timeout `2.6m`) | Attempt #1 terkena batas `150_000ms` saat `mouse.wheel` di CPU SwiftShader; retry #1 **PASS** penuh (`data-camera-clipped="false"`, `data-exhibit-aligned="true"` pada setiap fokus eksibit). |
| **TC-23** | Zero Empty Room Flash — Instant 0ms Pre-Render on Transition | PASS | `49.2s` | `wing-a-sample` dan koridor langsung masuk `data-visible-zones` saat transisi `0ms`. |
| **TC-24** | Wishlist API Strict Private Protection — 401 | PASS | `910ms` | Seluruh endpoint `/api/wishlist*` menolak akses tanpa sesi kurator dengan HTTP `401`. |
| **TC-25** | Public Isolation — Zero Wishlist Book Icon & `/wishlist` Redirect | PASS | `8.9s` | Pengunjung publik tidak melihat ikon/dialog buku wishlist; `/wishlist` diarahkan ke `/`. |
| **TC-26** | Brand OpenGraph & Typography Metadata Integrity | PASS | `2.1s` | Title, OpenGraph, Twitter Card, serta font kustom terverifikasi utuh. |
| **TC-27** | Zero Regression Full 27/27 Experience Audit | PASS | `1.9m` | Audit terpadu Desktop + `/curator` + Mobile landscape lulus penuh. |
| **TC-28** | Platform-Aware Landscape Fullscreen (Android vs iOS) & Manifest | PASS | `22.4s` | Perilaku fullscreen Android vs iOS Safari portrait/landscape dan manifest `landscape` lulus penuh. |
| **TC-29** | Legacy Future Wishlist Portal Removed | PASS | `1.1m` | Portal legacy wishlist dan tautan `/wishlist` hilang total di ujung `wing-b-sample`. |
| **TC-30** | Zero Regression Full 30/30 Suite | PASS | `1.9m` | Audit terpadu 30 test case lulus tanpa regresi. |
| **TC-31** | Blender `.glb` & Local Draco Asset Delivery Integrity | PASS | `10.8s` | `GET /models/museum-exterior.glb`, `GET /models/lobby-hub.glb`, dan `GET /draco/draco_decoder.wasm` (+ JS wrapper) seluruhnya `200`, header magic `'glTF'` & WASM valid, gabungan `< 2.6 MB`, `0` fallback `[GlbErrorBoundary]`, `0` CDN eksternal `gstatic.com/draco`, `0` runtime/HTTP error. |
| **TC-32** | Zero Regression Full 32/32 Experience Audit | PASS | `2.2m` | Audit end-to-end Exterior `.glb` → Hub `.glb` → Directory Map → Wing A → Frontal Center View → 0ms pre-render → Culling 1.5s → Collision guard → Android/iOS fullscreen → `/curator` & `/api/wishlist*` `401`, `0` `webglcontextlost`, `0` fallback error, `0` error jaringan/konsol. |

---

## 4. Daftar Temuan & Perbaikan (*Engineering & Verification Log*)

| No | Tahap / Temuan | Akar Penyebab | Perbaikan & Hasil Verifikasi |
| :--- | :--- | :--- | :--- |
| 1 | ESLint gagal memindai `public/draco/draco_decoder.js` dan `draco_wasm_wrapper.js` (9 error, 220 warning). | File Emscripten pihak ketiga yang diminifikasi berada di dalam `public/draco/` dan ikut dipindai oleh konfigurasi default ESLint. | Menambahkan `"public/draco/**"` ke `globalIgnores` di [eslint.config.mjs](../eslint.config.mjs). `npm run lint` lulus `0` error, `0` warning. |
| 2 | Pencegahan *z-fighting* antara `lobby-hub.glb` dan elemen dinamis Three.js (`MuseumDirectoryMap` & dinding belakang dinamis). | Plinth monumen batu dan entablature/return dinding belakang sudah disediakan langsung di `lobby-hub.glb`. | Menambahkan prop `hidePedestal={isGlbActive}` di [MuseumDirectoryMap.tsx](../src/components/canvas/rooms/MuseumDirectoryMap.tsx), membatasi pier dinding belakang dinamis ke `x ∈ [-7.25, 7.25]`, `y ∈ [0, 3.5]`, `depth = 0.352`, meniadakan lintel duplikat saat GLB aktif, serta mengangkat inlay lantai dinamis ke `y = 0.005`. |
| 3 | Pencegahan *memory leak* / korupsi cache `useGLTF` saat unmount atau React Strict Mode. | Pemanggilan `.dispose()` langsung pada scene asli dari `useGLTF` akan merusak cache bersama. | Membuat [GlbModelBoundary.tsx](../src/components/canvas/GlbModelBoundary.tsx) dengan `prepareClonedGlbScene` (clone geometri & material saja, tidak mendispose tekstur cache bersama) serta `GlbErrorBoundary` ke fallback prosedural. |
| 4 | `TC-22` flaky pada eksekusi pertama suite penuh (`timeout 150000ms` di `mouse.wheel`). | Beban CPU SwiftShader pada eksekusi berurutan 32 test menyebabkan langkah `mouse.wheel` melambat sementara pada attempt #1; tidak ada error aplikasi, shader, maupun regresi logika. | Playwright retry #1 langsung **PASS** dalam `2.0m` dengan `0` error konsol/shader/collision. Tidak ada pelemahan assertion test. |

---

## 5. Ringkasan Ukuran Bundle Produksi & Aset

### A. Output Production Build (`npm run build`)
- Total `.next`: `203M` (termasuk cache inkremental Turbopack)
- Total `.next/static`: `2.7M` (`2.1M` di `.next/static/chunks`)
- Chunk JS/CSS terbesar di `.next/static/chunks/`:
  - `1538exz1ivxob.js`: `530K`
  - `12thp_7v4_8eg.js`: `447K`
  - `34eynd0mdrjea.js`: `437K`
  - `3p068zpru4f_r.js`: `224K`
  - `1m5uvb7wdukny.js`: `173K`
  - `0cz1d0mv5g_q7.js`: `110K`
  - `0vk2bsilmd69i.css`: `53K`

### B. Rincian `public/` (`10M` total)
- `public/models/`: `112K` (`museum-exterior.glb` `57,016` bytes + `lobby-hub.glb` `54,616` bytes)
- `public/draco/`: `752K` (`draco_decoder.js` + `draco_decoder.wasm` + `draco_wasm_wrapper.js`)
- `public/textures/`: `3.8M`
- `public/brand/`: `3.9M`
- `public/audio/`: `1.6M`
- `public/fonts/`: `48K`
- `public/icon.svg`: `4.0K` (alokasi disk; ukuran aktual `535B`)
