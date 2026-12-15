# Laporan QA & Pengujian Black-Box Sprint 4 — `our-story`

Dokumen ini merangkum hasil pengujian Black-Box otomatis dan verifikasi keamanan/performa menggunakan Playwright terhadap *production build* lokal Next.js untuk Sprint 4 (Sistem Kolisi Spasial AABB Deterministik, Rel Scroll Tetap Sadar-Topologi & Pure Mobile Touch Scroll, serta POV Frustum + Zone Visibility Culling dengan Hysteresis 1.5 Detik), beserta temuan *self-healing loop* dan metrik ukuran bundle produksi setelah seluruh 20 test case lulus (`20/20 PASS`).

---

## 1. Ringkasan Eksekutif

- **Tanggal Verifikasi**: 2026-12-16
- **Status Akhir**: **PASS (20/20 Test Cases)** — durasi total suite `12.7m` (`--workers=1`, mode sandbox `DATABASE_URL=""`)
- **Lingkungan Uji**:
  - Node.js `v26.2.0` / Next.js `16.5.0` (Turbopack, `npm run start` pada `http://127.0.0.1:3000`)
  - Playwright `@playwright/test` (`chromium`, headless SwiftShader WebGL via `--use-gl=angle --use-angle=swiftshader --enable-webgl --ignore-gpu-blocklist`)
- **Validasi Kualitas Kode**:
  - `npm run lint`: **PASS** (`0` error, `0` warning)
  - `npx tsc --noEmit`: **PASS** (`0` error)
  - `DATABASE_URL="" npm run build`: **PASS** (exit code `0`)
  - Runtime hygiene di seluruh 20 test: `0` `console.error`, `0` shader compilation error (`THREE.WebGLProgram`), `0` `pageerror`, `0` HTTP response `>= 400` pada rute publik maupun `/curator` load.

---

## 2. Hasil Pengujian Black-Box, Kolisi & Visibility (`tests/blackbox.spec.ts`)

| ID | Test Case | Status | Durasi | Ringkasan Verifikasi |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Direct 3D Boot & Zero Errors | PASS | `10.8s` | Rute `/` langsung merender `<canvas>` 3D (dimensi & pixel buffer `> 0`) tanpa penghalang `EntryOverlay`, bebas `"WebGL Context Interrupted"`, `0` runtime/shader/HTTP error. |
| **TC-02** | Ultra-Minimal Public HUD | PASS | `7.8s` | Rute `/` bebas tautan `/wishlist`, bebas elemen `<nav>`, dan tanpa tombol `"RETURN TO HUB"` saat di `exterior`; hanya tombol audio dan prompt `"SCROLL TO ENTER"` yang tampil. |
| **TC-03** | First-Gesture Audio Unlock & Toggle | PASS | `19.6s` | Interaksi pertama (`wheel` di atas kanvas) memicu auto-unlock audio tanpa error, dan tombol audio beralih bersih `SOUND ON` (`aria-pressed="true"`) ↔ `SOUND OFF` (`aria-pressed="false"`). |
| **TC-04** | Exterior Scroll In to Hub & Scroll Out | PASS | `49.4s` | Scroll ke bawah memindahkan `data-nav-mode` dari `exterior` ke `hub` (dan menghilangkan `"SCROLL TO ENTER"`), lalu scroll ke atas memulihkan `exterior` dengan `data-exterior-progress <= 0.15`. |
| **TC-05** | Fixed-Rail Drag Safety & Collision Integrity | PASS | `40.8s` | Drag di atas pusat kanvas (di atas Papan Peta 3D) tetap menjaga `data-nav-mode="hub"`, `data-camera-zone="hub"`, `data-camera-clipped="false"`, tidak memicu klik masuk ruangan atau `InspectDrawer`, dan WebGL tetap sehat. |
| **TC-06** | Interactive Hub 3D Map -> Walking Glide to Wing 01 | PASS | `40.2s` | Klik baris `WING 01` pada `MuseumDirectoryMap` memicu koridor glide (`transitioning` → `room`), `data-active-room="wing-a-sample"`, tombol `"← RETURN TO HUB"`, dan label `"WING 01 — SAMPLE ARCHIVE I"`. |
| **TC-07** | Strict Sequential Scroll in Wing 01 | PASS | `54.5s` | Scroll bertahap `0% -> 100%` di dalam `wing-a-sample` menelusuri eksibit secara berurutan ketat `['wing-a-ex-01', 'wing-a-ex-02', 'wing-a-ex-03']` dengan progressbar mencapai `>= 95%`. |
| **TC-08** | Multi-Media Inspect Drawer & Escape | PASS | `1.1m` | Rel adaptif membidik bingkai kiri (`wing-a-ex-01`, `W1-01`, `SLOT 01 — PORTRAIT ARCHIVE`, `IMAGE`), `Escape` menutup dan memulihkan scroll; berlanjut ke bingkai kanan (`wing-a-ex-02`, `W1-02`, `SLOT 02 — MOTION ARCHIVE`, `VIDEO`), `Escape` menutup dan scroll kembali aktif. |
| **TC-09** | Return to Hub & Enter Wing 02 — Dynamic Room Length | PASS | `1.6m` | Klik `"← RETURN TO HUB"` mengembalikan kamera ke `hub`, dilanjutkan memilih `wing-b-sample` di Peta 3D dan scroll penuh memverifikasi urutan slot `['wing-b-ex-01', 'wing-b-ex-02']` dengan progressbar `>= 95%`. |
| **TC-10** | Legacy `/wishlist` Route Integrity | PASS | `19.0s` | Rute `/wishlist` dan `/wishlist?preview=sample` termuat bersih (`THE FUTURE PAVILION`, `TOTAL 00`, dan 3 kartu preview `WL-001`–`WL-003`), lalu navigasi `"RETURN TO MUSEUM"` kembali ke `/` dengan `<canvas>` dan scroll responsif. |
| **TC-11** | Responsive Layout Audit — Desktop & Mobile | PASS | `50.1s` | Pada viewport Desktop (`1440x900`) dan Mobile (`390x844`) di state `exterior`, `hub`, serta `/wishlist`, `document.documentElement.scrollWidth <= window.innerWidth` dan kontrol minimal HUD tetap terlihat. |
| **TC-12** | WebGL Cleanup & No Context Loss | PASS | `1.4m` | Perpindahan `Wing 01 -> Hub -> Wing 02 -> /wishlist -> /` serta scroll lanjutan berjalan bersih tanpa `"WebGL Context Interrupted"`, `console.error`, shader error, atau `pageerror`. |
| **TC-13** | Public Isolation — Zero Curator UI | PASS | `9.8s` | Hidrasi awal `/` (`GET /api/museum` & `GET /api/auth/me` keduanya `200`) memastikan tampilan publik bebas tombol `"CURATOR STUDIO"`, bebas `CuratorSidebar` (`aside[aria-label="Curator Studio"]`), bebas tautan `/curator`, dan bebas tautan `/wishlist`. |
| **TC-14** | Server-Side Write Protection — 401 Unauthorized | PASS | `788ms` | Permintaan tanpa cookie sesi ke `POST /api/rooms`, `PATCH/DELETE /api/rooms/[id]`, `POST /api/exhibits`, `PATCH/DELETE /api/exhibits/[id]`, dan `POST /api/upload` seluruhnya ditolak dengan HTTP `401` (`{ error: 'Unauthorized' }`). |
| **TC-15** | Hidden `/curator` Login Route & Auth Validation | PASS | `1.3s` | Rute `/curator` merender `"CURATOR ACCESS"` / `"PRIVATE ARCHIVE MANAGEMENT"` tanpa overflow di Desktop (`1440x900`) dan Mobile (`390x844`) dengan `0` error; submit kredensial salah menghasilkan `401` + pesan inline `"Invalid credentials."`. |
| **TC-16** | Public Museum API & Fallback Readiness | PASS | `212ms` | `GET /api/museum` mengembalikan `200` dengan `source` valid dan minimal `2` ruangan sandbox terstruktur; `GET /api/auth/me` mengembalikan `200` dengan `{ authenticated: false, curator: null }`. |
| **TC-17** | Zero Wall Clipping — Collision Integrity Audit | PASS | `1.7m` | Perjalanan penuh `exterior -> hub -> wing-a-sample (scroll 0%->100% + Inspect Drawer W1-03) -> hub -> wing-b-sample` memverifikasi `data-camera-zone` berpindah akurat sesuai ruangan dan `data-camera-clipped` selalu `"false"`. |
| **TC-18** | Mobile Pure Touch Vertical Scroll | PASS | `27.4s` | Pada viewport mobile `390x844` (`hasTouch: true`), geser jari vertikal ke atas di `<canvas>` menaikkan `data-exterior-progress` secara nyata (`> initial + 0.08`) dengan `data-camera-clipped="false"` dan tanpa horizontal overflow. |
| **TC-19** | Smart POV Visibility Culling & 1.5s Hysteresis | PASS | `55.6s` | Setelah masuk `wing-a-sample` dan menunggu `2200ms` (melewati hysteresis `1500ms`), `data-visible-zones` memuat `wing-a-sample` sementara `exterior` dan `wing-b-sample` sudah di-cull; kembali ke `hub` memulihkan `hub` di `data-visible-zones`. |
| **TC-20** | Zero Regression Security & Full Stability | PASS | `20.9s` | Verifikasi ulang isolasi publik, penolakan `401` pada seluruh endpoint tulis, scroll kestabilan kanvas, dan `0` event `webglcontextlost` maupun runtime/shader error. |

---

## 3. Temuan & Perbaikan (Self-Healing Loop)

| No | Gejala Awal | Akar Penyebab | Perbaikan & Hasil Verifikasi |
| :--- | :--- | :--- | :--- |
| 1 | `npm run lint` melaporkan error `react-hooks/immutability` pada `CameraRig.tsx` dan warning `react-hooks/exhaustive-deps` pada `ExhibitFrame.tsx`. | Mutasi inline `gl.domElement.style.touchAction` / `overscrollBehavior` di `useEffect` melanggar rule immutability React 19, dan `cachedImageVersion` menjadi dependency ekstra di `useMemo`. | Memindahkan `touch-none overscroll-none` ke atribut `className` pada `<Canvas>` dan wrapper di [MuseumCanvas.tsx](../src/components/canvas/MuseumCanvas.tsx), menghapus mutasi DOM style di [CameraRig.tsx](../src/components/canvas/CameraRig.tsx), serta menyederhanakan cache elemen gambar di [ExhibitFrame.tsx](../src/components/canvas/rooms/ExhibitFrame.tsx). |
| 2 | `TC-08` (Run 1 & Run 2) dan `TC-17` (Run 1) gagal mengklik bingkai kiri/kanan pada mode rel adaptif (`cursor: "auto"`). | (a) `ROOM_EXHIBIT_INFLUENCE_HALF_SPAN = 2.0` tanpa plateau membuat `yaw` turun terlalu cepat saat kamera mendekati eksibit sehingga bingkai keluar dari tepi viewport sebelum sempat diklik; (b) di `TC-17`, mundur `-180` dari `progress = 100%` masih menempatkan kamera `2.23m` di belakang posisi `wing-a-ex-03`. | Menambahkan zona plateau datar `ROOM_EXHIBIT_PLATEAU_HALF_SPAN = 0.95` dengan `ROOM_EXHIBIT_FOCUS_LEAD_Z = 3.2` dan `ROOM_EXHIBIT_INFLUENCE_HALF_SPAN = 2.2` di [cameraPath.ts](../src/lib/cameraPath.ts) agar bingkai tetap terpusat di tepi nyaman sepanjang `1.9m` zona pandang, serta menyelaraskan titik berhenti scroll pra-klik di [blackbox.spec.ts](../tests/blackbox.spec.ts). Setelah rebuild, seluruh suite lulus **20/20 PASS** (`0` gagal). |

---

## 4. Ringkasan Rute Build & Ukuran Bundle

### A. Output Production Build (`DATABASE_URL="" npm run build`)
- Rute ter-build:
  - `/` (`Static` — `○`)
  - `/_not-found` (`Static` — `○`)
  - `/wishlist` (`Static` — `○`)
  - `/curator` (`Partial Prerender` — `◐`)
  - `/api/auth/login`, `/api/auth/logout`, `/api/auth/me` (`Dynamic` — `ƒ`)
  - `/api/museum`, `/api/upload` (`Dynamic` — `ƒ`)
  - `/api/rooms`, `/api/rooms/[id]` (`Dynamic` — `ƒ`)
  - `/api/exhibits`, `/api/exhibits/[id]` (`Dynamic` — `ƒ`)

### B. Metrik Ukuran Bundle & Aset
- Total direktori `.next`: `196M` (termasuk cache inkremental Turbopack)
- Total `.next/static`: `2.5M` (`2.0M` di `.next/static/chunks`)
- 5 chunk terbesar di `.next/static/chunks/`:
  - `3pwq0mq0nnyy_.js`: `892K`
  - `1ubcj1isvfx_u.js`: `431K`
  - `449oe-w875b9z.js`: `224K`
  - `3kndric6gux4l.js`: `158K`
  - `0cz1d0mv5g_q7.js`: `110K`
- Total `public/`: `5.5M` (`public/textures/`: `3.8M`, `public/audio/`: `1.6M`, `public/fonts/`: `48K`)
