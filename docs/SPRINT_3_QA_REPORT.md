# Laporan QA & Pengujian Black-Box Sprint 3 — `our-story`

Dokumen ini merangkum hasil pengujian Black-Box otomatis dan verifikasi keamanan menggunakan Playwright terhadap *production build* lokal Next.js untuk Sprint 3 (Neon Postgres + Drizzle ORM & Idempotent Curator Seeder, Signed 400-Day Sliding Session Auth & Hidden `/curator`, Cloudinary Media Adapter & Protected CRUD APIs, serta Live 3D Data Hydration, Real Image/Video Rendering & Private Curator Sidebar), beserta temuan *self-healing loop* dan metrik ukuran bundle produksi setelah seluruh 16 test case lulus (`16/16 PASS`).

---

## 1. Ringkasan Eksekutif

- **Tanggal Verifikasi**: 2026-12-14
- **Status Akhir**: **PASS (16/16 Test Cases)** — durasi total suite `15.8m` (mode CI tanpa `DATABASE_URL`, fallback sandbox aktif)
- **Lingkungan Uji**:
  - Node.js `v26.2.0` / Next.js `16.5.0` (Turbopack, `npm run start` pada `http://127.0.0.1:3000`)
  - Playwright `@playwright/test` (`chromium`, headless SwiftShader WebGL via `--use-gl=angle --use-angle=swiftshader --enable-webgl --ignore-gpu-blocklist`)
- **Validasi Kualitas Kode**:
  - `npm run lint`: **PASS** (`0` error, `0` warning)
  - `npx tsc --noEmit`: **PASS** (`0` error)
  - `npx drizzle-kit check`: **PASS** (`Everything's fine`)
  - `env -u DATABASE_URL npm run build`: **PASS** (exit code `0`)
  - Runtime hygiene di seluruh 16 test: `0` `console.error`, `0` shader compilation error (`THREE.WebGLProgram`), `0` `pageerror`, `0` HTTP response `>= 400` pada rute publik maupun `/curator` load.

---

## 2. Hasil Pengujian Black-Box & Keamanan (`tests/blackbox.spec.ts`)

| ID | Test Case | Status | Durasi | Ringkasan Verifikasi |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Direct 3D Boot & Zero Errors | PASS | `12.3s` | Rute `/` langsung merender `<canvas>` 3D (dimensi & pixel buffer `> 0`) tanpa penghalang `EntryOverlay`, bebas `"WebGL Context Interrupted"`, `0` runtime/shader/HTTP error. |
| **TC-02** | Ultra-Minimal Public HUD | PASS | `10.2s` | Rute `/` bebas tautan `/wishlist`, bebas elemen `<nav>`, dan tanpa tombol `"RETURN TO HUB"` saat di `exterior`; hanya tombol audio dan prompt `"SCROLL TO ENTER"` yang tampil. |
| **TC-03** | First-Gesture Audio Unlock & Toggle | PASS | `24.6s` | Interaksi pertama (`wheel` di atas kanvas) memicu auto-unlock audio tanpa error, dan tombol audio beralih bersih `SOUND ON` (`aria-pressed="true"`) ↔ `SOUND OFF` (`aria-pressed="false"`). |
| **TC-04** | Exterior Scroll In to Hub & Scroll Out | PASS | `1.5m` | Scroll ke bawah memindahkan `data-nav-mode` dari `exterior` ke `hub` (dan menghilangkan `"SCROLL TO ENTER"`), lalu scroll ke atas memulihkan `exterior` dengan `data-exterior-progress <= 0.15`. |
| **TC-05** | Click & Drag Look-Around Stability | PASS | `1.2m` | Drag horizontal/vertikal `> 6px` di atas pusat kanvas (di atas Papan Peta 3D) tetap menjaga `data-nav-mode="hub"`, tidak memicu klik masuk ruangan atau `InspectDrawer`, dan WebGL tetap sehat. |
| **TC-06** | Interactive Hub 3D Map -> Walking Glide to Wing 01 | PASS | `1.1m` | Klik baris `WING 01` pada `MuseumDirectoryMap` memicu walking glide (`transitioning` → `room`), `data-active-room="wing-a-sample"`, tombol `"← RETURN TO HUB"`, dan label `"WING 01 — SAMPLE ARCHIVE I"`. |
| **TC-07** | Strict Sequential Scroll in Wing 01 | PASS | `1.6m` | Scroll bertahap `0% -> 100%` di dalam `wing-a-sample` menelusuri eksibit secara berurutan ketat `['wing-a-ex-01', 'wing-a-ex-02', 'wing-a-ex-03']` dengan progressbar mencapai `>= 95%`. |
| **TC-08** | Multi-Media Inspect Drawer & Escape | PASS | `2.3m` | Drag look-around ke dinding kiri (`wing-a-ex-01`) dan klik membuka `InspectDrawer` (`W1-01`, `SLOT 01 — PORTRAIT ARCHIVE`, `IMAGE`), `Escape` menutup dan memulihkan scroll; berlanjut ke dinding kanan (`wing-a-ex-02`, `W1-02`, `SLOT 02 — MOTION ARCHIVE`, `VIDEO`), `Escape` menutup dan scroll kembali aktif. |
| **TC-09** | Return to Hub & Enter Wing 02 — Dynamic Room Length | PASS | `2.4m` | Klik `"← RETURN TO HUB"` mengembalikan kamera ke `hub`, dilanjutkan memilih `wing-b-sample` di Peta 3D dan scroll penuh memverifikasi urutan slot `['wing-b-ex-01', 'wing-b-ex-02']` dengan progressbar `>= 95%`. |
| **TC-10** | Legacy `/wishlist` Route Integrity | PASS | `33.7s` | Rute `/wishlist` dan `/wishlist?preview=sample` tetap termuat bersih (`THE FUTURE PAVILION`, `TOTAL 00`, dan 3 kartu preview `WL-001`–`WL-003`), lalu navigasi `"RETURN TO MUSEUM"` kembali ke `/` dengan `<canvas>` dan scroll tetap responsif. |
| **TC-11** | Responsive Layout Audit — Desktop & Mobile | PASS | `1.4m` | Pada viewport Desktop (`1440x900`) dan Mobile (`390x844`) di state `exterior`, `hub`, serta `/wishlist`, `document.documentElement.scrollWidth <= window.innerWidth` dan kontrol minimal HUD tetap terlihat. |
| **TC-12** | WebGL Cleanup & No Context Loss | PASS | `2.5m` | Perpindahan `Wing 01 -> Hub -> Wing 02 -> /wishlist -> /` serta scroll lanjutan berjalan bersih tanpa `"WebGL Context Interrupted"`, `console.error`, shader error, atau `pageerror`. |
| **TC-13** | Public Isolation — Zero Curator UI | PASS | `15.0s` | Hidrasi awal `/` (`GET /api/museum` & `GET /api/auth/me` keduanya `200`) memastikan tampilan publik bebas tombol `"CURATOR STUDIO"`, bebas `CuratorSidebar` (`aside[aria-label="Curator Studio"]`), bebas tautan `/curator`, dan bebas tautan `/wishlist` dengan `0` runtime error. |
| **TC-14** | Server-Side Write Protection — 401 Unauthorized | PASS | `1.3s` | Permintaan tanpa cookie sesi ke `POST /api/rooms`, `PATCH/DELETE /api/rooms/[id]`, `POST /api/exhibits`, `PATCH/DELETE /api/exhibits/[id]`, dan `POST /api/upload` seluruhnya ditolak dengan HTTP `401` (`{ error: 'Unauthorized' }`). |
| **TC-15** | Hidden `/curator` Login Route & Auth Validation | PASS | `2.1s` | Rute `/curator` merender `"CURATOR ACCESS"` / `"PRIVATE ARCHIVE MANAGEMENT"` tanpa overflow di Desktop (`1440x900`) dan Mobile (`390x844`) dengan `0` error; submit kredensial salah menghasilkan `401` + pesan inline `"Invalid credentials."` tanpa crash. |
| **TC-16** | Public Museum API & Fallback Readiness | PASS | `432ms` | `GET /api/museum` mengembalikan `200` dengan `source` valid dan minimal `2` ruangan sandbox terstruktur; `GET /api/auth/me` mengembalikan `200` dengan `{ authenticated: false, curator: null }`. |

---

## 3. Temuan & Perbaikan (Self-Healing Loop)

| No | Gejala Awal (Run 1) | Akar Penyebab | Perbaikan & Hasil Verifikasi |
| :--- | :--- | :--- | :--- |
| 1 | `TC-13` mengalami timeout `60000ms` pada `page.waitForLoadState('networkidle')`. | Halaman `/` terus mengelola siklus frame WebGL / pemuatan aset 3D sehingga kondisi `networkidle` tidak selalu tercapai cepat pada Chromium headless SwiftShader. | Mengganti `networkidle` di [blackbox.spec.ts](../tests/blackbox.spec.ts) dengan penungguan eksplisit respons `GET /api/museum` dan `GET /api/auth/me` (memverifikasi keduanya berstatus `200` sebelum audit isolasi DOM). |
| 2 | `TC-15` gagal pada `expect(page.getByRole('alert')).toBeVisible()` dengan error *strict mode violation* (2 elemen cocok). | Next.js App Router menyertakan `<div role="alert" aria-live="assertive" id="__next-route-announcer__">` di DOM, sehingga selektor generik `getByRole('alert')` bentrok dengan elemen `<p role="alert">Invalid credentials.</p>` milik form login. | Mempersempit selektor di [blackbox.spec.ts](../tests/blackbox.spec.ts) menjadi `page.locator('form p[role="alert"]')` agar tepat memverifikasi banner error form login. Setelah kedua perbaikan, seluruh suite lulus **16/16 PASS** (`0` gagal). |

---

## 4. Ringkasan Rute Build & Ukuran Bundle

### A. Output Production Build (`env -u DATABASE_URL npm run build`)
- Rute ter-build:
  - `/` (`Static` — `○`)
  - `/_not-found` (`Static` — `○`)
  - `/wishlist` (`Static` — `○`)
  - `/curator` (`Partial Prerender` — `◐`, dengan `Suspense` + `cookies()`)
  - `/api/auth/login`, `/api/auth/logout`, `/api/auth/me` (`Dynamic` — `ƒ`)
  - `/api/museum`, `/api/upload` (`Dynamic` — `ƒ`)
  - `/api/rooms`, `/api/rooms/[id]` (`Dynamic` — `ƒ`)
  - `/api/exhibits`, `/api/exhibits/[id]` (`Dynamic` — `ƒ`)

### B. Metrik Ukuran Bundle & Aset
- Total direktori `.next`: `175M` (termasuk cache inkremental Turbopack)
- Total `.next/static`: `2.5M` (`2.0M` di `.next/static/chunks`)
- 5 chunk terbesar di `.next/static/chunks/`:
  - `3e8aqq7bp1xrx.js`: `1.2M` (bundel engine 3D Three.js / R3F / Postprocessing yang dimuat dinamis di klien)
  - `449oe-w875b9z.js`: `224K`
  - `3kndric6gux4l.js`: `158K`
  - `0cz1d0mv5g_q7.js`: `110K`
  - `1qn5zj76vni3e.js`: `51K`
- Total `public/`: `5.5M` (`public/textures/`: `3.8M`, `public/audio/`: `1.6M`, `public/fonts/`: `48K`)

---

## 5. Catatan Cakupan Pengujian
- Pengujian Playwright di atas dijalankan pada mode sandbox/CI (`DATABASE_URL` kosong), sehingga jalur autentikasi kurator sukses (`200` + cookie sliding session), penyimpanan database Neon live, dan upload media ke Cloudinary live tidak dieksekusi di suite CI ini dan siap diuji setelah variabel `.env.local` diisi.
