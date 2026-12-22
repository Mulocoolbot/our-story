# Laporan QA & Pengujian Black-Box Sprint 10 — `our-story`

Dokumen ini merangkum implementasi **Hero Close-Up Wishlist Book & Quill Pen Kit `.glb`** (Step 10.1–10.3): pembuatan dan *Cycles CPU AO bake* 5 komponen hero (8 node glTF) di Blender `4.5.18 LTS`, kompresi Draco + WebP via `gltf-transform`, integrasi React Three Fiber *lazy-loaded* dengan material PBR & fallback prosedural, serta hasil pengujian Black-Box otomatis penuh (**36/36 PASS, 0 failed, 0 flaky, 0 retry**).

---

## 1. Ringkasan Eksekutif

- **Tanggal Verifikasi**: 2026-12-22
- **Status Akhir**: **PASS (36/36 Green — 0 failed, 0 flaky, 0 retry)** — durasi total **`16.7m`** (`16m 41s`, `CI=true npx playwright test`, `workers=1`, exit code `0`)
- **Lingkungan Uji**:
  - Blender `4.5.18 LTS` (`/Applications/Blender.app/Contents/MacOS/Blender`) & `@gltf-transform/cli` `4.5.1`
  - Node.js / Next.js `16.5.0` (Turbopack, `npm run start` pada `http://127.0.0.1:3000`)
  - Playwright `@playwright/test` (`chromium`, headless SwiftShader WebGL2)
- **Validasi Kualitas Kode & Build**:
  - `npm run lint` (`eslint`): **PASS** (`0` error, `0` warning)
  - `npx tsc --noEmit`: **PASS** (`0` error)
  - `npm run build` (Next.js `16.5.0` Turbopack): **PASS** (exit code `0`, `15/15` rute static/dynamic/PPR)
  - `npm run build:book-kit`: **PASS** (`17s`, `1035.0 KB -> 121.0 KB`, `-88.3%`)
  - Runtime hygiene di seluruh 36 test: `0` `console.error`, `0` WebGL/GLSL shader warning atau error, `0` `pageerror`, `0` `webglcontextlost`, `0` fallback `[GlbErrorBoundary]`, `0` request CDN Draco eksternal, `0` unduhan `/models/wishlist-book-kit.glb` pada kunjungan publik, dan `0` HTTP response `>= 400` tak terduga.

---

## 2. Metrik Build & Bake `public/models/wishlist-book-kit.glb` (Step 10.1)

- **Perintah Build**: `npm run build:book-kit` (`node scripts/blender/run-pipeline.mjs --only=book-kit`)
- **Skrip Sumber**: `scripts/blender/build_wishlist_book_kit.py` (memanfaatkan `scripts/blender/common_utils.py`)
- **Pipeline AO Bake**: Cycles CPU, `samples=32`, `use_adaptive_sampling=True`, `OPENIMAGEDENOISE`, atlas bersama `1024×1024` (`wishlist_book_kit_ao`, `image/webp`, `36.02 KB`), `world.light_settings.distance = 0.45`, stasiun bake terisolasi (`≥ 4 m` antar-root, dengan `QuillPenAssembly` tetap menyatu agar *shaft*, *nib*, dan *vane* saling memantulkan *contact AO*).
- **Waktu Eksekusi Build + Bake + Kompresi**: **`17s`**
- **Kompresi & Anggaran Ukuran**:
  - `wishlist-book-kit.glb` (raw → Draco + WebP): **`1035.0 KB (1,059,856 B) → 121.0 KB (123,932 B)` (`-88.3%`)** — jauh di bawah batas target `< 600 KB`
  - `museum-exterior.glb` (existing): `79.2 KB` (`81,108 B`)
  - `lobby-hub.glb` (existing): `75.8 KB` (`77,596 B`)
  - `gallery-kit.glb` (existing): `101.0 KB` (`103,420 B`)
  - **TOTAL seluruh `public/models/*.glb`**: **`377.0 KB (386,056 B / 0.37 MB)` / `2.50 MB` budget**
- **Ekstensi glTF 2.0**: `EXT_texture_webp`, `KHR_draco_mesh_compression`
- **Flag Kompresi Hierarki**: `--prune-attributes false --palette false --flatten false --join false` (menjaga seluruh 8 node hierarkis, multi-material `QuillBrassNib`, dan kedua UV channel utuh).

### Hierarki Node & Geometri Hero Close-Up

| Root Node / Child Node | Mesh Primitives | Triangles | Vertices | Dimensi Lokal (Three.js Y-up) | Material & UV |
| :--- | :---: | :---: | :---: | :--- | :--- |
| `BookLeatherCoverShell` | 1 | 5,222 | 9,817 | `X ∈ [0.0000, 1.9000]`, `Y ∈ [-1.2600, 1.2600]`, `Z ∈ [-0.0120, 0.0120]` | `mat_dark_leather` (`TEXCOORD_0`, `TEXCOORD_1`) |
| `BookBrassCornerGuard` | 1 | 1,240 | 1,288 | `X, Y ∈ [-0.0700, 0.0700]`, `Z ∈ [-0.0189, 0.0189]` | `mat_muted_brass` (`TEXCOORD_0`, `TEXCOORD_1`) |
| `BookSpineBack` | 1 | 3,248 | 2,148 | `X ∈ [-0.0880, 0.0880]`, `Y ∈ [-1.2600, 1.2600]`, `Z ∈ [-0.0880, 0.0000]` | `mat_dark_leather` (`TEXCOORD_0`, `TEXCOORD_1`) |
| `BookBinderRing` | 1 | 1,464 | 1,284 | `X ∈ [-0.0286, 0.0286]`, `Y ∈ [-0.0051, 0.0051]`, `Z ∈ [-0.0286, 0.0289]` | `mat_muted_brass` (`TEXCOORD_0`, `TEXCOORD_1`) |
| `QuillPenAssembly` → `QuillShaft` | 1 | 370 | 305 | `X ∈ [-0.0208, 0.0746]`, `Y ∈ [-0.8008, 1.0402]`, `Z ∈ [-0.0180, 0.0499]` | `mat_quill_ivory` (`TEXCOORD_0`, `TEXCOORD_1`) |
| `QuillPenAssembly` → `QuillBrassNib` | 2 | 922 | 837 | `X ∈ [-0.0318, 0.0318]`, `Y ∈ [-1.0680, -0.7650]`, `Z ∈ [-0.0255, 0.0255]` | `mat_muted_brass`, `mat_quill_ink_tip` (`TEXCOORD_0`, `TEXCOORD_1`) |
| `QuillPenAssembly` → `QuillFeatherVane` | 1 | 1,326 | 960 | `X ∈ [-0.1444, 0.2725]`, `Y ∈ [-0.3932, 1.1200]`, `Z ∈ [-0.0274, 0.0642]` | `mat_quill_ivory` (`TEXCOORD_0`, `TEXCOORD_1`) |

*Total*: **7 mesh (8 node termasuk Empty `QuillPenAssembly`)**, **8 primitif**, **13,792 triangles**, **16,639 upload vertices / 41,376 render vertices**. Seluruh 4 material (`mat_dark_leather`, `mat_muted_brass`, `mat_quill_ivory`, `mat_quill_ink_tip`) menautkan `wishlist_book_kit_ao` (`occlusionTexture` pada `texCoord: 1`). Validasi Blender mengonfirmasi `BookSpineBack` memiliki `max Z = -0.00000` (nol penetrasi ke sisi depan halaman).

---

## 3. Integrasi R3F, PBR & Lazy-Isolation (Step 10.2)

- **`src/lib/gltfLoaderConfig.ts`**:
  - Mengekspor `WISHLIST_BOOK_KIT_GLB = '/models/wishlist-book-kit.glb'` **tanpa** menambahkannya ke `MUSEUM_MODEL_PATHS`, sehingga pengunjung publik tidak memicu unduhan aset buku privat.
  - Menambahkan `extractWishlistBookKitAssets(sourceScene)` dengan cache `WeakMap`, validasi wajib 8 node via `requireKitNode(..., 'wishlist-book-kit')`, dan `applyPbrToWishlistBookMaterial(...)` (`anisotropy: 8`):
    - `mat_dark_leather` → preset `'leather'` (`roughness: 0.72`, `metalness: 0.06`, `normalScale: [0.55, 0.55]`, `envMapIntensity: 0.9`, `aoMapIntensity: 0.85`).
    - `mat_muted_brass` → preset `'brass'` (`metalness: 0.86`, `roughness: 0.28`, `normalScale: [0.42, 0.42]`, `envMapIntensity: 1.45`, `aoMapIntensity: 0.85`).
    - `mat_quill_ivory` → mempertahankan warna gading hangat (`envMapIntensity: 0.85`, `aoMap` channel `1`).
    - `mat_quill_ink_tip` → `roughness: 0.24`, `metalness: 0.15`, `envMapIntensity: 1.1`, `aoMap` channel `1`.
- **`src/components/wishlist/BookMesh3D.tsx`**:
  - Membungkus `BookSpineBackGlb`, `BookBinderRingsGlb`, dan `CoverHardwareGlb` dengan `<GlbErrorBoundary>` + `<Suspense>` (fallback ke geometri prosedural Sprint 6).
  - Menempatkan `CanvasTexture` emboss (`"Our Story"` / `"Mulo & Windy"` dan sampul belakang polos) menggunakan `glbCoverFaceGeo` (`1.792 × 2.440`, pusat `x = 0.964`) dengan `polygonOffset` di `z = ±(BOOK_COVER_T * 0.5 + 0.0012)` agar bebas *z-fighting* sambil memperlihatkan bevel, alur jahitan mikro, lipatan engsel, dan penguat sudut kuningan.
  - `BookSpineBack` tetap strictly di belakang blok kertas (`z` negatif) dan bergeser mundur (`-openness * 0.085`) saat buku terbuka; `BookBinderRing` dipasang dengan `rotation={[0, 0, 0]}`.
  - Seluruh konstanta dimensi, `computeBookCenterX`, `computeLeafTransform`, `deformSheetGeometry`, `restoreFlatSheetGeometry`, dan `PaperLeafMesh` **100% tidak diubah** sehingga `ProjectedRowHitbox[]` dan *Focus Zoom-In* tetap presisi.
- **`src/components/wishlist/QuillPen3D.tsx`**:
  - Mengganti geometri prosedural dengan `QuillPenGlb` (`QuillShaft`, `QuillBrassNib`, `QuillFeatherVane`) di dalam `<GlbErrorBoundary>` + `<Suspense>` dengan fallback prosedural Sprint 6.
  - Mempertahankan posisi menyembul dari kanan-atas buku, animasi hover & mode tambah wishlist, serta menambahkan collider klik/sentuh tak terlihat (`quill-hit-collider`, `BoxGeometry(0.56, 0.9, 0.24)` pada `[0.04, 0.8, 0.02]`) yang di-dispose saat unmount.

---

## 4. Hasil Pengujian Black-Box (`tests/blackbox.spec.ts` — 36/36 PASS)

| ID | Test Case | Status | Durasi | Ringkasan Verifikasi |
| :--- | :--- | :---: | :---: | :--- |
| **TC-01** | Direct 3D Boot & Zero Errors | PASS | `6.6s` | Boot langsung `<canvas>` 3D tanpa error konsol/shader/HTTP. |
| **TC-02** | Ultra-Minimal Public HUD | PASS | `1.3s` | HUD publik minimalis tanpa tautan `/wishlist` atau `<nav>`. |
| **TC-03** | First-Gesture Audio Unlock & Toggle | PASS | `10.9s` | Audio unlock pada gestur pertama dan toggle `SOUND ON`/`SOUND OFF`. |
| **TC-04** | Exterior Scroll In to Hub & Scroll Out | PASS | `21.0s` | Scroll Exterior → Hub → kembali ke Exterior mulus. |
| **TC-05** | Fixed-Rail Drag Safety & Collision Integrity | PASS | `16.0s` | Drag di atas Peta 3D aman, `data-camera-clipped="false"`. |
| **TC-06** | Interactive Hub 3D Map -> Walking Glide to Wing 01 | PASS | `20.1s` | Klik `WING 01` di Peta 3D memicu glide mulus ke `wing-a-sample`. |
| **TC-07** | Strict Sequential Scroll in Wing 01 | PASS | `31.7s` | Urutan eksibit `wing-a-ex-01` → `02` → `03` dengan progress `>= 95%`. |
| **TC-08** | Multi-Media Inspect Drawer & Escape | PASS | `41.1s` | Klik gambar/video membuka `InspectDrawer`; `Escape` memulihkan scroll. |
| **TC-09** | Return to Hub & Enter Wing 02 — Dynamic Room Length | PASS | `44.5s` | Kembali ke Hub & telusuri penuh `wing-b-sample` (`>= 95%`). |
| **TC-10** | Legacy `/wishlist` Route Redirect to `/` | PASS | `11.0s` | `/wishlist` dan query preview langsung redirect ke `/`. |
| **TC-11** | Responsive Layout Audit — Desktop & Mobile | PASS | `32.1s` | Zero horizontal overflow di Desktop & Mobile. |
| **TC-12** | WebGL Cleanup & No Context Loss | PASS | `53.6s` | Navigasi penuh termasuk `/curator` → `/` tanpa `webglcontextlost`. |
| **TC-13** | Public Isolation — Zero Curator UI | PASS | `6.8s` | Rute publik bebas UI maupun tautan `/curator` & `/wishlist`. |
| **TC-14** | Server-Side Write Protection — 401 Unauthorized | PASS | `437ms` | Semua endpoint mutasi menolak akses tanpa sesi (`401`). |
| **TC-15** | Hidden `/curator` Login Route & Auth Validation | PASS | `1.3s` | `/curator` menampilkan login dan menolak kredensial invalid (`401`). |
| **TC-16** | Public Museum API & Fallback Readiness | PASS | `315ms` | `GET /api/museum` & `GET /api/auth/me` mengembalikan `200`. |
| **TC-17** | Zero Wall Clipping — Collision Integrity Audit | PASS | `56.8s` | `data-camera-clipped="false"` konsisten sepanjang tur penuh. |
| **TC-18** | Mobile Pure Touch Vertical Scroll | PASS | `29.4s` | Touch scroll vertikal pada landscape `844×390` mulus tanpa overflow. |
| **TC-19** | Smart POV Visibility Culling & 1.5s Hysteresis | PASS | `39.8s` | Culling 1.5s menyembunyikan zona luar POV tanpa unmount. |
| **TC-20** | Zero Regression Security & Full Stability | PASS | `20.3s` | Keamanan endpoint, isolasi publik, dan `0` `webglcontextlost`. |
| **TC-21** | PWA Standalone Manifest & Mobile `100dvh` Viewport | PASS | `9.3s` | Manifest `landscape`/`standalone`, `icon.svg`, viewport penuh. |
| **TC-22** | Frontal Center View & Dwell Plateau Sequential Check | PASS | `43.3s` | Alignment frontal eksibit tercapai berurutan tanpa clipping. |
| **TC-23** | Zero Empty Room Flash — Instant 0ms Pre-Render on Transition | PASS | `24.5s` | Pre-render `0ms` langsung menyertakan `wing-a-sample` saat transisi. |
| **TC-24** | Wishlist API Strict Private Protection — 401 | PASS | `417ms` | Semua endpoint `/api/wishlist*` ditolak `401` tanpa sesi. |
| **TC-25** | Public Isolation — Zero Wishlist Book Icon & `/wishlist` Redirect | PASS | `2.5s` | Zero ikon/dialog wishlist bagi publik; `/wishlist` redirect `/`. |
| **TC-26** | Brand OpenGraph & Typography Metadata Integrity | PASS | `743ms` | Meta OpenGraph, Twitter Card, dan variabel font aktif utuh. |
| **TC-27** | Zero Regression Full 27/27 Experience Audit | PASS | `1.1m` | Audit Desktop + `/curator` + Mobile landscape lulus tanpa regresi. |
| **TC-28** | Platform-Aware Landscape Fullscreen (Android vs iOS) & Manifest | PASS | `16.4s` | Perilaku Android vs iOS fullscreen & manifest `landscape` lulus. |
| **TC-29** | Legacy Future Wishlist Portal Removed | PASS | `39.1s` | Zero sisa teks/tautan portal legacy di ujung `wing-b-sample`. |
| **TC-30** | Zero Regression Full 30/30 Suite | PASS | `1.1m` | Audit menyeluruh 30 test case lulus tanpa regresi. |
| **TC-31** | Blender `.glb` & Local Draco Asset Delivery Integrity | PASS | `8.4s` | `museum-exterior.glb`, `lobby-hub.glb`, + local Draco WASM `200`, `0` CDN eksternal. |
| **TC-32** | Zero Regression Full 32/32 Experience Audit | PASS | `1.4m` | Audit penuh Exterior → Hub → Wing A → Mobile lulus. |
| **TC-33** | Photorealistic PBR Texture Delivery & Zero Rendering Errors | PASS | `34.2s` | Seluruh 10 WebP PBR valid (`< 1.8 MB`), `0` shader error, `0` `webglcontextlost`. |
| **TC-34** | Motivated Lighting, Wall-Wash & Tyndall Dust Shader Integrity | PASS | `1.1m` | Tur penuh Exterior → Hub → Wing A → Return to Hub → Wing B bebas shader/GL error. |
| **TC-35** | Modular Gallery Kit `.glb` Integrity & Wing Rendering Check | PASS | `1.0m` | `GET /models/gallery-kit.glb` HTTP `200` (`101.0 KB`); tur Wing A ↔ Hub ↔ Wing B bersih tanpa fallback atau shader error. |
| **TC-36** | Blender Wishlist Book `.glb` Integrity & Public Lazy-Isolation | PASS | `28.6s` | `GET /models/wishlist-book-kit.glb` HTTP `200` (`123,932 B`, header `glTF`, `< 650_000 B`); kunjungan publik `/` → Hub **tidak** mengunduh `/models/wishlist-book-kit.glb`, `0` `console.error`, `0` `pageerror`, `0` `webglcontextlost`, `0` fallback `[GlbErrorBoundary]`, `0` CDN Draco eksternal, `0` WebGL warning/error. |

---

## 5. Log Temuan & Self-Healing Loop

| No | Tahap | Temuan | Perbaikan | Hasil |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Step 10.1 (`build:book-kit`) | Tidak ada error Blender/Cycles/Draco. | `wishlist-book-kit.glb` lulus di percobaan pertama (`17s`, `1035.0 KB → 121.0 KB`, 8 node, Dual-UV & `max Z <= 0` terverifikasi). | **PASS** |
| 2 | Step 10.2 (`lint` / `tsc` / `build`) | Tidak ada error ESLint, TypeScript, maupun Turbopack build. | Seluruh validasi lulus di percobaan pertama. | **PASS** |
| 3 | Step 10.3 (`TC-36` targeted & full `36/36`) | Tidak ada kegagalan pada targeted run (`13.6s`) maupun full suite (`16.7m`). | Tidak diperlukan modifikasi kode sumber aplikasi ataupun skrip Blender. | **36/36 PASS (0 failed, 0 flaky, 0 retry)** |

### Metrik Build Next.js (`16.5.0` Turbopack)
- `Compiled successfully in 1878ms`
- `Finished TypeScript in 7.0s`
- `Collecting page data using 7 workers in 1246ms`
- `Generating static pages using 7 workers (15/15) in 341ms`
- `Finalizing page optimization in 37ms`
- Catatan non-blocking: warning bawaan Next.js terkait `metadataBase` dan `package-lock.json` di luar root git (tidak memengaruhi fungsionalitas atau exit code).
