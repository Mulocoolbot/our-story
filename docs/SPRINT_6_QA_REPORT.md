# Laporan QA & Pengujian Black-Box Sprint 6 — `our-story`

Dokumen ini merangkum hasil pengujian Black-Box otomatis, verifikasi *Mobile Fullscreen Landscape Lock*, penghapusan portal legacy *Future Wishlist*, validasi *Physical Multi-Leaf 3D Book* & *Cinematic Focus Zoom-In*, daftar temuan perbaikan, serta metrik ukuran bundle produksi Next.js untuk **Sprint 6**. Seluruh **30 test case** lulus penuh (**30/30 PASS**).

---

## 1. Ringkasan Eksekutif

- **Tanggal Verifikasi**: 2026-12-19
- **Status Akhir**: **PASS (30/30 Test Cases)** — durasi total eksekusi `22.6m` (`DATABASE_URL="" CI=true npx playwright test`, `workers=1`, 0 kegagalan, 0 retry)
- **Lingkungan Uji**:
  - Node.js `v26.2.0` / Next.js `16.5.0` (Turbopack, `npm run start` pada `http://127.0.0.1:3000`)
  - Playwright `@playwright/test` (`chromium`, headless SwiftShader WebGL via `--use-gl=angle --use-angle=swiftshader --enable-webgl --ignore-gpu-blocklist`)
- **Validasi Kualitas Kode (Setelah Edit Terakhir)**:
  - `npm run lint` (`eslint`): **PASS** (`0` error, `0` warning)
  - `npx tsc --noEmit`: **PASS** (`0` error)
  - `DATABASE_URL="" npm run build` (Next.js 16.5.0 Turbopack): **PASS** (exit code `0`)
  - Runtime hygiene di seluruh 30 test: `0` `console.error`, `0` shader compilation error (`THREE.WebGLProgram`), `0` `pageerror`, `0` `webglcontextlost`, dan `0` HTTP response `>= 400` tak terduga pada rute publik maupun `/curator`.

---

## 2. Hasil Pengujian Black-Box (`tests/blackbox.spec.ts`)

| ID | Test Case | Status | Durasi | Ringkasan Verifikasi |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Direct 3D Boot & Zero Errors | PASS | `11.3s` | Rute `/` langsung merender `<canvas>` 3D tanpa penghalang `EntryOverlay`, bebas `"WebGL Context Interrupted"`, `0` runtime/shader/HTTP error. |
| **TC-02** | Ultra-Minimal Public HUD | PASS | `9.0s` | Rute `/` bebas tautan `/wishlist`, bebas elemen `<nav>`, dan tanpa tombol `"RETURN TO HUB"` saat di `exterior`; hanya kontrol audio dan prompt `"SCROLL TO ENTER"` yang tampil. |
| **TC-03** | First-Gesture Audio Unlock & Toggle | PASS | `19.7s` | Interaksi pertama (`wheel` di atas kanvas) memicu auto-unlock audio tanpa error, dan tombol audio beralih bersih `SOUND ON` (`aria-pressed="true"`) ↔ `SOUND OFF` (`aria-pressed="false"`). |
| **TC-04** | Exterior Scroll In to Hub & Scroll Out | PASS | `57.1s` | Scroll ke bawah memindahkan `data-nav-mode` dari `exterior` ke `hub`, lalu scroll ke atas memulihkan `exterior` dengan `data-exterior-progress <= 0.15`. |
| **TC-05** | Fixed-Rail Drag Safety & Collision Integrity | PASS | `41.9s` | Drag di atas pusat kanvas (di atas Peta 3D) tetap menjaga `data-nav-mode="hub"`, `data-camera-zone="hub"`, `data-camera-clipped="false"`, dan tidak memicu klik ruangan atau `InspectDrawer`. |
| **TC-06** | Interactive Hub 3D Map -> Walking Glide to Wing 01 | PASS | `36.7s` | Klik baris `WING 01` pada `MuseumDirectoryMap` memicu glide koridor (`transitioning` → `room`), `data-active-room="wing-a-sample"`, tombol `"← RETURN TO HUB"`, dan label `"WING 01 — SAMPLE ARCHIVE I"`. |
| **TC-07** | Strict Sequential Scroll in Wing 01 | PASS | `1.2m` | Scroll bertahap `0% -> 100%` di dalam `wing-a-sample` menelusuri eksibit secara berurutan `['wing-a-ex-01', 'wing-a-ex-02', 'wing-a-ex-03']` dengan progressbar `>= 95%`. |
| **TC-08** | Multi-Media Inspect Drawer & Escape | PASS | `1.3m` | Klik bingkai `wing-a-ex-01` (`W1-01`, `IMAGE`) dan `wing-a-ex-02` (`W1-02`, `VIDEO`) membuka `InspectDrawer` akurat tanpa kebocoran raycast lintas ruangan; `Escape` memulihkan scroll. |
| **TC-09** | Return to Hub & Enter Wing 02 — Dynamic Room Length | PASS | `1.8m` | Klik `"← RETURN TO HUB"` mengembalikan kamera ke `hub`, dilanjutkan memilih `wing-b-sample` di Peta 3D dan scroll penuh memverifikasi urutan `['wing-b-ex-01', 'wing-b-ex-02']` dengan progressbar `>= 95%`. |
| **TC-10** | Legacy `/wishlist` Route Redirect to `/` | PASS | `21.6s` | Kunjungan langsung ke `/wishlist` maupun `/wishlist?preview=sample` langsung di-redirect ke `/`, heading publik lama `THE FUTURE PAVILION` tidak ada (`0`), dan `<canvas>` 3D dapat di-scroll normal. |
| **TC-11** | Responsive Layout Audit — Desktop & Mobile | PASS | `54.2s` | Pada viewport Desktop (`1440x900`) dan Mobile (`390x844`, non-coarse desktop context) di `exterior`, `hub`, serta redirect `/wishlist`, `document.documentElement.scrollWidth <= window.innerWidth` dan kontrol HUD tetap terlihat. |
| **TC-12** | WebGL Cleanup & No Context Loss | PASS | `1.9m` | Perpindahan `Wing 01 -> Hub -> Wing 02 -> /curator (unmount Canvas) -> /` serta scroll lanjutan berjalan bersih tanpa `"WebGL Context Interrupted"`, `console.error`, shader error, atau `pageerror`. |
| **TC-13** | Public Isolation — Zero Curator UI | PASS | `7.5s` | Hidrasi awal `/` (`GET /api/museum` & `GET /api/auth/me` keduanya `200`) memastikan tampilan publik bebas `"CURATOR STUDIO"`, bebas `CuratorSidebar`, bebas tautan `/curator`, dan bebas tautan `/wishlist`. |
| **TC-14** | Server-Side Write Protection — 401 Unauthorized | PASS | `320ms` | Permintaan tanpa cookie sesi ke `POST /api/rooms`, `PATCH/DELETE /api/rooms/[id]`, `POST /api/exhibits`, `PATCH/DELETE /api/exhibits/[id]`, dan `POST /api/upload` seluruhnya ditolak dengan HTTP `401`. |
| **TC-15** | Hidden `/curator` Login Route & Auth Validation | PASS | `1.1s` | Rute `/curator` merender `"CURATOR ACCESS"` / `"PRIVATE ARCHIVE MANAGEMENT"` tanpa overflow di Desktop dan Mobile; submit kredensial salah menghasilkan `401` + `"Invalid credentials."`. |
| **TC-16** | Public Museum API & Fallback Readiness | PASS | `273ms` | `GET /api/museum` mengembalikan `200` dengan `source` valid dan minimal `2` ruangan sandbox; `GET /api/auth/me` mengembalikan `200` dengan `{ authenticated: false, curator: null }`. |
| **TC-17** | Zero Wall Clipping — Collision Integrity Audit | PASS | `2.2m` | Perjalanan penuh `exterior -> hub -> wing-a-sample -> hub -> wing-b-sample` memverifikasi `data-camera-zone` berpindah akurat sesuai ruangan dan `data-camera-clipped` selalu `"false"`. |
| **TC-18** | Mobile Pure Touch Vertical Scroll | PASS | `44.1s` | Pada viewport mobile **landscape `844x390`** (`hasTouch: true`, `isMobile: true`), `data-landscape-guard="hidden"` dan 3 geser jari vertikal di `<canvas>` menaikkan `data-exterior-progress` (`> initial + 0.08`) dengan `data-camera-clipped="false"` tanpa horizontal overflow. |
| **TC-19** | Smart POV Visibility Culling & 1.5s Hysteresis | PASS | `59.9s` | Setelah masuk `wing-a-sample` dan menunggu `2200ms` (melewati hysteresis `1500ms`), `data-visible-zones` memuat `wing-a-sample` sementara `exterior` dan `wing-b-sample` di-cull; kembali ke `hub` memulihkan `hub`. |
| **TC-20** | Zero Regression Security & Full Stability | PASS | `25.0s` | Verifikasi ulang isolasi publik, penolakan `401` pada seluruh endpoint tulis, scroll kestabilan kanvas, dan `0` event `webglcontextlost` maupun runtime/shader error. |
| **TC-21** | PWA Standalone Manifest & Mobile `100dvh` Viewport | PASS | `6.3s` | `GET /manifest.webmanifest` (`200`, `display: "standalone"`, `orientation: "landscape"`, `short_name: "Our Story"`, `start_url: "/"`) dan `GET /icon.svg` (`200`) terverifikasi; kanvas mobile landscape (`844x390`) mengisi viewport (`width >= 800`, `height >= 370`) dengan `data-landscape-guard="hidden"` tanpa overflow. |
| **TC-22** | Frontal Center View & Dwell Plateau Sequential Check | PASS | `1.5m` | Scroll bertahap di `wing-a-sample` menelusuri `['wing-a-ex-01', 'wing-a-ex-02', 'wing-a-ex-03']` dengan `data-camera-clipped="false"` dan mencapai `data-exhibit-aligned="true"` pada setiap zona fokus exhibit. |
| **TC-23** | Zero Empty Room Flash — Instant 0ms Pre-Render on Transition | PASS | `41.6s` | Saat klik `wing-a-sample` di Peta 3D Hub (`navMode === 'transitioning'`), `data-visible-zones` langsung menyertakan `wing-a-sample`, `corridor-wing-a-sample`, dan `hub` pada `0 ms` sebelum kamera tiba di ruangan. |
| **TC-24** | Wishlist API Strict Private Protection — 401 | PASS | `743ms` | Tanpa cookie sesi kurator, `GET /api/wishlist`, `POST /api/wishlist`, `PATCH /api/wishlist/nonexistent`, `DELETE /api/wishlist/nonexistent`, dan `GET /api/wishlist/nonexistent` seluruhnya ditolak dengan HTTP **401**. |
| **TC-25** | Public Isolation — Zero Wishlist Book Icon & `/wishlist` Redirect | PASS | `9.5s` | Pengunjung publik di `/` (`GET /api/auth/me` `200`) tidak menemukan tombol `Open Wishlist Ledger`, dialog `WishlistBook3D`, maupun tautan `/wishlist`; akses langsung `/wishlist` langsung diarahkan ke `/`. |
| **TC-26** | Brand OpenGraph & Typography Metadata Integrity | PASS | `1.3s` | Di `/`, `<title>` dan `meta[property="og:title"]` bernilai `"Our Story — Mulo & Windy"`, `meta[property="og:image"]` & `meta[name="twitter:image"]` mengarah ke `/brand/og-cover.jpg`, `twitter:card` adalah `summary_large_image`, dan `--font-calligraphy` + `--font-handwriting` terdefinisi aktif tanpa error font. |
| **TC-27** | Zero Regression Full 27/27 Experience Audit | PASS | `1.7m` | Audit terintegrasi Desktop + `/curator` + Mobile Landscape `844x390` (`data-landscape-guard="hidden"`) memverifikasi isolasi publik, 0ms pre-render, alignment frontal, culling 1.5s, `0` `webglcontextlost`, `0` overflow, dan `0` runtime/console/shader error. |
| **TC-28** | Mobile Landscape Lock Guard & Landscape Manifest | PASS | `45.9s` | `GET /manifest.webmanifest` mengembalikan `orientation: "landscape"`; portrait touch (`390x844`) menampilkan `data-landscape-guard="visible"` (`"ROTATE DEVICE TO LANDSCAPE"`, `"OUR STORY IS BEST EXPERIENCED HORIZONTALLY"`, tombol `"ENTER LANDSCAPE FULLSCREEN"`); landscape touch (`844x390`) menyembunyikan guard (`data-landscape-guard="hidden"`) dan touch scroll menggerakkan kamera mulus tanpa overflow. |
| **TC-29** | Legacy Future Wishlist Portal Removed | PASS | `1.1m` | Di `/` maupun saat menelusuri `wing-b-sample` hingga ujung akhir (`progressbar >= 95`), teks `"THE FUTURE WISHLIST"`, `"NEXT PAVILION"`, dan tautan `/wishlist` seluruhnya hilang (`0`), URL tetap `/`, dan `data-camera-clipped="false"`. |
| **TC-30** | Zero Regression Full 30/30 Suite | PASS | `1.6m` | Audit menyeluruh endpoint privat wishlist (`401`), redirect `/wishlist`, isolasi publik, proteksi `webglcontextlost`, culling 1.5s, `/curator`, serta mobile landscape touch scroll lulus bersih tanpa runtime/shader/console error. |

---

## 3. Daftar Temuan & Perbaikan (*Implementation & Verification Notes*)

| No | Tahap / Temuan | Akar Penyebab | Perbaikan & Hasil Verifikasi |
| :--- | :--- | :--- | :--- |
| 1 | Warning ESLint `@typescript-eslint/no-unused-vars` pada `BOOK_COVER_W` di [src/components/wishlist/Book3DScene.tsx](../src/components/wishlist/Book3DScene.tsx) setelah pemindahan offset pusat buku ke `computeBookCenterX` di [src/components/wishlist/BookMesh3D.tsx](../src/components/wishlist/BookMesh3D.tsx). | Konstanta `BOOK_COVER_W` tidak lagi diperlukan di `Book3DScene.tsx` karena pemusatan cover/spread ditangani langsung oleh `BookMesh3D.tsx`. | Import `BOOK_COVER_W` dihapus dari `Book3DScene.tsx`; `npm run lint` dan `npx tsc --noEmit` lulus bersih (`0` error, `0` warning). |
| 2 | Pembaruan viewport mobile pada `TC-18`, `TC-21`, dan `TC-27` di [tests/blackbox.spec.ts](../tests/blackbox.spec.ts) ke orientasi landscape `844x390`. | `LandscapeLockGuard` ([src/components/hud/LandscapeLockGuard.tsx](../src/components/hud/LandscapeLockGuard.tsx)) sengaja memblokir perangkat touch `(pointer: coarse)` pada viewport portrait (`390x844`) dengan overlay `"ROTATE DEVICE TO LANDSCAPE"`. | `TC-18`, `TC-21`, dan `TC-27` disesuaikan untuk menguji kanvas 3D pada viewport mobile landscape `844x390` (`data-landscape-guard="hidden"`), sementara verifikasi overlay portrait `390x844` diuji secara eksplisit pada `TC-28`. |
| 3 | Penyingkiran total portal legacy `/wishlist` pada ruangan terakhir [src/components/canvas/rooms/DynamicGalleryWing.tsx](../src/components/canvas/rooms/DynamicGalleryWing.tsx) dan prop `wishlistPortal` di [src/components/canvas/MuseumCanvas.tsx](../src/components/canvas/MuseumCanvas.tsx). | Portal `"NEXT PAVILION — THE FUTURE WISHLIST"` sebelumnya merender gerbang navigasi `/wishlist` di ujung sayap terakhir. | Diganti dengan komponen `EndOfWingWall` (dinding plaster gelap hangat utuh, pilar sudut, *cove light* lantai & atas, serta plakat berbingkai *muted brass* `"END OF WING · RETURN TO HUB"` yang memanggil `returnToHub()`). `TC-29` memverifikasi `0` sisa teks maupun tautan portal legacy. |
| 4 | Eksekusi Suite Terarah (`6/6 PASS` dalam `6.0m`) & Suite Penuh (`30/30 PASS` dalam `22.6m`) pada mode `CI=true`. | Seluruh fitur Sprint 6 (*Mobile Landscape Lock*, *Dynamic 14-Line Pagination & Per-Page CanvasTexture Cache*, *Physical Multi-Leaf Stack & Recessed Spine*, *Magnetic Slide Gesture*, *Cinematic Focus Zoom-In & Working Zone Blur*, serta *VisualViewport Docking*) diuji terintegrasi. | Seluruh **30/30 test case** lulus pada eksekusi pertama suite penuh tanpa satu pun retry, kegagalan, maupun pelemahan assertion. |

---

## 4. Ringkasan Rute Build & Metrik Ukuran Bundle Produksi

### A. Output Production Build (`DATABASE_URL="" npm run build`)
- Rute ter-build:
  - `/` (`Static` — `○`)
  - `/_not-found` (`Static` — `○`)
  - `/manifest.webmanifest` (`Static` — `○`, `orientation: "landscape"`)
  - `/wishlist` (`Static` — `○` — menjalankan `redirect('/')`)
  - `/curator` (`Partial Prerender` — `◐`)
  - `/api/auth/login`, `/api/auth/logout`, `/api/auth/me` (`Dynamic` — `ƒ`)
  - `/api/museum`, `/api/upload` (`Dynamic` — `ƒ`)
  - `/api/rooms`, `/api/rooms/[id]` (`Dynamic` — `ƒ`)
  - `/api/exhibits`, `/api/exhibits/[id]` (`Dynamic` — `ƒ`)
  - `/api/wishlist`, `/api/wishlist/[id]` (`Dynamic` — `ƒ`)

### B. Metrik Ukuran Bundle & Aset
- Total direktori `.next`: `197M` (termasuk cache inkremental Turbopack)
- Total `.next/static`: `2.7M` (`2.0M` di `.next/static/chunks`)
- Chunk JS/CSS terbesar di `.next/static/chunks/`:
  - `1538exz1ivxob.js`: `530K`
  - `1qop742mkx6sg.js`: `436K`
  - `360a8z_lbsheh.js`: `373K`
  - `3p068zpru4f_r.js`: `224K`
  - `1m5uvb7wdukny.js`: `173K`
  - `0cz1d0mv5g_q7.js`: `110K`
  - `19pmtzi505yey.css`: `51K`
- Total `public/`: `9.3M`:
  - `public/textures/`: `3.8M`
  - `public/audio/`: `1.6M`
  - `public/fonts/`: `48K`
  - `public/icon.svg`: `4.0K` (alokasi disk; ukuran file aktual `535B`)
  - `public/brand/`: `3.9M`
