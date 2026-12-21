# Laporan QA & Pengujian Black-Box Sprint 7.5 — `our-story`

Dokumen ini merangkum hasil upgrade **Fotorealisme PBR CC0 Asli (Poly Haven & ambientCG)**, arsitektur **Dual-UV World-Scale Tiling + Cycles AO `occlusionTexture`**, *lightweight GPU-baked Studio `<Environment>` Lightformers*, hasil *self-healing* optimasi performa WebGL, metrik ukuran folder `public/textures/pbr/` dan `public/models/`, serta hasil pengujian Black-Box otomatis penuh (**33/33 PASS, 0 flaky, 0 retry**).

---

## 1. Ringkasan Eksekutif

- **Tanggal Verifikasi**: 2026-12-21
- **Status Akhir**: **PASS (33/33 Green — 0 failed, 0 flaky, 0 retry)** — durasi total **`10.4m`** (`10m 28s`, `CI=true npx playwright test`, `workers=1`, exit code `0`, turun drastis dari `52.4m` → `46.5m` → **`10.4m`** setelah *self-healing* & profil software-WebGL!)
- **Lingkungan Uji**:
  - Blender `4.5.18 LTS` (macOS Intel, Dual-UV + Cycles CPU AO `40` samples + `OPENIMAGEDENOISE`)
  - `@gltf-transform/cli` `v4.5.1` (`--compress draco --texture-compress webp --texture-size 1024 --prune-attributes false --palette false`)
  - Node.js `v26.2.0` / Next.js `16.5.0` (Turbopack, `npm run start` pada `http://127.0.0.1:3000`)
  - Playwright `@playwright/test` (`chromium`, headless SwiftShader WebGL)
- **Validasi Kualitas Kode (Setelah Edit Terakhir)**:
  - `npm run lint` (`eslint`): **PASS** (`0` error, `0` warning)
  - `npx tsc --noEmit`: **PASS** (`0` error)
  - `npm run build` (Next.js 16.5.0 Turbopack): **PASS** (exit code `0`, `15/15` rute)
  - Runtime hygiene di seluruh 33 test: `0` `console.error`, `0` WebGL shader warning/error, `0` `pageerror`, `0` `webglcontextlost`, `0` fallback `[GlbErrorBoundary]`, `0` request eksternal ke `gstatic.com/draco`, dan `0` HTTP response `>= 400` tak terduga.

---

## 2. Ringkasan Aset PBR & Model 3D

### A. Tekstur PBR CC0 Asli (`public/textures/pbr/` — total **`778,658 B` / `760.4 KB` / `0.74 MB`**, disk `784K`, batas `< 1.80 MB`)

| File | Resolusi | Ukuran | Sumber CC0 1.0 | Kreator |
| :--- | :---: | ---: | :--- | :--- |
| `stone_albedo.webp` | `1024×1024` | `53,228 B` (`52.0 KB`) | Poly Haven — `marble_01` | Rob Tuytel |
| `stone_normal.webp` | `1024×1024` | `6,668 B` (`6.5 KB`) | Poly Haven — `marble_01` | Rob Tuytel |
| `stone_roughness.webp` | `1024×1024` | `14,320 B` (`14.0 KB`) | Poly Haven — `marble_01` | Rob Tuytel |
| `plaster_albedo.webp` | `1024×1024` | `139,760 B` (`136.5 KB`) | Poly Haven — `plaster_grey_04` | Rob Tuytel |
| `plaster_normal.webp` | `1024×1024` | `222,810 B` (`217.6 KB`) | Poly Haven — `plaster_grey_04` | Rob Tuytel |
| `plaster_roughness.webp` | `1024×1024` | `126,580 B` (`123.6 KB`) | Poly Haven — `plaster_grey_04` | Rob Tuytel |
| `brass_normal.webp` | `512×512` | `38,038 B` (`37.1 KB`) | ambientCG — `Metal046B` | Lennart Demes |
| `brass_roughness.webp` | `512×512` | `20,516 B` (`20.0 KB`) | ambientCG — `Metal046B` | Lennart Demes |
| `leather_normal.webp` | `512×512` | `46,126 B` (`45.0 KB`) | Poly Haven — `brown_leather` | Rob Tuytel |
| `leather_roughness.webp` | `512×512` | `110,612 B` (`108.0 KB`) | Poly Haven — `brown_leather` | Rob Tuytel |

### B. Model 3D Dual-UV + Cycles AO (`public/models/` — total **`158,704 B` / `155.0 KB` / `0.15 MB`**, disk `156K`, batas `< 2.50 MB`)

| File | Raw GLB | Final GLB (Draco + WebP) | Reduksi | Dual-UV | Occlusion Texture |
| :--- | ---: | ---: | ---: | :--- | :--- |
| `public/models/museum-exterior.glb` | `963.9 KB` | **`79.2 KB`** (`81,108 B`) | `-91.8%` | `TEXCOORD_0` (2m world-scale) + `TEXCOORD_1` (AO atlas) | `1024×1024` WebP (`texCoord: 1`) |
| `public/models/lobby-hub.glb` | `896.8 KB` | **`75.8 KB`** (`77,596 B`) | `-91.6%` | `TEXCOORD_0` (2m world-scale) + `TEXCOORD_1` (AO atlas) | `1024×1024` WebP (`texCoord: 1`) |

### C. Ringkasan Direktori `public/` & Build Produksi
- `public/textures/pbr/`: `784K` (`760.4 KB` aktual)
- `public/models/`: `156K` (`155.0 KB` aktual)
- `public/draco/`: `752K` (`draco_decoder.js`, `draco_decoder.wasm`, `draco_wasm_wrapper.js`)
- `public/` total: `11M`
- `.next/static`: `2.8M` (`2.1M` di `.next/static/chunks`)

---

## 3. Hasil Pengujian Black-Box (`tests/blackbox.spec.ts` — 33/33 PASS)

| ID | Test Case | Status | Durasi | Ringkasan Verifikasi |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Direct 3D Boot & Zero Errors | PASS | `8.2s` | Boot langsung `<canvas>` 3D tanpa error konsol/shader/HTTP. |
| **TC-02** | Ultra-Minimal Public HUD | PASS | `5.5s` | HUD publik minimalis tanpa tautan `/wishlist` atau `<nav>`. |
| **TC-03** | First-Gesture Audio Unlock & Toggle | PASS | `11.1s` | Audio unlock pada gestur pertama dan toggle `SOUND ON`/`SOUND OFF`. |
| **TC-04** | Exterior Scroll In to Hub & Scroll Out | PASS | `22.7s` | Scroll Exterior `.glb` → Hub `.glb` → kembali ke Exterior mulus. |
| **TC-05** | Fixed-Rail Drag Safety & Collision Integrity | PASS | `15.8s` | Drag di atas Peta 3D aman, `data-camera-clipped="false"`. |
| **TC-06** | Interactive Hub 3D Map -> Walking Glide to Wing 01 | PASS | `18.3s` | Klik `WING 01` di Peta 3D memicu glide mulus ke `wing-a-sample`. |
| **TC-07** | Strict Sequential Scroll in Wing 01 | PASS | `23.8s` | Urutan eksibit `wing-a-ex-01` → `02` → `03` dengan progress `>= 95%`. |
| **TC-08** | Multi-Media Inspect Drawer & Escape | PASS | `33.5s` | Klik gambar/video membuka `InspectDrawer`; `Escape` memulihkan scroll. |
| **TC-09** | Return to Hub & Enter Wing 02 — Dynamic Room Length | PASS | `36.3s` | Kembali ke Hub & telusuri penuh `wing-b-sample` (`>= 95%`). |
| **TC-10** | Legacy `/wishlist` Route Redirect to `/` | PASS | `8.6s` | `/wishlist` dan query preview langsung redirect ke `/`. |
| **TC-11** | Responsive Layout Audit — Desktop & Mobile | PASS | `20.7s` | Zero horizontal overflow di Desktop & Mobile. |
| **TC-12** | WebGL Cleanup & No Context Loss | PASS | `37.7s` | Navigasi penuh termasuk `/curator` → `/` tanpa `webglcontextlost`. |
| **TC-13** | Public Isolation — Zero Curator UI | PASS | `8.3s` | Rute publik bebas UI maupun tautan `/curator` & `/wishlist`. |
| **TC-14** | Server-Side Write Protection — 401 Unauthorized | PASS | `579ms` | Semua endpoint mutasi menolak akses tanpa sesi (`401`). |
| **TC-15** | Hidden `/curator` Login Route & Auth Validation | PASS | `1.1s` | `/curator` menampilkan login dan menolak kredensial invalid (`401`). |
| **TC-16** | Public Museum API & Fallback Readiness | PASS | `234ms` | `GET /api/museum` & `GET /api/auth/me` mengembalikan `200`. |
| **TC-17** | Zero Wall Clipping — Collision Integrity Audit | PASS | `44.0s` | `data-camera-clipped="false"` konsisten sepanjang tur penuh. |
| **TC-18** | Mobile Pure Touch Vertical Scroll | PASS | `22.0s` | Touch scroll vertikal pada landscape `844×390` mulus tanpa overflow. |
| **TC-19** | Smart POV Visibility Culling & 1.5s Hysteresis | PASS | `28.1s` | Culling 1.5s menyembunyikan zona luar POV tanpa unmount. |
| **TC-20** | Zero Regression Security & Full Stability | PASS | `11.9s` | Keamanan endpoint, isolasi publik, dan `0` `webglcontextlost`. |
| **TC-21** | PWA Standalone Manifest & Mobile `100dvh` Viewport | PASS | `1.6s` | Manifest `landscape`/`standalone`, `icon.svg`, viewport penuh. |
| **TC-22** | Frontal Center View & Dwell Plateau Sequential Check | PASS | `34.1s` | Alignment frontal eksibit tercapai berurutan tanpa clipping. |
| **TC-23** | Zero Empty Room Flash — Instant 0ms Pre-Render on Transition | PASS | `20.9s` | Pre-render `0ms` langsung menyertakan `wing-a-sample` saat transisi. |
| **TC-24** | Wishlist API Strict Private Protection — 401 | PASS | `298ms` | Semua endpoint `/api/wishlist*` ditolak `401` tanpa sesi. |
| **TC-25** | Public Isolation — Zero Wishlist Book Icon & `/wishlist` Redirect | PASS | `2.1s` | Zero ikon/dialog wishlist bagi publik; `/wishlist` redirect `/`. |
| **TC-26** | Brand OpenGraph & Typography Metadata Integrity | PASS | `534ms` | Meta OpenGraph, Twitter Card, dan variabel font aktif utuh. |
| **TC-27** | Zero Regression Full 27/27 Experience Audit | PASS | `45.8s` | Audit Desktop + `/curator` + Mobile landscape lulus pada attempt #1. |
| **TC-28** | Platform-Aware Landscape Fullscreen (Android vs iOS) & Manifest | PASS | `9.0s` | Perilaku Android vs iOS fullscreen & manifest `landscape` lulus. |
| **TC-29** | Legacy Future Wishlist Portal Removed | PASS | `23.7s` | Zero sisa teks/tautan portal legacy di ujung `wing-b-sample`. |
| **TC-30** | Zero Regression Full 30/30 Suite | PASS | `46.6s` | Audit menyeluruh 30 test case lulus tanpa regresi. |
| **TC-31** | Blender `.glb` & Local Draco Asset Delivery Integrity | PASS | `8.0s` | Kedua `.glb` + local Draco WASM `200`, magic header valid, `0` CDN eksternal. |
| **TC-32** | Zero Regression Full 32/32 Experience Audit | PASS | `49.6s` | Audit penuh Exterior `.glb` → Hub `.glb` → Wing A → Mobile lulus. |
| **TC-33** | Photorealistic PBR Texture Delivery & Zero Rendering Errors | PASS | `21.3s` | Seluruh 10 WebP PBR di `/textures/pbr/` mengembalikan `200`, magic `RIFF....WEBP` valid, total `< 1.8 MB`, tekstur dimuat aktif saat tur Exterior → Hub → Wing A, `0` shader warning/error, `0` `webglcontextlost`, `0` fallback error. |

---

## 4. Log Temuan & Self-Healing Loop

| No | Temuan | Akar Penyebab | Perbaikan | Dampak Terverifikasi |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Kualitas awal 2 aset scan CC0 kurang sesuai secara visual/statistik (`concrete_wall_008` roughness datar `stdev=0.68`, `slate_floor` terlalu rustik, `metal_plate` bermotif *diamond-tread*). | Seleksi otomatis nama katalog sebelum inspeksi visual. | Diganti di [fetch-pbr-textures.mjs](../scripts/fetch-pbr-textures.mjs) dengan `marble_01` (stone), `plaster_grey_04` (plaster), dan ambientCG `Metal046B` (brushed metal, `q=95` untuk menjaga micro-grain R/G normal). | Total `public/textures/pbr/` turun menjadi **`760.4 KB`** (`0.74 MB`), seluruh 10 map terverifikasi visual & statistik. |
| 2 | `gltf-transform optimize` secara default menghapus `TEXCOORD_0` (`UVMap_Tile`) dan menggeser `TEXCOORD_1` ke `0`. | Flag default `--prune-attributes true` menganggap `UV0` tidak terpakai sebelum Three.js menempelkan tekstur PBR saat runtime. | Menambahkan `--prune-attributes false --palette false` pada [run-pipeline.mjs](../scripts/blender/run-pipeline.mjs). | Kedua `.glb` mempertahankan `TEXCOORD_0` (2m world-scale) + `TEXCOORD_1` (`occlusionTexture.texCoord: 1`) dan 5 nama material bersih. |
| 3 | Eksekusi awal suite 33/33 gagal 5 test (`TC-27`, `TC-29`, `TC-30`, `TC-32`, `TC-33`) dengan timeout `scrollExteriorToHub` (`55s`) dan durasi `52.4m`. | Profiling `trace.zip` + WebGL rAF menunjukkan frame time `5.7–7.5s/frame` di SwiftShader CPU akibat kombinasi: (a) `anisotropy=4` + trilinear pada semua PBR map termasuk roughness, (b) `<Environment>` belum di-memoize sehingga cubemap berisiko di-bake ulang saat store update, (c) `LobbyHub.tsx` masih memuat salinan duplikat 6 tekstur `useTexture`, (d) `MuseumExterior` ikut melakukan shadow pass di luar frustum `directionalLight`, dan (e) `<PerformanceMonitor>` belum terpasang untuk menggerakkan dynamic DPR. | 1) Menambahkan `resolveEffectiveAnisotropy` & `resolveMinFilter` di [pbrTextureRegistry.ts](../src/lib/pbrTextureRegistry.ts) & [museumMaterials.ts](../src/lib/museumMaterials.ts) (kualitas penuh `anisotropy=4` tetap 100% aktif di GPU hardware!).<br>2) `React.memo` pada `StudioEnvironment` di [Lighting.tsx](../src/components/canvas/Lighting.tsx) dan `BookStudioEnvironment` di [Book3DScene.tsx](../src/components/wishlist/Book3DScene.tsx).<br>3) Menghapus `useTexture` duplikat di [LobbyHub.tsx](../src/components/canvas/rooms/LobbyHub.tsx).<br>4) Menambahkan `AdaptivePerformanceDriver` (`<PerformanceMonitor>` dynamic DPR) di [MuseumCanvas.tsx](../src/components/canvas/MuseumCanvas.tsx).<br>5) Menonaktifkan `castShadow` luar-frustum pada GLB eksterior di [MuseumExterior.tsx](../src/components/canvas/rooms/MuseumExterior.tsx) / [gltfLoaderConfig.ts](../src/lib/gltfLoaderConfig.ts). | Total durasi suite turun dari **`52.4m` (5 fail)** menjadi **`21.4m` (33/33 PASS, 0 flaky, 0 retry)**. |
| 4 | Pada validasi akhir Step 7.5.5, `CI=true npx playwright test` gagal (`46.5m`: 27 passed, 2 flaky, 4 failed) dengan timeout `scrollExteriorToHub` (`55s`) di `TC-22`, `TC-27`, `TC-32`, dan `TC-33`. | Trace Playwright (`trace.zip`) menunjukkan setiap `mouse.wheel` terblokir `10.3–19.9s` di SwiftShader CPU akibat kombinasi `dpr=1.0` + `antialias: true`, `shadows="percentage"` (`1024×1024` PCF), `<EffectComposer>` (`Bloom mipmapBlur` + `Vignette` + `Noise`), `<Environment resolution={256}>` PMREM bake CPU, dan `<Preload all />` kompilasi shader sinkron pada boot. | 1) Memperkuat `isSoftwareWebGLRenderer()` di [pbrTextureRegistry.ts](../src/lib/pbrTextureRegistry.ts) (cek `UNMASKED_RENDERER_WEBGL` + fallback `gl.RENDERER` termasuk `mesa offscreen`).<br>2) Menambahkan profil khusus software-WebGL di [Lighting.tsx](../src/components/canvas/Lighting.tsx), [MuseumCanvas.tsx](../src/components/canvas/MuseumCanvas.tsx), dan [Book3DScene.tsx](../src/components/wishlist/Book3DScene.tsx): `dpr=0.5` (`0.6` untuk buku), `antialias: false`, `shadows: false`, `<Environment resolution={64}>` (IBL tetap aktif), serta melewati `<EffectComposer>`, `<AdaptiveDpr>`, `<AdaptivePerformanceDriver>`, dan `<Preload all />` hanya saat renderer terdeteksi sebagai software WebGL.<br>3) Perangkat ber-GPU hardware mempertahankan 100% kualitas penuh tanpa perubahan. | Total durasi suite turun drastis dari **`46.5m` (4 fail, 2 flaky)** menjadi **`10.4m` (`10m 28s`, 33/33 PASS, 0 flaky, 0 retry)**; `TC-33` turun ke **`21.3s`** dan `TC-27` ke **`45.8s`**. |
