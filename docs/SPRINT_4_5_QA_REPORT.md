# Laporan QA & Pengujian Black-Box Sprint 4.5 — `our-story`

Dokumen ini merangkum hasil pengujian Black-Box otomatis, verifikasi regresi, temuan *self-healing loop*, serta metrik ukuran bundle produksi Next.js untuk **Sprint 4.5** (Mobile Fullscreen Hybrid, PWA Standalone & Global Editorial Scrollbars; Dead-Center Frontal Exhibit Framing, Dwell Plateau & Adaptive Portrait FOV; serta Instant 0ms Pre-Render on Room Select & Enclosed Connector Corridors). Seluruh **23 test case** lulus penuh (**23/23 PASS**).

---

## 1. Ringkasan Eksekutif

- **Tanggal Verifikasi**: 2026-12-17
- **Status Akhir**: **PASS (23/23 Test Cases)** — durasi total eksekusi `18.8m` (`DATABASE_URL="" npx playwright test --workers=1`, mode sandbox)
- **Lingkungan Uji**:
  - Node.js `v26.2.0` / Next.js `16.5.0` (Turbopack, `npm run start` pada `http://127.0.0.1:3000`)
  - Playwright `@playwright/test` (`chromium`, headless SwiftShader WebGL via `--use-gl=angle --use-angle=swiftshader --enable-webgl --ignore-gpu-blocklist`)
- **Validasi Kualitas Kode (Setelah Edit Terakhir)**:
  - `npm run lint` (`eslint`): **PASS** (`0` error, `0` warning)
  - `npx tsc --noEmit`: **PASS** (`0` error)
  - `DATABASE_URL="" npm run build`: **PASS** (exit code `0`)
  - Runtime hygiene di seluruh 23 test: `0` `console.error`, `0` shader compilation error (`THREE.WebGLProgram`), `0` `pageerror`, `0` HTTP response `>= 400` pada rute publik maupun `/curator` load.

---

## 2. Hasil Pengujian Black-Box (`tests/blackbox.spec.ts`)

| ID | Test Case | Status | Durasi | Ringkasan Verifikasi |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Direct 3D Boot & Zero Errors | PASS | `11.8s` | Rute `/` langsung merender `<canvas>` 3D (dimensi & pixel buffer `> 0`) tanpa penghalang `EntryOverlay`, bebas `"WebGL Context Interrupted"`, `0` runtime/shader/HTTP error. |
| **TC-02** | Ultra-Minimal Public HUD | PASS | `9.3s` | Rute `/` bebas tautan `/wishlist`, bebas elemen `<nav>`, dan tanpa tombol `"RETURN TO HUB"` saat di `exterior`; hanya kontrol audio dan prompt `"SCROLL TO ENTER"` yang tampil. |
| **TC-03** | First-Gesture Audio Unlock & Toggle | PASS | `19.3s` | Interaksi pertama (`wheel` di atas kanvas) memicu auto-unlock audio tanpa error, dan tombol audio beralih bersih `SOUND ON` (`aria-pressed="true"`) ↔ `SOUND OFF` (`aria-pressed="false"`). |
| **TC-04** | Exterior Scroll In to Hub & Scroll Out | PASS | `59.0s` | Scroll ke bawah memindahkan `data-nav-mode` dari `exterior` ke `hub` (menghilangkan `"SCROLL TO ENTER"`), lalu scroll ke atas memulihkan `exterior` dengan `data-exterior-progress <= 0.15`. |
| **TC-05** | Fixed-Rail Drag Safety & Collision Integrity | PASS | `53.5s` | Drag di atas pusat kanvas (di atas Papan Peta 3D) tetap menjaga `data-nav-mode="hub"`, `data-camera-zone="hub"`, `data-camera-clipped="false"`, dan tidak memicu klik masuk ruangan atau `InspectDrawer`. |
| **TC-06** | Interactive Hub 3D Map -> Walking Glide to Wing 01 | PASS | `51.3s` | Klik baris `WING 01` pada `MuseumDirectoryMap` memicu koridor glide (`transitioning` → `room`), `data-active-room="wing-a-sample"`, tombol `"← RETURN TO HUB"`, dan label `"WING 01 — SAMPLE ARCHIVE I"`. |
| **TC-07** | Strict Sequential Scroll in Wing 01 | PASS | `1.3m` | Scroll bertahap `0% -> 100%` di dalam `wing-a-sample` menelusuri eksibit secara berurutan ketat `['wing-a-ex-01', 'wing-a-ex-02', 'wing-a-ex-03']` dengan progressbar mencapai `>= 95%`. |
| **TC-08** | Multi-Media Inspect Drawer & Escape | PASS | `1.5m` | Pembacaan & klik bingkai kiri (`wing-a-ex-01`, `W1-01`, `SLOT 01 — PORTRAIT ARCHIVE`, `IMAGE`) dan bingkai kanan (`wing-a-ex-02`, `W1-02`, `SLOT 02 — MOTION ARCHIVE`, `VIDEO`) membuka `InspectDrawer` yang akurat tanpa kebocoran raycast lintas ruangan; `Escape` memulihkan scroll. |
| **TC-09** | Return to Hub & Enter Wing 02 — Dynamic Room Length | PASS | `1.9m` | Klik `"← RETURN TO HUB"` mengembalikan kamera ke `hub`, dilanjutkan memilih `wing-b-sample` di Peta 3D dan scroll penuh memverifikasi urutan slot `['wing-b-ex-01', 'wing-b-ex-02']` dengan progressbar `>= 95%`. |
| **TC-10** | Legacy `/wishlist` Route Integrity | PASS | `22.3s` | Rute `/wishlist` dan `/wishlist?preview=sample` termuat bersih (`THE FUTURE PAVILION`, `TOTAL 00`, dan 3 kartu preview `WL-001`–`WL-003`), lalu navigasi `"RETURN TO MUSEUM"` kembali ke `/` dengan `<canvas>` aktif. |
| **TC-11** | Responsive Layout Audit — Desktop & Mobile | PASS | `59.2s` | Pada viewport Desktop (`1440x900`) dan Mobile (`390x844`) di state `exterior`, `hub`, serta `/wishlist`, `document.documentElement.scrollWidth <= window.innerWidth` dan kontrol HUD minimal tetap terlihat. |
| **TC-12** | WebGL Cleanup & No Context Loss | PASS | `1.8m` | Perpindahan `Wing 01 -> Hub -> Wing 02 -> /wishlist -> /` serta scroll lanjutan berjalan bersih tanpa `"WebGL Context Interrupted"`, `console.error`, shader error, atau `pageerror`. |
| **TC-13** | Public Isolation — Zero Curator UI | PASS | `14.2s` | Hidrasi awal `/` (`GET /api/museum` & `GET /api/auth/me` keduanya `200`) memastikan tampilan publik bebas tombol `"CURATOR STUDIO"`, bebas `CuratorSidebar`, bebas tautan `/curator`, dan bebas tautan `/wishlist`. |
| **TC-14** | Server-Side Write Protection — 401 Unauthorized | PASS | `888ms` | Permintaan tanpa cookie sesi ke `POST /api/rooms`, `PATCH/DELETE /api/rooms/[id]`, `POST /api/exhibits`, `PATCH/DELETE /api/exhibits/[id]`, dan `POST /api/upload` seluruhnya ditolak dengan HTTP `401`. |
| **TC-15** | Hidden `/curator` Login Route & Auth Validation | PASS | `1.4s` | Rute `/curator` merender `"CURATOR ACCESS"` / `"PRIVATE ARCHIVE MANAGEMENT"` tanpa overflow di Desktop (`1440x900`) dan Mobile (`390x844`); submit kredensial salah menghasilkan `401` + pesan `"Invalid credentials."`. |
| **TC-16** | Public Museum API & Fallback Readiness | PASS | `246ms` | `GET /api/museum` mengembalikan `200` dengan `source` valid dan minimal `2` ruangan sandbox; `GET /api/auth/me` mengembalikan `200` dengan `{ authenticated: false, curator: null }`. |
| **TC-17** | Zero Wall Clipping — Collision Integrity Audit | PASS | `2.5m` | Perjalanan penuh `exterior -> hub -> wing-a-sample (0%->100% + Inspect Drawer) -> hub -> wing-b-sample` memverifikasi `data-camera-zone` berpindah akurat sesuai ruangan dan `data-camera-clipped` selalu `"false"`. |
| **TC-18** | Mobile Pure Touch Vertical Scroll | PASS | `32.9s` | Pada viewport mobile `390x844` (`hasTouch: true`), geser jari vertikal ke atas di `<canvas>` menaikkan `data-exterior-progress` secara nyata (`> initial + 0.08`) dengan `data-camera-clipped="false"` dan tanpa horizontal overflow. |
| **TC-19** | Smart POV Visibility Culling & 1.5s Hysteresis | PASS | `1.2m` | Setelah masuk `wing-a-sample` dan menunggu `2200ms` (melewati hysteresis `1500ms`), `data-visible-zones` memuat `wing-a-sample` sementara `exterior` dan `wing-b-sample` di-cull; kembali ke `hub` memulihkan `hub` di `data-visible-zones`. |
| **TC-20** | Zero Regression Security & Full Stability | PASS | `26.3s` | Verifikasi ulang isolasi publik, penolakan `401` pada seluruh endpoint tulis, scroll kestabilan kanvas, dan `0` event `webglcontextlost` maupun runtime/shader error. |
| **TC-21** | PWA Standalone Manifest & Mobile `100dvh` Viewport | PASS | `6.9s` | `GET /manifest.webmanifest` (`200`, `display: "standalone"`, `short_name: "Our Story"`, `start_url: "/"`) dan `GET /icon.svg` (`200`) terverifikasi; pada viewport mobile `390x844`, kanvas mengisi layar (`boundingBox.height >= 800`) dengan `scrollWidth <= innerWidth`. |
| **TC-22** | Frontal Center View & Dwell Plateau Sequential Check | PASS | `1.7m` | Scroll bertahap di `wing-a-sample` menelusuri `['wing-a-ex-01', 'wing-a-ex-02', 'wing-a-ex-03']` dengan `data-camera-clipped="false"` dan mencapai `data-exhibit-aligned="true"` pada masing-masing zona fokus exhibit (`wing-a-ex-01`, `wing-a-ex-02`, `wing-a-ex-03`). |
| **TC-23** | Zero Empty Room Flash — Instant 0ms Pre-Render on Transition | PASS | `51.3s` | Saat klik `wing-a-sample` di Peta Peta 3D Hub (`navMode === 'transitioning'`), `data-visible-zones` langsung menyertakan `wing-a-sample`, `corridor-wing-a-sample`, dan `hub` pada `0 ms` sebelum kamera tiba di ruangan. |

---

## 3. Daftar Temuan & Perbaikan (*Self-Healing Loop*)

| No | Tahap / Gejala Awal | Akar Penyebab | Perbaikan & Hasil Verifikasi |
| :--- | :--- | :--- | :--- |
| 1 | `npm run lint` gagal di [CameraRig.tsx](../src/components/canvas/CameraRig.tsx) dengan error `react-hooks/immutability` saat memperbarui `camera.fov` langsung di `useEffect` dan `useFrame`. | React Compiler ESLint melarang mutasi properti langsung pada variabel lokal `camera` hasil hook `useThree()`. | Mengekstrak helper modul `syncCameraResponsiveFov` di [CameraRig.tsx](../src/components/canvas/CameraRig.tsx) dan memanggilnya dengan `state.camera` di `useFrame` serta `camera` di `useEffect`. `npm run lint` menjadi `0` error. |
| 2 | Kalibrasi langkah scroll wheel ruangan di [CameraRig.tsx](../src/components/canvas/CameraRig.tsx) pada `ROOM_WHEEL_BASE_STEP = 0.0011` terlalu pendek untuk jumlah langkah gulir baku pada `TC-07` / `TC-09`. | Dengan faktor skala `1 / Math.max(1, room.exhibits.length * 1.9)`, langkah dasar `0.0011` belum cukup menuntaskan rentang `0% -> 100%` dalam 12 langkah wheel (`wing-a-sample`) dan 9 langkah (`wing-b-sample`). | Mengkalibrasi `ROOM_WHEEL_BASE_STEP = 0.00215` di [CameraRig.tsx](../src/components/canvas/CameraRig.tsx) (tetap mempertahankan faktor panjang proporsional exhibit yang santai dan terukur); `TC-07`, `TC-09`, dan `TC-22` seluruhnya lulus. |
| 3 | **Run 1 (`22/23 PASS`)**: `TC-08` gagal membuka `W1-02` dan justru membuka `W2-01` (`wing-b-ex-01`) dari ruang sebelah yang tersembunyi. | `@react-three/fiber` tetap melakukan raycast ke mesh yang berada di dalam `VisibilityZone` berstatus `visible = false` bila tidak dinonaktifkan secara eksplisit, sehingga raycast dari `wing-a-sample` menembus dinding timur ke `W2-01` di `wing-b-sample`. | Menonaktifkan handler pointer saat `!isZoneActive` dan mengganti `raycast` menjadi `NOOP_RAYCAST` pada zona non-aktif di [ExhibitFrame.tsx](../src/components/canvas/rooms/ExhibitFrame.tsx), [MuseumDirectoryMap.tsx](../src/components/canvas/rooms/MuseumDirectoryMap.tsx), [LobbyHub.tsx](../src/components/canvas/rooms/LobbyHub.tsx), dan [DynamicGalleryWing.tsx](../src/components/canvas/rooms/DynamicGalleryWing.tsx). |
| 4 | **Run 2 (`TC-08` targeted)**: Setelah menonaktifkan raycast dengan `isZoneActive ? undefined : NOOP_RAYCAST`, `TC-08` gagal pada `hoverAndClickCanvasPoint` (`Expected: "pointer", Received: "auto"`). | Di `@react-three/fiber`, mengoper `raycast={undefined}` ketika `isZoneActive` berubah dari `false` ke `true` tidak mengembalikan `THREE.Mesh.prototype.raycast`, sehingga mesh pada zona yang awalnya `initialVisible={false}` kehilangan kemampuan raycast secara permanen. | Mengubah toggle menjadi `isZoneActive ? THREE.Mesh.prototype.raycast : NOOP_RAYCAST` dan memasang `NOOP_RAYCAST` pada mesh dekoratif internal di keempat komponen 3D tersebut. Verifikasi terarah `TC-08` lulus (`1.2m`), diikuti verifikasi penuh **23/23 PASS** (`18.8m`). |

---

## 4. Ringkasan Rute Build & Metrik Ukuran Bundle Produksi

### A. Output Production Build (`DATABASE_URL="" npm run build`)
- Rute ter-build:
  - `/` (`Static` — `○`)
  - `/_not-found` (`Static` — `○`)
  - `/manifest.webmanifest` (`Static` — `○`)
  - `/wishlist` (`Static` — `○`)
  - `/curator` (`Partial Prerender` — `◐`)
  - `/api/auth/login`, `/api/auth/logout`, `/api/auth/me` (`Dynamic` — `ƒ`)
  - `/api/museum`, `/api/upload` (`Dynamic` — `ƒ`)
  - `/api/rooms`, `/api/rooms/[id]` (`Dynamic` — `ƒ`)
  - `/api/exhibits`, `/api/exhibits/[id]` (`Dynamic` — `ƒ`)

### B. Metrik Ukuran Bundle & Aset
- Total direktori `.next`: `202M` (termasuk cache inkremental Turbopack)
- Total `.next/static`: `2.5M` (`2.0M` di `.next/static/chunks`)
- 5 chunk terbesar di `.next/static/chunks/`:
  - `1xkrh9v2ww8oy.js`: `903K`
  - `1uuckkrfxez22.js`: `432K`
  - `449oe-w875b9z.js`: `224K`
  - `3kndric6gux4l.js`: `158K`
  - `0cz1d0mv5g_q7.js`: `110K`
- Total `public/`: `5.5M` (`public/textures/`: `3.8M`, `public/audio/`: `1.6M`, `public/fonts/`: `48K`, `public/icon.svg`: `535B`)
