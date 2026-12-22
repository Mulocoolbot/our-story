# Laporan QA & Rilis Final v1.0 — Sprint 11 (`our-story`)

Dokumen ini merangkum penyelesaian **Sprint 11 — Final Polish & Production Readiness (v1.0)** (Step 11.1–11.4): Editorial Asset Preloader `00% -> 100%`, Zone-Aware Spatial Audio Crossfade & Web Audio Micro-Foley, pembersihan total data dummy produksi beserta *empty-state* Hub dan skrip pembersih DB aman, serta hasil pengujian Black-Box penuh (**38/38 PASS, 0 failed, 0 flaky, 0 retry**).

---

## 1. Ringkasan Eksekutif

- **Tanggal Verifikasi**: 2026-12-22
- **Versi Target**: **v1.0 Production Ready**
- **Status Akhir**: **PASS (38/38 Green — 0 failed, 0 flaky, 0 retry)** — durasi total **`16.0m`** (`CI=true npx playwright test`, `workers=1`, exit code `0`)
- **Lingkungan Uji**:
  - Node.js / Next.js `16.5.0` (Turbopack, `npm run start` pada `http://127.0.0.1:3000`)
  - Playwright `@playwright/test` (`chromium`, headless SwiftShader WebGL2)
  - Isolasi E2E: `webServer.env = { OUR_STORY_E2E_FIXTURE: '1', DATABASE_URL: '' }` sehingga suite lokal dan CI berjalan deterministik tanpa menyentuh Neon Postgres.
- **Validasi Kualitas Kode & Build**:
  - `npm run lint` (`eslint`): **PASS** (`0` error, `0` warning)
  - `npx tsc --noEmit`: **PASS** (`0` error)
  - `npm run build` (Next.js `16.5.0` Turbopack): **PASS** (exit code `0`, `15/15` rute static/dynamic/PPR)
  - `node scripts/clear-dummy-data.mjs` (tanpa `--confirm`): **PASS** (safety guard aktif, menolak eksekusi dengan `exit_code=1` tanpa menyentuh DB)
  - Runtime hygiene di seluruh 38 test: `0` `console.error`, `0` Web Audio exception, `0` WebGL/GLSL shader warning atau error, `0` `pageerror`, `0` `webglcontextlost`, `0` fallback `[GlbErrorBoundary]`, `0` request CDN Draco eksternal, `0` unduhan `/models/wishlist-book-kit.glb` pada kunjungan publik, dan `0` HTTP response `>= 400` tak terduga.

---

## 2. Ringkasan Deliverable Sprint 11

### Step 11.1 — Editorial Asset Preloader (`00% -> 100%`)
- **`src/components/hud/MuseumPreloader.tsx`**:
  - Melacak event pemuatan aset nyata dari `THREE.DefaultLoadingManager` (`onStart`, `onProgress`, `onLoad`, `onError`) sambil mempertahankan dan memulihkan handler sebelumnya secara aman di React Strict Mode.
  - Interpolasi angka halus `00%`–`100%` (`tabular-nums` mono 2 digit) via `requestAnimationFrame` + animasi `scaleX` langsung pada garis *muted brass* (`#A68A64`, `1px × 180px`).
  - Baseline floor halus sebelum loader pertama aktif dan **safety fallback timeout `2600ms`** agar browser cache maupun headless CI tidak pernah macet.
  - Jeda `220ms` di `100%`, dilanjutkan *curtain fade-out* `650ms` (`opacity-0 pointer-events-none`), lalu unmount UI visual dengan sentinel tersembunyi `data-preloader-state="loading" | "done"`.
- **`src/app/page.tsx`**: Memasang `<MuseumPreloader />` pada `z-[90]`, tepat di bawah `<LandscapeLockGuard />` (`z-[100]`).

### Step 11.2 — Zone-Aware Spatial Audio Crossfade & Web Audio Micro-Foley
- **`src/lib/audioManager.ts`**:
  - `setAcousticZone(zone: 'exterior' | 'hub' | 'room')`: filter `BiquadFilterNode` (`lowpass`) + `GainNode` dengan `linearRampToValueAtTime` selama `1.4s`:
    - `'exterior'`: `~680 Hz`, volume `0.72x`
    - `'hub'`: `~16000 Hz`, volume `1.0x`
    - `'room'`: `~4800 Hz`, volume `0.90x`
  - Terintegrasi pada rantai Web Audio `Howler.js` (`Howler.masterGain -> lowpass -> zoneGain -> destination`), fallback volume HTML5, dan fallback synthesizer Web Audio API; seluruh akses Web Audio dibungkus `try/catch` agar bebas uncaught error di headless CI.
  - `playPaperFlipFoley()`: buffer *noise* ter-cache (`145ms`, bandpass sweep `1150 -> 2150 -> 980 Hz`, volume `0.07`, *soft attack & decay*).
  - `playArchitecturalClickFoley()`: sinusoid `340 -> 135 Hz` (`42ms`, lowpass `720 Hz`, volume `0.06`).
- **Wiring Terpadu**:
  - `src/components/canvas/CameraRig.tsx`: menyinkronkan `audioManager.setAcousticZone(...)` pada mount dan setiap perubahan `navigationMode` (`exterior` / `hub` / `room`).
  - `src/components/canvas/rooms/MuseumDirectoryMap.tsx` & `src/components/canvas/rooms/ExhibitFrame.tsx`: memicu `playArchitecturalClickFoley()` saat memilih ruangan atau bingkai (duplikasi `playArtifactClick()` di `DynamicGalleryWing.tsx` dihapus).
  - `src/components/wishlist/Book3DScene.tsx` & `src/components/wishlist/WishlistBookOverlay.tsx`: memicu `playPaperFlipFoley()` tepat saat lembar buku selesai dibalik / *magnetic snap* ke leaf baru, dan `playArchitecturalClickFoley()` saat klik pena quill.

### Step 11.3 — Zero-Dummy Production Readiness, Empty-State Hub & Safe DB Cleaner
- **`src/app/api/museum/route.ts`**: Saat `isDatabaseConfigured()` bernilai `true`, selalu mengembalikan `{ source: 'database', rooms }` murni dari Neon Postgres **termasuk jika kosong (`[]`)** — nol fallback ke `ROOMS_CONFIG`. Tanpa `DATABASE_URL`, hanya mengembalikan `{ source: 'e2e-fixture', rooms: ROOMS_CONFIG }` jika `OUR_STORY_E2E_FIXTURE === '1'`, selain itu `{ source: 'empty', rooms: [] }`.
- **`src/lib/roomLayout.ts`**: Mengekspor `EMPTY_MUSEUM_LAYOUT = computeMuseumLayout([])` (aman tanpa `NaN`, dinding belakang Lobby Hub tertutup penuh via `obstacle-hub-back-wall-0`).
- **`src/store/useMuseumStore.ts`**: Mengubah inisialisasi awal ke `rooms: []`, `layout: EMPTY_MUSEUM_LAYOUT`, `dataSource: 'empty'`, serta menambahkan `isMuseumDataLoaded: boolean` untuk mencegah kilatan data dummy.
- **`src/components/canvas/rooms/MuseumDirectoryMap.tsx`**: Menampilkan state kosong editorial (`"CURATION IN PROGRESS"`, `"NO EXHIBITION WINGS OPEN YET"`, serta catatan mikro `"OPEN CURATOR STUDIO TO CREATE YOUR FIRST WING"` khusus saat `curator !== null`).
- **`src/components/curator/CuratorRoomsTab.tsx` & `CuratorExhibitsTab.tsx`**: Menyelaraskan banner & guard ke `dataSource === 'e2e-fixture'`.
- **`scripts/clear-dummy-data.mjs` + `package.json` (`db:clear-content`)**: Wajib flag `--confirm`, menghapus `exhibits`, `rooms`, dan `wishlist_items` dalam urutan FK-safe, serta **tidak menyentuh tabel `curators`**.

---

## 3. Inventaris Total Aset `.glb` & Tekstur PBR `.webp`

### Model 3D Draco-Compressed (`public/models/*.glb`)

| File | Ukuran (Bytes) | Ukuran (KB) |
| :--- | :---: | :---: |
| `gallery-kit.glb` | `103,420 B` | `101.0 KB` |
| `lobby-hub.glb` | `77,596 B` | `75.8 KB` |
| `museum-exterior.glb` | `81,108 B` | `79.2 KB` |
| `wishlist-book-kit.glb` *(lazy, privat)* | `123,932 B` | `121.0 KB` |
| **TOTAL `public/models/` (4 file)** | **`386,056 B`** | **`377.0 KB (0.37 MB)`** |

### Tekstur PBR Terkompresi (`public/textures/pbr/*.webp`)

| File | Ukuran (Bytes) | Ukuran (KB) |
| :--- | :---: | :---: |
| `brass_normal.webp` | `38,038 B` | `37.1 KB` |
| `brass_roughness.webp` | `20,516 B` | `20.0 KB` |
| `leather_normal.webp` | `46,126 B` | `45.0 KB` |
| `leather_roughness.webp` | `110,612 B` | `108.0 KB` |
| `plaster_albedo.webp` | `139,760 B` | `136.5 KB` |
| `plaster_normal.webp` | `222,810 B` | `217.6 KB` |
| `plaster_roughness.webp` | `126,580 B` | `123.6 KB` |
| `stone_albedo.webp` | `53,228 B` | `52.0 KB` |
| `stone_normal.webp` | `6,668 B` | `6.5 KB` |
| `stone_roughness.webp` | `14,320 B` | `14.0 KB` |
| **TOTAL `public/textures/pbr/` (10 file)** | **`778,658 B`** | **`760.4 KB (0.74 MB)`** |

- **TOTAL GABUNGAN (`.glb` + PBR `.webp`, 14 file)**: **`1,164,714 B` (`1,137.4 KB` / `1.11 MB`)** — seluruh file individual `< 225 KB`, jauh di bawah batas repositori `< 2 MB`.

---

## 4. Verifikasi Zero-Dummy Production Readiness

| Skenario | Nilai `source` | Nilai `rooms` | Status |
| :--- | :---: | :---: | :---: |
| Produksi Vercel / lokal dengan `DATABASE_URL` (DB berisi ruangan) | `'database'` | Data asli Neon Postgres | Terverifikasi di `route.ts` |
| Produksi Vercel / lokal dengan `DATABASE_URL` (DB kosong) | `'database'` | `[]` *(NOL fallback dummy)* | Terverifikasi di `route.ts` + mock `TC-38` |
| Tanpa `DATABASE_URL` dan tanpa flag `OUR_STORY_E2E_FIXTURE` | `'empty'` | `[]` *(NOL fallback dummy)* | Terverifikasi di `route.ts` |
| Playwright E2E (`OUR_STORY_E2E_FIXTURE=1`, `DATABASE_URL=''`) | `'e2e-fixture'` | 2 sayap fixture dari `rooms.config.ts` | Terverifikasi di `TC-16` & `TC-38` |
| State awal store sebelum hidrasi API selesai | `'empty'` | `[]` (`isMuseumDataLoaded: false`) | Terverifikasi di `useMuseumStore.ts` |
| Empty state visual Lobby Hub & Peta 3D | `'database'` / `'empty'` | `[]` (`CURATION IN PROGRESS`) | Terverifikasi di `MuseumDirectoryMap.tsx` + `TC-38` |
| `node scripts/clear-dummy-data.mjs` tanpa `--confirm` | — | Dibatalkan (`exit_code=1`) | Terverifikasi langsung |

---

## 5. Hasil Pengujian Black-Box (`tests/blackbox.spec.ts` — 38/38 PASS)

| ID | Test Case | Status | Durasi | Ringkasan Verifikasi |
| :--- | :--- | :---: | :---: | :--- |
| **TC-01** | Direct 3D Boot & Zero Errors | PASS | `12.3s` | Boot langsung `<canvas>` 3D tanpa error konsol/shader/HTTP. |
| **TC-02** | Ultra-Minimal Public HUD | PASS | `6.8s` | HUD publik minimalis tanpa tautan `/wishlist` atau `<nav>`. |
| **TC-03** | First-Gesture Audio Unlock & Toggle | PASS | `13.2s` | Audio unlock pada gestur pertama dan toggle `SOUND ON`/`SOUND OFF`. |
| **TC-04** | Exterior Scroll In to Hub & Scroll Out | PASS | `35.2s` | Scroll Exterior → Hub → kembali ke Exterior mulus. |
| **TC-05** | Fixed-Rail Drag Safety & Collision Integrity | PASS | `25.1s` | Drag di atas Peta 3D aman, `data-camera-clipped="false"`. |
| **TC-06** | Interactive Hub 3D Map -> Walking Glide to Wing 01 | PASS | `25.8s` | Klik `WING 01` di Peta 3D memicu glide mulus ke `wing-a-sample`. |
| **TC-07** | Strict Sequential Scroll in Wing 01 | PASS | `29.8s` | Urutan eksibit `wing-a-ex-01` → `02` → `03` dengan progress `>= 95%`. |
| **TC-08** | Multi-Media Inspect Drawer & Escape | PASS | `39.0s` | Klik gambar/video membuka `InspectDrawer`; `Escape` memulihkan scroll. |
| **TC-09** | Return to Hub & Enter Wing 02 — Dynamic Room Length | PASS | `49.6s` | Kembali ke Hub & telusuri penuh `wing-b-sample` (`>= 95%`). |
| **TC-10** | Legacy `/wishlist` Route Redirect to `/` | PASS | `12.6s` | `/wishlist` dan query preview langsung redirect ke `/`. |
| **TC-11** | Responsive Layout Audit — Desktop & Mobile | PASS | `36.6s` | Zero horizontal overflow di Desktop & Mobile. |
| **TC-12** | WebGL Cleanup & No Context Loss | PASS | `50.8s` | Navigasi penuh termasuk `/curator` → `/` tanpa `webglcontextlost`. |
| **TC-13** | Public Isolation — Zero Curator UI | PASS | `8.7s` | Rute publik bebas UI maupun tautan `/curator` & `/wishlist`. |
| **TC-14** | Server-Side Write Protection — 401 Unauthorized | PASS | `636ms` | Semua endpoint mutasi menolak akses tanpa sesi (`401`). |
| **TC-15** | Hidden `/curator` Login Route & Auth Validation | PASS | `1.0s` | `/curator` menampilkan login dan menolak kredensial invalid (`401`). |
| **TC-16** | Public Museum API & Fallback Readiness | PASS | `211ms` | `GET /api/museum` mengembalikan `e2e-fixture`/`database` (`200`). |
| **TC-17** | Zero Wall Clipping — Collision Integrity Audit | PASS | `54.9s` | `data-camera-clipped="false"` konsisten sepanjang tur penuh. |
| **TC-18** | Mobile Pure Touch Vertical Scroll | PASS | `26.2s` | Touch scroll vertikal pada landscape `844×390` mulus tanpa overflow. |
| **TC-19** | Smart POV Visibility Culling & 1.5s Hysteresis | PASS | `43.3s` | Culling 1.5s menyembunyikan zona luar POV tanpa unmount. |
| **TC-20** | Zero Regression Security & Full Stability | PASS | `15.9s` | Keamanan endpoint, isolasi publik, dan `0` `webglcontextlost`. |
| **TC-21** | PWA Standalone Manifest & Mobile `100dvh` Viewport | PASS | `1.7s` | Manifest `landscape`/`standalone`, `icon.svg`, viewport penuh. |
| **TC-22** | Frontal Center View & Dwell Plateau Sequential Check | PASS | `38.6s` | Alignment frontal eksibit tercapai berurutan tanpa clipping. |
| **TC-23** | Zero Empty Room Flash — Instant 0ms Pre-Render on Transition | PASS | `24.9s` | Pre-render `0ms` langsung menyertakan `wing-a-sample` saat transisi. |
| **TC-24** | Wishlist API Strict Private Protection — 401 | PASS | `265ms` | Semua endpoint `/api/wishlist*` ditolak `401` tanpa sesi. |
| **TC-25** | Public Isolation — Zero Wishlist Book Icon & `/wishlist` Redirect | PASS | `1.9s` | Zero ikon/dialog wishlist bagi publik; `/wishlist` redirect `/`. |
| **TC-26** | Brand OpenGraph & Typography Metadata Integrity | PASS | `632ms` | Meta OpenGraph, Twitter Card, dan variabel font aktif utuh. |
| **TC-27** | Zero Regression Full 27/27 Experience Audit | PASS | `58.6s` | Audit Desktop + `/curator` + Mobile landscape lulus tanpa regresi. |
| **TC-28** | Platform-Aware Landscape Fullscreen (Android vs iOS) & Manifest | PASS | `12.4s` | Perilaku Android vs iOS fullscreen & manifest `landscape` lulus. |
| **TC-29** | Legacy Future Wishlist Portal Removed | PASS | `32.5s` | Zero sisa teks/tautan portal legacy di ujung `wing-b-sample`. |
| **TC-30** | Zero Regression Full 30/30 Suite | PASS | `52.6s` | Audit menyeluruh 30 test case lulus tanpa regresi. |
| **TC-31** | Blender `.glb` & Local Draco Asset Delivery Integrity | PASS | `7.0s` | `museum-exterior.glb`, `lobby-hub.glb`, + local Draco WASM `200`, `0` CDN eksternal. |
| **TC-32** | Zero Regression Full 32/32 Experience Audit | PASS | `59.5s` | Audit penuh Exterior → Hub → Wing A → Mobile lulus. |
| **TC-33** | Photorealistic PBR Texture Delivery & Zero Rendering Errors | PASS | `23.0s` | Seluruh 10 WebP PBR valid (`760.4 KB`), `0` shader error, `0` `webglcontextlost`. |
| **TC-34** | Motivated Lighting, Wall-Wash & Tyndall Dust Shader Integrity | PASS | `54.8s` | Tur penuh Exterior → Hub → Wing A → Return to Hub → Wing B bebas shader/GL error. |
| **TC-35** | Modular Gallery Kit `.glb` Integrity & Wing Rendering Check | PASS | `37.1s` | `GET /models/gallery-kit.glb` HTTP `200` (`101.0 KB`); tur Wing A ↔ Hub ↔ Wing B bersih. |
| **TC-36** | Blender Wishlist Book `.glb` Integrity & Public Lazy-Isolation | PASS | `14.8s` | `wishlist-book-kit.glb` `200` (`121.0 KB`, `glTF`); tidak diunduh pengunjung publik. |
| **TC-37** | Editorial Preloader `00% -> 100%` & Spatial Audio Transition Stability | PASS | `31.7s` | Preloader selesai (`done`/unmounted), tidak memblokir kanvas, audio unlock & toggle responsif melewati siklus Exterior → Hub → Wing A → Hub tanpa error Web Audio/console. |
| **TC-38** | Zero-Dummy Production Readiness & Empty-State Safety Audit | PASS | `18.5s` | `GET /api/museum` mengembalikan `e2e-fixture` (bukan `sandbox`); mock `{ source: 'database', rooms: [] }` merender Exterior & Lobby Hub kosong tanpa clipping, `console.error`, `pageerror`, maupun `webglcontextlost`. |

---

## 6. Log Temuan & Self-Healing Loop

| No | Tahap | Temuan | Perbaikan | Hasil |
| :---: | :--- | :--- | :--- | :--- |
| 1 | Step 11.3 (`tsc`) | 10 referensi `isSandbox` tersisa di `CuratorExhibitsTab.tsx` (9) dan `CuratorRoomsTab.tsx` (1) setelah rename ke `isFixture`. | Mengganti seluruh referensi tersisa ke `isFixture`. | `lint`, `tsc`, dan `build` lulus (`exit 0`). |
| 2 | Step 11.4 (Konfigurasi E2E) | File `.env.local` lokal memiliki `DATABASE_URL`; tanpa override kosong, server Playwright lokal akan terhubung ke Neon DB alih-alih mode fixture terisolasi. | Menambahkan `DATABASE_URL: ''` di `playwright.config.ts` (`webServer.env`). | Smoke test `4/4 PASS` dan suite penuh `38/38 PASS` pada percobaan pertama (`0` retry). |
| 3 | Step 11.4 (`CI=true npx playwright test`) | Tidak ada test case yang gagal (`0 failed`, `0 flaky`). | Tidak diperlukan iterasi perbaikan tambahan. | **38/38 PASS (`16.0m`)** — Siap rilis v1.0. |

---

## 7. Catatan Pasca-Rilis untuk Pemilik Proyek

- Untuk mengosongkan data uji coba di database Neon Postgres (tanpa menyentuh akun kurator di tabel `curators`), jalankan secara manual:
  ```bash
  npm run db:clear-content -- --confirm
  ```
- Peringatan non-blocking dari `next build`: `metadataBase` belum disetel pada metadata root sehingga Next.js menggunakan `http://localhost:3000` untuk resolusi URL OpenGraph/Twitter; disarankan menambahkan `metadataBase` dengan domain produksi final saat deployment.
