# Laporan QA & Pengujian Black-Box Sprint 9 — `our-story`

Dokumen ini merangkum implementasi **Modular Gallery Kit `.glb`** (Step 9.1–9.3): pembuatan dan *Cycles CPU AO bake* 4 aset arsitektural modular di Blender `4.5.18 LTS`, kompresi Draco + WebP via `gltf-transform`, integrasi React Three Fiber berbasis geometri/material bersama (*shared*) dengan fallback prosedural, serta hasil pengujian Black-Box otomatis penuh (**35/35 PASS, 0 failed, 0 flaky, 0 retry**).

---

## 1. Ringkasan Eksekutif

- **Tanggal Verifikasi**: 2026-12-22
- **Status Akhir**: **PASS (35/35 Green — 0 failed, 0 flaky, 0 retry)** — durasi total **`12.5m`** (`12m 33s`, `CI=true npx playwright test`, `workers=1`, exit code `0`)
- **Lingkungan Uji**:
  - Blender `4.5.18 LTS` (`/Applications/Blender.app/Contents/MacOS/Blender`) & `@gltf-transform/cli` `4.5.1`
  - Node.js / Next.js `16.5.0` (Turbopack, `npm run start` pada `http://127.0.0.1:3000`)
  - Playwright `@playwright/test` (`chromium`, headless SwiftShader WebGL2)
- **Validasi Kualitas Kode & Build**:
  - `npm run lint` (`eslint`): **PASS** (`0` error, `0` warning)
  - `npx tsc --noEmit`: **PASS** (`0` error)
  - `npm run build` (Next.js `16.5.0` Turbopack): **PASS** (exit code `0`, `15/15` rute static/dynamic/PPR)
  - `npm run build:models -- --check`: **PASS** (Blender `4.5.18 LTS`, `gltf-transform` `4.5.1`, decoder lokal `/draco/` lengkap)
  - Runtime hygiene di seluruh 35 test: `0` `console.error`, `0` WebGL/GLSL shader warning atau error, `0` `pageerror`, `0` `webglcontextlost`, `0` fallback `[GlbErrorBoundary]`, `0` request CDN Draco eksternal, dan `0` HTTP response `>= 400` tak terduga.

---

## 2. Metrik Build & Bake `public/models/gallery-kit.glb` (Step 9.1)

- **Perintah Build**: `npm run build:gallery-kit` (`node scripts/blender/run-pipeline.mjs --only=gallery-kit`)
- **Skrip Sumber**: `scripts/blender/build_gallery_kit.py` (memanfaatkan `scripts/blender/common_utils.py`)
- **Pipeline AO Bake**: Cycles CPU, `samples=32`, `use_adaptive_sampling=True`, `OPENIMAGEDENOISE`, atlas bersama `1024×1024` (`gallery_kit_ao`, `image/webp`, `52.92 KB`), stasiun bake terisolasi (`≥ 6 m`) agar nol *cross-occlusion*.
- **Waktu Eksekusi Build + Bake + Kompresi**: **`34s`**
- **Kompresi & Anggaran Ukuran**:
  - `gallery-kit.glb` (raw → Draco + WebP): **`726.9 KB → 101.0 KB` (`-86.1%`)** — jauh di bawah batas target `< 900 KB`
  - `museum-exterior.glb` (existing): `79.2 KB` (`0.08 MB`)
  - `lobby-hub.glb` (existing): `75.8 KB` (`0.07 MB`)
  - **TOTAL seluruh `.glb`**: **`256.0 KB` (`0.25 MB`) / `2.50 MB` budget**
- **Ekstensi glTF 2.0**: `EXT_texture_webp`, `KHR_draco_mesh_compression`, `KHR_materials_emissive_strength`
- **Flag Kompresi Hierarki**: `--prune-attributes false --palette false --flatten false --join false` (menjaga seluruh node modular & kedua UV channel utuh).

### Hierarki Node & Geometri Modular

| Root Node / Child Node | Mesh Primitives | Triangles | Vertices | Dimensi Lokal (Three.js Y-up) | Material & UV |
| :--- | :---: | :---: | :---: | :--- | :--- |
| `GalleryBayPillar` | 3 | 1,620 | 3,240 | `X ∈ [-0.165, 0.165]`, `Y ∈ [0.000, 5.400]`, `Z ∈ [-0.235, 0.235]` | `mat_dark_travertine`, `mat_muted_brass`, `mat_warm_plaster` (`TEXCOORD_0`, `TEXCOORD_1`) |
| `GalleryDoubleFrame` → `FrameEdgeBar` | 2 | 128 | 216 | `X ∈ [-0.500, 0.500]`, `Y ∈ [-0.040, 0.040]`, `Z ∈ [0.000, 0.076]` | `mat_dark_travertine`, `mat_muted_brass` (`TEXCOORD_0`, `TEXCOORD_1`) |
| `GalleryDoubleFrame` → `FrameCornerCap` | 2 | 184 | 318 | `X, Y ∈ [-0.040, 0.040]`, `Z ∈ [0.000, 0.076]` | `mat_dark_travertine`, `mat_muted_brass` (`TEXCOORD_0`, `TEXCOORD_1`) |
| `TrackSpotlightFixture` → `TrackSpotlightMount` | 2 | 1,036 | 1,718 | `X ∈ [-0.080, 0.080]`, `Y ∈ [-0.011, 0.240]`, `Z ∈ [-0.031, 0.031]` | `mat_matte_charcoal`, `mat_muted_brass` (`TEXCOORD_0`, `TEXCOORD_1`) |
| `TrackSpotlightFixture` → `TrackSpotlightHead` | 3 | 1,772 | 2,535 | `X ∈ [-0.064, 0.064]`, `Y ∈ [-0.058, 0.058]`, `Z ∈ [-0.114, 0.127]` | `mat_matte_charcoal`, `mat_muted_brass`, `mat_cove_emissive` (`TEXCOORD_0`, `TEXCOORD_1`) |
| `GalleryPlaqueMount` | 2 | 824 | 1,680 | `X ∈ [-1.170, 1.170]`, `Y ∈ [-0.472, 0.472]`, `Z ∈ [-0.020, 0.028]` | `mat_dark_travertine`, `mat_muted_brass` (`TEXCOORD_0`, `TEXCOORD_1`) |

*Total*: **6 mesh modular**, **14 primitif**, **16,692 render vertices / 9,707 upload vertices**, seluruh root & child berada tepat di `translation=[0, 0, 0]`. Material `mat_dark_travertine`, `mat_muted_brass`, `mat_warm_plaster`, dan `mat_matte_charcoal` menautkan `gallery_kit_ao` (`occlusionTexture`), sedangkan `mat_cove_emissive` tetap murni emissive tanpa occlusion texture.

---

## 3. Integrasi R3F & Optimasi GPU (Step 9.2)

- **`src/lib/gltfLoaderConfig.ts`**:
  - Mendaftarkan `GALLERY_KIT_GLB = '/models/gallery-kit.glb'` pada `MUSEUM_MODEL_PATHS` sehingga di-preload otomatis via `/draco/`.
  - Menambahkan `extractGalleryKitAssets(sourceScene)` dengan cache `WeakMap`: seluruh pilar, bingkai, spotlight, dan plakat berbagi instans `BufferGeometry` & `MeshStandardMaterial` yang sama (nol duplikasi/dispose prematur antar-instance).
  - Menerapkan `applyPhotorealisticPbrToMaterial(...)` (`anisotropy: 8`) sambil mempertahankan `aoMap` pada `UV1` (`channel = 1`, `aoMapIntensity = 0.85`). Material `mat_matte_charcoal` dipertahankan gelap matte (`envMapIntensity: 0.55`) tanpa override tekstur batu.
  - Menyediakan 3 material varian bersama: `brassHoverMaterial`, `spotlightLensLitMaterial`, dan `spotlightLensUnlitMaterial`.
- **`src/components/canvas/fixtures/LightFixtures.tsx`**: `CeilingTrackSpotlight` merender `TrackSpotlightMount` (`yokeYawY` horizontal + `scaleY = stemLength / 0.24`) dan `TrackSpotlightHead` (`headQuaternion` mengarah ke `targetPosition`), lensa hanya menyala saat `active === true`, `raycast={NOOP_RAYCAST}`, dan fallback prosedural dalam `<Suspense>` + `GlbErrorBoundary`.
- **`src/components/canvas/rooms/ExhibitFrame.tsx`**: Merakit 4 batang `FrameEdgeBar` (hanya di-scale pada sumbu panjang sehingga profil ganda seragam untuk `4:5`, `16:9`, `1:1`, `9:16`) + 4 sudut `FrameCornerCap` *miter* 45°, duduk di `z = -0.022` di sekeliling *mat board* (`z = 0.016`) dan kanvas/video (`z = 0.020`) tanpa memotong media.
- **`src/components/canvas/rooms/DynamicGalleryWing.tsx`**: Mengganti pilar batas *bay* dengan `GalleryBayPillarsGlb` (`scaleY = height / 5.4`, tetap sesuai collider `0.28 × 0.42` di `spatialCollision.ts`), serta mengganti plakat masuk (`WING 01`) dan plakat akhir (`END OF WING · RETURN TO HUB`) dengan `GalleryPlaqueMountGlb` (`scaleZ = 1`, `<Text sdfGlyphSize={64}>` duduk bersih di `z = +0.026..+0.028` di depan batu `z = +0.020`). Seluruhnya berada di dalam `<VisibilityZone zoneId={room.id}>`.

---

## 4. Hasil Pengujian Black-Box (`tests/blackbox.spec.ts` — 35/35 PASS)

| ID | Test Case | Status | Durasi | Ringkasan Verifikasi |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Direct 3D Boot & Zero Errors | PASS | `8.5s` | Boot langsung `<canvas>` 3D tanpa error konsol/shader/HTTP. |
| **TC-02** | Ultra-Minimal Public HUD | PASS | `6.4s` | HUD publik minimalis tanpa tautan `/wishlist` atau `<nav>`. |
| **TC-03** | First-Gesture Audio Unlock & Toggle | PASS | `12.3s` | Audio unlock pada gestur pertama dan toggle `SOUND ON`/`SOUND OFF`. |
| **TC-04** | Exterior Scroll In to Hub & Scroll Out | PASS | `25.4s` | Scroll Exterior → Hub → kembali ke Exterior mulus. |
| **TC-05** | Fixed-Rail Drag Safety & Collision Integrity | PASS | `16.8s` | Drag di atas Peta 3D aman, `data-camera-clipped="false"`. |
| **TC-06** | Interactive Hub 3D Map -> Walking Glide to Wing 01 | PASS | `18.4s` | Klik `WING 01` di Peta 3D memicu glide mulus ke `wing-a-sample`. |
| **TC-07** | Strict Sequential Scroll in Wing 01 | PASS | `25.3s` | Urutan eksibit `wing-a-ex-01` → `02` → `03` dengan progress `>= 95%`. |
| **TC-08** | Multi-Media Inspect Drawer & Escape | PASS | `32.1s` | Klik gambar/video membuka `InspectDrawer`; `Escape` memulihkan scroll. |
| **TC-09** | Return to Hub & Enter Wing 02 — Dynamic Room Length | PASS | `39.5s` | Kembali ke Hub & telusuri penuh `wing-b-sample` (`>= 95%`). |
| **TC-10** | Legacy `/wishlist` Route Redirect to `/` | PASS | `9.6s` | `/wishlist` dan query preview langsung redirect ke `/`. |
| **TC-11** | Responsive Layout Audit — Desktop & Mobile | PASS | `28.0s` | Zero horizontal overflow di Desktop & Mobile. |
| **TC-12** | WebGL Cleanup & No Context Loss | PASS | `47.5s` | Navigasi penuh termasuk `/curator` → `/` tanpa `webglcontextlost`. |
| **TC-13** | Public Isolation — Zero Curator UI | PASS | `9.2s` | Rute publik bebas UI maupun tautan `/curator` & `/wishlist`. |
| **TC-14** | Server-Side Write Protection — 401 Unauthorized | PASS | `685ms` | Semua endpoint mutasi menolak akses tanpa sesi (`401`). |
| **TC-15** | Hidden `/curator` Login Route & Auth Validation | PASS | `975ms` | `/curator` menampilkan login dan menolak kredensial invalid (`401`). |
| **TC-16** | Public Museum API & Fallback Readiness | PASS | `229ms` | `GET /api/museum` & `GET /api/auth/me` mengembalikan `200`. |
| **TC-17** | Zero Wall Clipping — Collision Integrity Audit | PASS | `47.3s` | `data-camera-clipped="false"` konsisten sepanjang tur penuh. |
| **TC-18** | Mobile Pure Touch Vertical Scroll | PASS | `23.7s` | Touch scroll vertikal pada landscape `844×390` mulus tanpa overflow. |
| **TC-19** | Smart POV Visibility Culling & 1.5s Hysteresis | PASS | `29.7s` | Culling 1.5s menyembunyikan zona luar POV tanpa unmount. |
| **TC-20** | Zero Regression Security & Full Stability | PASS | `13.3s` | Keamanan endpoint, isolasi publik, dan `0` `webglcontextlost`. |
| **TC-21** | PWA Standalone Manifest & Mobile `100dvh` Viewport | PASS | `1.6s` | Manifest `landscape`/`standalone`, `icon.svg`, viewport penuh. |
| **TC-22** | Frontal Center View & Dwell Plateau Sequential Check | PASS | `36.6s` | Alignment frontal eksibit tercapai berurutan tanpa clipping. |
| **TC-23** | Zero Empty Room Flash — Instant 0ms Pre-Render on Transition | PASS | `17.0s` | Pre-render `0ms` langsung menyertakan `wing-a-sample` saat transisi. |
| **TC-24** | Wishlist API Strict Private Protection — 401 | PASS | `326ms` | Semua endpoint `/api/wishlist*` ditolak `401` tanpa sesi. |
| **TC-25** | Public Isolation — Zero Wishlist Book Icon & `/wishlist` Redirect | PASS | `1.9s` | Zero ikon/dialog wishlist bagi publik; `/wishlist` redirect `/`. |
| **TC-26** | Brand OpenGraph & Typography Metadata Integrity | PASS | `537ms` | Meta OpenGraph, Twitter Card, dan variabel font aktif utuh. |
| **TC-27** | Zero Regression Full 27/27 Experience Audit | PASS | `45.7s` | Audit Desktop + `/curator` + Mobile landscape lulus tanpa regresi. |
| **TC-28** | Platform-Aware Landscape Fullscreen (Android vs iOS) & Manifest | PASS | `10.0s` | Perilaku Android vs iOS fullscreen & manifest `landscape` lulus. |
| **TC-29** | Legacy Future Wishlist Portal Removed | PASS | `25.4s` | Zero sisa teks/tautan portal legacy di ujung `wing-b-sample`. |
| **TC-30** | Zero Regression Full 30/30 Suite | PASS | `43.4s` | Audit menyeluruh 30 test case lulus tanpa regresi. |
| **TC-31** | Blender `.glb` & Local Draco Asset Delivery Integrity | PASS | `7.6s` | `museum-exterior.glb`, `lobby-hub.glb`, + local Draco WASM `200`, `0` CDN eksternal. |
| **TC-32** | Zero Regression Full 32/32 Experience Audit | PASS | `51.4s` | Audit penuh Exterior → Hub → Wing A → Mobile lulus. |
| **TC-33** | Photorealistic PBR Texture Delivery & Zero Rendering Errors | PASS | `21.4s` | Seluruh 10 WebP PBR valid (`< 1.8 MB`), `0` shader error, `0` `webglcontextlost`. |
| **TC-34** | Motivated Lighting, Wall-Wash & Tyndall Dust Shader Integrity | PASS | `45.6s` | Tur penuh Exterior → Hub → Wing A → Return to Hub → Wing B bebas shader/GL error. |
| **TC-35** | Modular Gallery Kit `.glb` Integrity & Wing Rendering Check | PASS | `44.1s` | `GET /models/gallery-kit.glb` HTTP `200` (`101.0 KB`, header `glTF`, `< 950_000` bytes); tur Hub → `wing-a-sample` (frontal aligned, buka & tutup `InspectDrawer`) → Hub → `wing-b-sample`: `0` `console.error`, `0` WebGL/GLSL error/warning, `0` HTTP `>= 400`, `0` `[GlbErrorBoundary]` fallback, `0` CDN Draco eksternal, `0` `webglcontextlost`. |

---

## 5. Log Temuan & Self-Healing Loop

| No | Tahap | Temuan | Perbaikan | Hasil |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Step 9.1 (`build:gallery-kit`) | Tidak ada error Blender/Cycles/Draco. | `gallery-kit.glb` lulus di percobaan pertama (`34s`, `726.9 KB → 101.0 KB`, hierarki 4 root / 4 child & Dual-UV utuh). | **PASS** |
| 2 | Step 9.2 (`lint` / `tsc` / `build`) | Tidak ada error ESLint, TypeScript, maupun Turbopack build. | Seluruh validasi lulus di percobaan pertama. | **PASS** |
| 3 | Step 9.3 (`TC-35` targeted & full `35/35`) | Tidak ada kegagalan pada targeted run (`46.7s`) maupun full suite (`12.5m`). | Tidak diperlukan modifikasi kode sumber aplikasi ataupun skrip Blender. | **35/35 PASS (0 failed, 0 flaky, 0 retry)** |

### Metrik Build Next.js (`16.5.0` Turbopack)
- `Compiled successfully in 1934ms`
- `Finished TypeScript in 8.6s`
- `Collecting page data using 7 workers in 1756ms`
- `Generating static pages using 7 workers (15/15) in 517ms`
- `Finalizing page optimization in 62ms`
- Catatan non-blocking: warning bawaan Next.js terkait `metadataBase` dan `package-lock.json` di luar root git (tidak memengaruhi fungsionalitas atau exit code).
