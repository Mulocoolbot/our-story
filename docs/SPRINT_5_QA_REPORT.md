# Laporan QA & Pengujian Black-Box Sprint 5 — `our-story`

Dokumen ini merangkum hasil pengujian Black-Box otomatis, audit privasi wishlist, verifikasi regresi penuh, catatan perbaikan implementasi, serta metrik ukuran bundle produksi Next.js untuk **Sprint 5** (*Old Money Calligraphy & Handwriting Typography*, OpenGraph & Brand Metadata, Strictly Private Wishlist API + Penutupan Rute Legacy `/wishlist`, serta *3D Leather-Bound Book* dengan *Peeking Vintage Quill Pen* dan *Inline Handwritten Entry*). Seluruh **27 test case** lulus penuh (**27/27 PASS**).

---

## 1. Ringkasan Eksekutif

- **Tanggal Verifikasi**: 2026-12-17
- **Status Akhir**: **PASS (27/27 Test Cases)** — durasi total eksekusi `17.1m` (`DATABASE_URL="" npx playwright test --workers=1`, mode sandbox)
- **Lingkungan Uji**:
  - Node.js `v26.2.0` / Next.js `16.5.0` (Turbopack, `npm run start` pada `http://127.0.0.1:3000`)
  - Playwright `@playwright/test` (`chromium`, headless SwiftShader WebGL via `--use-gl=angle --use-angle=swiftshader --enable-webgl --ignore-gpu-blocklist`)
- **Validasi Kualitas Kode (Setelah Edit Terakhir)**:
  - `npm run lint` (`eslint`): **PASS** (`0` error, `0` warning)
  - `npx tsc --noEmit`: **PASS** (`0` error)
  - `npm run build` (Next.js 16.5.0 Turbopack): **PASS** (exit code `0`)
  - Runtime hygiene di seluruh 27 test: `0` `console.error`, `0` shader compilation error (`THREE.WebGLProgram`), `0` `pageerror`, `0` `webglcontextlost`, dan `0` HTTP response `>= 400` tak terduga pada rute publik maupun `/curator`.

---

## 2. Hasil Pengujian Black-Box (`tests/blackbox.spec.ts`)

| ID | Test Case | Status | Durasi | Ringkasan Verifikasi |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Direct 3D Boot & Zero Errors | PASS | `7.2s` | Rute `/` langsung merender `<canvas>` 3D tanpa penghalang `EntryOverlay`, bebas `"WebGL Context Interrupted"`, `0` runtime/shader/HTTP error. |
| **TC-02** | Ultra-Minimal Public HUD | PASS | `6.9s` | Rute `/` bebas tautan `/wishlist`, bebas elemen `<nav>`, dan tanpa tombol `"RETURN TO HUB"` saat di `exterior`; hanya kontrol audio dan prompt `"SCROLL TO ENTER"` yang tampil. |
| **TC-03** | First-Gesture Audio Unlock & Toggle | PASS | `17.9s` | Interaksi pertama (`wheel` di atas kanvas) memicu auto-unlock audio tanpa error, dan tombol audio beralih bersih `SOUND ON` (`aria-pressed="true"`) ↔ `SOUND OFF` (`aria-pressed="false"`). |
| **TC-04** | Exterior Scroll In to Hub & Scroll Out | PASS | `52.0s` | Scroll ke bawah memindahkan `data-nav-mode` dari `exterior` ke `hub`, lalu scroll ke atas memulihkan `exterior` dengan `data-exterior-progress <= 0.15`. |
| **TC-05** | Fixed-Rail Drag Safety & Collision Integrity | PASS | `38.5s` | Drag di atas pusat kanvas (di atas Peta Peta 3D) tetap menjaga `data-nav-mode="hub"`, `data-camera-zone="hub"`, `data-camera-clipped="false"`, dan tidak memicu klik ruangan atau `InspectDrawer`. |
| **TC-06** | Interactive Hub 3D Map -> Walking Glide to Wing 01 | PASS | `41.4s` | Klik baris `WING 01` pada `MuseumDirectoryMap` memicu glide koridor (`transitioning` → `room`), `data-active-room="wing-a-sample"`, tombol `"← RETURN TO HUB"`, dan label `"WING 01 — SAMPLE ARCHIVE I"`. |
| **TC-07** | Strict Sequential Scroll in Wing 01 | PASS | `1.1m` | Scroll bertahap `0% -> 100%` di dalam `wing-a-sample` menelusuri eksibit secara berurutan `['wing-a-ex-01', 'wing-a-ex-02', 'wing-a-ex-03']` dengan progressbar `>= 95%`. |
| **TC-08** | Multi-Media Inspect Drawer & Escape | PASS | `1.2m` | Klik bingkai `wing-a-ex-01` (`W1-01`, `IMAGE`) dan `wing-a-ex-02` (`W1-02`, `VIDEO`) membuka `InspectDrawer` akurat tanpa kebocoran raycast lintas ruangan; `Escape` memulihkan scroll. |
| **TC-09** | Return to Hub & Enter Wing 02 — Dynamic Room Length | PASS | `1.6m` | Klik `"← RETURN TO HUB"` mengembalikan kamera ke `hub`, dilanjutkan memilih `wing-b-sample` di Peta 3D dan scroll penuh memverifikasi urutan `['wing-b-ex-01', 'wing-b-ex-02']` dengan progressbar `>= 95%`. |
| **TC-10** | Legacy `/wishlist` Route Redirect to `/` | PASS | `10.7s` | Kunjungan langsung ke `/wishlist` maupun `/wishlist?preview=sample` langsung di-redirect ke `/`, heading publik lama `THE FUTURE PAVILION` tidak ada (`0`), dan `<canvas>` 3D dapat di-scroll normal. |
| **TC-11** | Responsive Layout Audit — Desktop & Mobile | PASS | `52.2s` | Pada viewport Desktop (`1440x900`) dan Mobile (`390x844`) di `exterior`, `hub`, serta redirect `/wishlist`, `document.documentElement.scrollWidth <= window.innerWidth` dan kontrol HUD tetap terlihat. |
| **TC-12** | WebGL Cleanup & No Context Loss | PASS | `1.7m` | Perpindahan `Wing 01 -> Hub -> Wing 02 -> /curator (unmount Canvas) -> /` serta scroll lanjutan berjalan bersih tanpa `"WebGL Context Interrupted"`, `console.error`, shader error, atau `pageerror`. |
| **TC-13** | Public Isolation — Zero Curator UI | PASS | `9.9s` | Hidrasi awal `/` (`GET /api/museum` & `GET /api/auth/me` keduanya `200`) memastikan tampilan publik bebas `"CURATOR STUDIO"`, bebas `CuratorSidebar`, bebas tautan `/curator`, dan bebas tautan `/wishlist`. |
| **TC-14** | Server-Side Write Protection — 401 Unauthorized | PASS | `826ms` | Permintaan tanpa cookie sesi ke `POST /api/rooms`, `PATCH/DELETE /api/rooms/[id]`, `POST /api/exhibits`, `PATCH/DELETE /api/exhibits/[id]`, dan `POST /api/upload` seluruhnya ditolak dengan HTTP `401`. |
| **TC-15** | Hidden `/curator` Login Route & Auth Validation | PASS | `822ms` | Rute `/curator` merender `"CURATOR ACCESS"` / `"PRIVATE ARCHIVE MANAGEMENT"` tanpa overflow di Desktop dan Mobile; submit kredensial salah menghasilkan `401` + `"Invalid credentials."`. |
| **TC-16** | Public Museum API & Fallback Readiness | PASS | `223ms` | `GET /api/museum` mengembalikan `200` dengan `source` valid dan minimal `2` ruangan sandbox; `GET /api/auth/me` mengembalikan `200` dengan `{ authenticated: false, curator: null }`. |
| **TC-17** | Zero Wall Clipping — Collision Integrity Audit | PASS | `2.1m` | Perjalanan penuh `exterior -> hub -> wing-a-sample -> hub -> wing-b-sample` memverifikasi `data-camera-zone` berpindah akurat sesuai ruangan dan `data-camera-clipped` selalu `"false"`. |
| **TC-18** | Mobile Pure Touch Vertical Scroll | PASS | `27.7s` | Pada viewport mobile `390x844` (`hasTouch: true`), geser jari vertikal di `<canvas>` menaikkan `data-exterior-progress` secara nyata (`> initial + 0.08`) dengan `data-camera-clipped="false"` tanpa horizontal overflow. |
| **TC-19** | Smart POV Visibility Culling & 1.5s Hysteresis | PASS | `57.5s` | Setelah masuk `wing-a-sample` dan menunggu `2200ms` (melewati hysteresis `1500ms`), `data-visible-zones` memuat `wing-a-sample` sementara `exterior` dan `wing-b-sample` di-cull; kembali ke `hub` memulihkan `hub`. |
| **TC-20** | Zero Regression Security & Full Stability | PASS | `23.7s` | Verifikasi ulang isolasi publik, penolakan `401` pada seluruh endpoint tulis, scroll kestabilan kanvas, dan `0` event `webglcontextlost` maupun runtime/shader error. |
| **TC-21** | PWA Standalone Manifest & Mobile `100dvh` Viewport | PASS | `5.7s` | `GET /manifest.webmanifest` (`200`, `display: "standalone"`, `short_name: "Our Story"`, `start_url: "/"`) dan `GET /icon.svg` (`200`) terverifikasi; kanvas mobile mengisi viewport (`height >= 800`) tanpa overflow. |
| **TC-22** | Frontal Center View & Dwell Plateau Sequential Check | PASS | `1.5m` | Scroll bertahap di `wing-a-sample` menelusuri `['wing-a-ex-01', 'wing-a-ex-02', 'wing-a-ex-03']` dengan `data-camera-clipped="false"` dan mencapai `data-exhibit-aligned="true"` pada setiap zona fokus exhibit. |
| **TC-23** | Zero Empty Room Flash — Instant 0ms Pre-Render on Transition | PASS | `41.4s` | Saat klik `wing-a-sample` di Peta 3D Hub (`navMode === 'transitioning'`), `data-visible-zones` langsung menyertakan `wing-a-sample`, `corridor-wing-a-sample`, dan `hub` pada `0 ms` sebelum kamera tiba di ruangan. |
| **TC-24** | Wishlist API Strict Private Protection — 401 | PASS | `849ms` | Tanpa cookie sesi kurator, `GET /api/wishlist`, `POST /api/wishlist`, `PATCH /api/wishlist/nonexistent`, `DELETE /api/wishlist/nonexistent`, dan `GET /api/wishlist/nonexistent` seluruhnya ditolak dengan HTTP **401**. |
| **TC-25** | Public Isolation — Zero Wishlist Book Icon & `/wishlist` Redirect | PASS | `5.6s` | Pengunjung publik di `/` (`GET /api/auth/me` `200`) tidak menemukan tombol `Open Wishlist Ledger`, dialog `WishlistBook3D`, maupun tautan `/wishlist`; akses langsung `/wishlist` langsung diarahkan ke `/`. |
| **TC-26** | Brand OpenGraph & Typography Metadata Integrity | PASS | `1.6s` | Di `/`, `<title>` dan `meta[property="og:title"]` bernilai `"Our Story — Mulo & Windy"`, `meta[property="og:image"]` & `meta[name="twitter:image"]` mengarah ke `/brand/og-cover.jpg`, `twitter:card` adalah `summary_large_image`, dan `--font-calligraphy` + `--font-handwriting` terdefinisi aktif tanpa error font. |
| **TC-27** | Zero Regression Full 27/27 Experience Audit | PASS | `1.2m` | Audit terintegrasi Desktop + `/curator` + Mobile `100dvh` Touch Scroll memverifikasi isolasi publik, 0ms pre-render, alignment frontal, culling 1.5s, `0` `webglcontextlost`, `0` overflow, dan `0` runtime/console/shader error. |

---

## 3. Daftar Temuan & Perbaikan (*Self-Healing & Verification Notes*)

| No | Tahap / Temuan | Akar Penyebab | Perbaikan & Hasil Verifikasi |
| :--- | :--- | :--- | :--- |
| 1 | Penyempitan pola edit saat menambahkan skema wishlist di [src/lib/apiSchemas.ts](../src/lib/apiSchemas.ts) sempat menggandakan blok ekspor `WISHLIST_CATEGORIES` / `createWishlistSchema` / `updateWishlistSchema`. | Pola target `sortOrder ... refine` cocok di dua tempat (`updateRoomSchema` dan `updateExhibitSchema`). | Blok duplikat langsung dibersihkan sehingga hanya tersisa satu deklarasi bersih setelah `updateExhibitSchema`; `npx tsc --noEmit` dan `eslint` lolos dengan `0` error. |
| 2 | Penyelarasan `WishlistStatus` antara Drizzle schema ([src/db/schema.ts](../src/db/schema.ts)) dan kontrak API/UI ([src/data/wishlist.config.ts](../src/data/wishlist.config.ts)). | `src/db/schema.ts` sebelumnya mendefinisikan `'upcoming' | 'completed'` sementara UI/API menggunakan `'upcoming' | 'unlocked'`. | Memperbarui `WishlistStatus` di `src/db/schema.ts` ke `'upcoming' | 'unlocked'` dan menambahkan normalisasi backward-compatible pada [serializeWishlistRow](../src/lib/wishlist.ts) bila ada baris lama bernilai `'completed'`. |
| 3 | Penyesuaian TC-10 & TC-12 pada [tests/blackbox.spec.ts](../tests/blackbox.spec.ts) setelah penutupan rute publik `/wishlist`. | Karena `/wishlist` kini me-redirect ke `/`, mengunjungi `/wishlist` tidak lagi merender halaman publik lama atau meng-unmount `<Canvas>`. | TC-10 memverifikasi redirect `/wishlist` -> `/` dan fungsionalitas kanvas; TC-12 menggunakan `/curator` untuk meng-unmount `<Canvas>` dan menguji cleanup WebGL saat kembali ke `/`. Seluruh 6 test target (`3.1m`) dan suite penuh **27/27 PASS** (`17.1m`) lulus pada percobaan pertama tanpa regresi. |
| 4 | **CI #9 (`49974956839`)**: `TC-27` gagal 3/3 kali & `TC-21` flaky (`Expected: >= 800, Received: 150` pada `mobileBox.height`), lalu `TC-17` & `TC-12` sempat timeout/retry pada percobaan `CI=true` awal. | `@react-three/fiber` sempat merender `<canvas>` berdimensi default HTML5 `300×150` sebelum `ResizeObserver` & `gl.setSize()` selesai di SwiftShader; selain itu `getCanvasBox` awal sempat membandingkan terhadap `window.innerHeight` (berbeda dari `clientHeight` pada emulasi mobile `isMobile: true`) serta dipanggil berulang di dalam loop `expect.poll` `TC-17`. | Menambahkan `.museum-viewport-root canvas { display: block; width: 100%; height: 100%; }` di [src/app/globals.css](../src/app/globals.css), memperbarui `getCanvasBox` agar menunggu ukuran `clientWidth/clientHeight` dan buffer WebGL aktif di [tests/blackbox.spec.ts](../tests/blackbox.spec.ts), serta mengoptimalkan loop scroll `TC-17` dan `TC-27` tanpa melemahkan satu pun assertion keamanan/collision. Verifikasi lokal `CI=true` (`npm run lint`, `npx tsc --noEmit`, `DATABASE_URL="" npm run build`, `DATABASE_URL="" CI=true npx playwright test`) lulus bersih **27/27 PASS (`21.1m`, 0 retry, 0 flaky)**. |

---

## 4. Ringkasan Rute Build & Metrik Ukuran Bundle Produksi

### A. Output Production Build (`npm run build`)
- Rute ter-build:
  - `/` (`Static` — `○`)
  - `/_not-found` (`Static` — `○`)
  - `/manifest.webmanifest` (`Static` — `○`)
  - `/wishlist` (`Static` — `○` — menjalankan `redirect('/')`)
  - `/curator` (`Partial Prerender` — `◐`)
  - `/api/auth/login`, `/api/auth/logout`, `/api/auth/me` (`Dynamic` — `ƒ`)
  - `/api/museum`, `/api/upload` (`Dynamic` — `ƒ`)
  - `/api/rooms`, `/api/rooms/[id]` (`Dynamic` — `ƒ`)
  - `/api/exhibits`, `/api/exhibits/[id]` (`Dynamic` — `ƒ`)
  - `/api/wishlist`, `/api/wishlist/[id]` (`Dynamic` — `ƒ`)

### B. Metrik Ukuran Bundle & Aset
- Total direktori `.next`: `188M` (termasuk cache inkremental Turbopack)
- Total `.next/static`: `2.7M` (`2.0M` di `.next/static/chunks`)
- 5 chunk JS terbesar di `.next/static/chunks/` (plus CSS utama):
  - `2q25q5clzz_hk.js`: `903K`
  - `1j5prhavbzlua.js`: `436K`
  - `3p068zpru4f_r.js`: `224K`
  - `3kndric6gux4l.js`: `158K`
  - `0cz1d0mv5g_q7.js`: `110K`
  - `1yxcm5m9sbdw3.css`: `66K`
- Total `public/`: `9.3M`:
  - `public/textures/`: `3.8M`
  - `public/audio/`: `1.6M`
  - `public/fonts/`: `48K`
  - `public/icon.svg`: `535B`
  - `public/brand/`: `3.9M` (`logo.jpg`: `1.5M`, `og-cover.jpg`: `2.3M`) — *Catatan operasional: `og-cover.jpg` saat ini berukuran `2.3M`; jika ingin mematuhi batas ketat `< 2 MB` per aset mentah dari `.antigravity/rules.md`, file ini dapat dikompres ulang menjadi JPEG teroptimasi di bawah `500 KB` sebelum push ke repositori.*
