# Laporan QA & Pengujian Black-Box Sprint 8 — `our-story`

Dokumen ini merangkum implementasi **Motivated Architectural Lighting & Atmospheric Shaders** (Step 8.1–8.4): komponen fixture fisik, kalibrasi *Low-Fill Chiaroscuro*, shader *Soft Atmospheric Volumetric Haze* & *Gallery Wall-Wash Scallop*, partikel *Curl-Drift & Light-Volume-Aware Tyndall Dust Motes*, anggaran lampu/partikel per zona, serta hasil pengujian Black-Box otomatis penuh (**34/34 PASS, 0 flaky, 0 retry**).

---

## 1. Ringkasan Eksekutif

- **Tanggal Verifikasi**: 2026-12-21
- **Status Akhir**: **PASS (34/34 Green — 0 failed, 0 flaky, 0 retry)** — durasi total **`11.6m`** (`11m 40s`, `CI=true npx playwright test`, `workers=1`, exit code `0`)
- **Lingkungan Uji**:
  - Node.js / Next.js `16.5.0` (Turbopack, `npm run start` pada `http://127.0.0.1:3000`)
  - Playwright `@playwright/test` (`chromium`, headless SwiftShader WebGL2)
- **Validasi Kualitas Kode & Shader**:
  - `npm run lint` (`eslint`): **PASS** (`0` error, `0` warning)
  - `npx tsc --noEmit`: **PASS** (`0` error)
  - `npm run build` (Next.js 16.5.0 Turbopack): **PASS** (exit code `0`, `15/15` rute)
  - Kompilasi & link GLSL headless WebGL2 (SwiftShader): **PASS** untuk seluruh shader baru (`VolumetricLightShaft`, `GalleryWallWash:scallop`, `GalleryWallWash:floor-pool`, `DustMotes`) dengan log kosong.
  - Runtime hygiene di seluruh 34 test: `0` `console.error`, `0` WebGL/GLSL shader warning atau error, `0` `pageerror`, `0` `webglcontextlost`, `0` fallback `[GlbErrorBoundary]`, dan `0` HTTP response `>= 400` tak terduga.

---

## 2. Ringkasan Peningkatan Pencahayaan Fisik & Shader (Step 8.1–8.4)

### A. Fixture Fisik — `src/components/canvas/fixtures/LightFixtures.tsx`
- Seluruh mesh menggunakan `raycast={NOOP_RAYCAST}`, `castShadow={false}`, `receiveShadow={false}`, material *brushed brass* (shared base PBR maps tanpa clone/dispose tekstur global) + *matte charcoal*, dan pasangan material lensa immutable `{ lit, unlit }` (`toneMapped: false` untuk memicu Bloom halus).
- **`RecessedFloorUplight`**: bingkai *muted brass* & *matte charcoal* (varian `'round'` dan `'square'`), lensa `#FFF0D6` (`emissiveIntensity: 2.6`), dan `pointLight` jarak pendek `[0, 0.18, 0]` (`decay={2}`, `distance={7.5}`, `#F3D6AE`).
- **`SkylightDiffuserPanel`**: panel kaca *frosted* tipis `#F6E7CE` (`emissiveIntensity: 1.55`) berbingkai *muted brass* dengan kisi *mullion* 3×3 opsional.
- **`MonumentRailLight`**: lengan kantilever & kap *muted brass* di atas `MuseumDirectoryMap` dengan strip LED tersembunyi menghadap ke bawah serta `pointLight` jarak pendek (`distance={4.5}`, `decay={2}`).
- **`CeilingTrackSpotlight`**: rel plafon, batang penyangga, kepala silinder *matte charcoal* berbingkai *muted brass*, dan orientasi kepala otomatis via `Matrix4.lookAt` sehingga moncong (`+Z`) membidik tepat ke `targetPosition`.

### B. Kalibrasi *Low-Fill Chiaroscuro* — `src/components/canvas/Lighting.tsx`
- Background & `fogExp2`: `#0A0908` dengan density `0.024`.
- Unmotivated fill diturunkan tegas: `<ambientLight intensity={0.07} color="#CFC4B4" />` dan `<hemisphereLight args={['#EEDCC2', '#0D0C0B', 0.11]} />`.
- `<Environment resolution={isSoftwareRenderer ? 64 : 256} frames={1} environmentIntensity={0.48}>` menjaga kilau *specular* kuningan & batu tanpa mengangkat area gelap menjadi abu-abu.
- **Hero Shadow-Casting Light** tunggal berupa `<spotLight>` terarah dari bibir bukaan *skylight* Lobby Hub (`y = 6.32`, `z = -2.5`, `castShadow={!isSoftwareRenderer}`, `shadow-mapSize={[1024, 1024]}`, `shadow-bias={-0.0004}`, `shadow-normalBias={0.025}`, `shadow-radius={4}`, `angle={0.98}`, `penumbra={0.52}`) menghasilkan bayangan jatuh lembut dari Papan Peta 3D dan kedua bangku batu di lantai travertine.
- Loop `pointLight` bay redundan telah dihapus dari `Lighting.tsx` dan dipindahkan ke masing-masing `ExhibitFrame.tsx`.

### C. Atmospheric Volumetric Haze, Wall-Wash Scallop & Tyndall Dust Shaders
- **`src/components/canvas/shaders/VolumetricLightShaft.tsx`**: preset `'skylight'`, `'uplight'`, dan `'spotlight'`; Fresnel edge fade `pow(ndotv, 2.6)`, vertical/tip fade `smoothstep(0.0, 0.14, axialT) * pow(1.0 - axialT, 1.85)`, tileable value noise 2 lapis bebas sambungan (`uTime * 0.08`), dan gradien tungsten `#FFF2DC` → `#CFA063`.
- **`src/components/canvas/shaders/GalleryWallWash.tsx`**: `variant="scallop"` (kurva parabola *track spotlight* pada dinding plaster) dan `variant="floor-pool"` (SDF *rounded box* `'rect' | 'oval'` di lantai travertine), keduanya menggunakan `polygonOffset`, `depthWrite={false}`, `AdditiveBlending`, dan otomatis mati (`opacity = 0`, `visible = false`) saat `!useZoneActive()`.
- **`src/components/canvas/shaders/DustMotes.tsx`**: drift sinusoidal multi-sumbu lembut, *camera near-field bokeh* (`camDist < 1.2`), distribusi ukuran mikro (`0.4–0.9` ~78%, `1.0–1.6` ~22%), radial Gaussian `exp(-distSq * vSoftness)`, serta **Tyndall effect** berbasis hingga 6 `lightVolumes` per zona (`0.03` di luar cahaya → `0.55–0.85` disertai *micro-glint* di dalam berkas cahaya).

---

## 3. Anggaran Lampu & Partikel per Zona

Semua efek visual (`pointLight` intensity, `VolumetricLightShaft`, `GalleryWallWash`, `DustMotes`) otomatis dimatikan/di-skip (`0%` `useFrame` cost & `intensity = 0`) saat `!useZoneActive()`.

| Zona | Komponen Cahaya Fisik | Dynamic Lights | Shadow Cast | Volumetric Shafts | Wall-Wash / Floor-Pool | Tyndall Dust Motes | `lightVolumes` Uniform |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Global (`Lighting.tsx`)** | Ambient + Hemisphere + Studio IBL + Hub Skylight Hero Spot | 1 `ambient` + 1 `hemi` + 1 `spotLight` | **1** (Hub Skylight saja) | — | — | — | — |
| **Exterior (`MuseumExterior.tsx`)** | 4× `RecessedFloorUplight` (`square`) + 1 Portal Spill `pointLight` | 5 `pointLight` (`decay={2}`) | 0 | 4× `'uplight'` | — | **110** | **5** (4 pilar + 1 gerbang) |
| **Lobby Hub (`LobbyHub.tsx`)** | 1× `SkylightDiffuserPanel` + 1× `MonumentRailLight` (`emitLight`) | 1 `pointLight` (`distance={4.5}`, `decay={2}`) | 0 | 1× `'skylight'` | 1× `'floor-pool'` (`rect`) | **130** | **2** (skylight + peta 3D) |
| **Gallery Wing (`DynamicGalleryWing.tsx` + `ExhibitFrame.tsx`)** | Per bay: 1× `CeilingTrackSpotlight` + 1 motivated `pointLight` (`distance={6.2}`, `decay={2}`) | 1 `pointLight` per exhibit bay (+1 pada `EndOfWingWall`) | 0 | 1× `'spotlight'` per bay | 1× `'scallop'` + 1× `'floor-pool'` (`oval`) per bay | **110** per wing | maks. **6** bay pertama |

*Catatan batas jumlah partikel*: `DustMotes` membatasi keras `count` pada rentang `90–140` partikel per zona dan maksimal `6` `lightVolumes` per shader.

---

## 4. Hasil Pengujian Black-Box (`tests/blackbox.spec.ts` — 34/34 PASS)

| ID | Test Case | Status | Durasi | Ringkasan Verifikasi |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Direct 3D Boot & Zero Errors | PASS | `7.4s` | Boot langsung `<canvas>` 3D tanpa error konsol/shader/HTTP. |
| **TC-02** | Ultra-Minimal Public HUD | PASS | `5.2s` | HUD publik minimalis tanpa tautan `/wishlist` atau `<nav>`. |
| **TC-03** | First-Gesture Audio Unlock & Toggle | PASS | `10.2s` | Audio unlock pada gestur pertama dan toggle `SOUND ON`/`SOUND OFF`. |
| **TC-04** | Exterior Scroll In to Hub & Scroll Out | PASS | `25.5s` | Scroll Exterior → Hub → kembali ke Exterior mulus. |
| **TC-05** | Fixed-Rail Drag Safety & Collision Integrity | PASS | `16.6s` | Drag di atas Peta 3D aman, `data-camera-clipped="false"`. |
| **TC-06** | Interactive Hub 3D Map -> Walking Glide to Wing 01 | PASS | `18.7s` | Klik `WING 01` di Peta 3D memicu glide mulus ke `wing-a-sample`. |
| **TC-07** | Strict Sequential Scroll in Wing 01 | PASS | `26.3s` | Urutan eksibit `wing-a-ex-01` → `02` → `03` dengan progress `>= 95%`. |
| **TC-08** | Multi-Media Inspect Drawer & Escape | PASS | `31.1s` | Klik gambar/video membuka `InspectDrawer`; `Escape` memulihkan scroll. |
| **TC-09** | Return to Hub & Enter Wing 02 — Dynamic Room Length | PASS | `36.3s` | Kembali ke Hub & telusuri penuh `wing-b-sample` (`>= 95%`). |
| **TC-10** | Legacy `/wishlist` Route Redirect to `/` | PASS | `7.6s` | `/wishlist` dan query preview langsung redirect ke `/`. |
| **TC-11** | Responsive Layout Audit — Desktop & Mobile | PASS | `25.7s` | Zero horizontal overflow di Desktop & Mobile. |
| **TC-12** | WebGL Cleanup & No Context Loss | PASS | `41.4s` | Navigasi penuh termasuk `/curator` → `/` tanpa `webglcontextlost`. |
| **TC-13** | Public Isolation — Zero Curator UI | PASS | `8.5s` | Rute publik bebas UI maupun tautan `/curator` & `/wishlist`. |
| **TC-14** | Server-Side Write Protection — 401 Unauthorized | PASS | `571ms` | Semua endpoint mutasi menolak akses tanpa sesi (`401`). |
| **TC-15** | Hidden `/curator` Login Route & Auth Validation | PASS | `999ms` | `/curator` menampilkan login dan menolak kredensial invalid (`401`). |
| **TC-16** | Public Museum API & Fallback Readiness | PASS | `217ms` | `GET /api/museum` & `GET /api/auth/me` mengembalikan `200`. |
| **TC-17** | Zero Wall Clipping — Collision Integrity Audit | PASS | `39.9s` | `data-camera-clipped="false"` konsisten sepanjang tur penuh. |
| **TC-18** | Mobile Pure Touch Vertical Scroll | PASS | `21.7s` | Touch scroll vertikal pada landscape `844×390` mulus tanpa overflow. |
| **TC-19** | Smart POV Visibility Culling & 1.5s Hysteresis | PASS | `24.6s` | Culling 1.5s menyembunyikan zona luar POV tanpa unmount. |
| **TC-20** | Zero Regression Security & Full Stability | PASS | `11.2s` | Keamanan endpoint, isolasi publik, dan `0` `webglcontextlost`. |
| **TC-21** | PWA Standalone Manifest & Mobile `100dvh` Viewport | PASS | `1.4s` | Manifest `landscape`/`standalone`, `icon.svg`, viewport penuh. |
| **TC-22** | Frontal Center View & Dwell Plateau Sequential Check | PASS | `29.2s` | Alignment frontal eksibit tercapai berurutan tanpa clipping. |
| **TC-23** | Zero Empty Room Flash — Instant 0ms Pre-Render on Transition | PASS | `17.9s` | Pre-render `0ms` langsung menyertakan `wing-a-sample` saat transisi. |
| **TC-24** | Wishlist API Strict Private Protection — 401 | PASS | `279ms` | Semua endpoint `/api/wishlist*` ditolak `401` tanpa sesi. |
| **TC-25** | Public Isolation — Zero Wishlist Book Icon & `/wishlist` Redirect | PASS | `2.1s` | Zero ikon/dialog wishlist bagi publik; `/wishlist` redirect `/`. |
| **TC-26** | Brand OpenGraph & Typography Metadata Integrity | PASS | `490ms` | Meta OpenGraph, Twitter Card, dan variabel font aktif utuh. |
| **TC-27** | Zero Regression Full 27/27 Experience Audit | PASS | `51.9s` | Audit Desktop + `/curator` + Mobile landscape lulus tanpa regresi. |
| **TC-28** | Platform-Aware Landscape Fullscreen (Android vs iOS) & Manifest | PASS | `10.4s` | Perilaku Android vs iOS fullscreen & manifest `landscape` lulus. |
| **TC-29** | Legacy Future Wishlist Portal Removed | PASS | `35.3s` | Zero sisa teks/tautan portal legacy di ujung `wing-b-sample`. |
| **TC-30** | Zero Regression Full 30/30 Suite | PASS | `48.9s` | Audit menyeluruh 30 test case lulus tanpa regresi. |
| **TC-31** | Blender `.glb` & Local Draco Asset Delivery Integrity | PASS | `8.5s` | Kedua `.glb` + local Draco WASM `200`, magic header valid, `0` CDN eksternal. |
| **TC-32** | Zero Regression Full 32/32 Experience Audit | PASS | `1.2m` | Audit penuh Exterior → Hub → Wing A → Mobile lulus. |
| **TC-33** | Photorealistic PBR Texture Delivery & Zero Rendering Errors | PASS | `19.1s` | Seluruh 10 WebP PBR valid (`< 1.8 MB`), `0` shader error, `0` `webglcontextlost`. |
| **TC-34** | Motivated Lighting, Wall-Wash & Tyndall Dust Shader Integrity | PASS | `38.7s` | Tur penuh Exterior → Hub → Wing A (frontal aligned) → Return to Hub → Wing B: `0` shader error/warning (`THREE.WebGLProgram`/`Shader Error`/`WebGL: INVALID_`/`GL_INVALID_`), `0` `console.error`, `0` `pageerror`, `0` `webglcontextlost`, `0` `[GlbErrorBoundary]` fallback, `0` HTTP `>= 400`. |

---

## 5. Log Temuan & Self-Healing Loop

| No | Tahap | Temuan | Perbaikan | Hasil |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Step 8.1 (`eslint`) | `react-hooks/immutability` pada `useEmissiveLensMaterial` di [LightFixtures.tsx](../src/components/canvas/fixtures/LightFixtures.tsx) + 7 warning `react-hooks/exhaustive-deps` pada `headQuaternion`. | Refactor ke pasangan material immutable `{ lit, unlit }` (tanpa mutasi di `useEffect`) dan destrukturisasi `position`/`targetPosition`. | `npx tsc --noEmit` & `npm run lint` bersih (`0` error, `0` warning). |
| 2 | Step 8.5 (`Playwright 34/34`) | Tidak ada kegagalan pada suite Black-Box (`TC-34` lulus di percobaan pertama `42.6s` pada targeted run, dan seluruh suite `34/34` lulus di percobaan pertama dalam `11.6m`). | Tidak diperlukan perubahan tambahan pada kode sumber aplikasi. | **34/34 PASS (0 failed, 0 flaky, 0 retry)**. |
