# Laporan QA & Pengujian Black-Box Sprint 2 — `our-story`

Dokumen ini merangkum hasil pengujian Black-Box otomatis menggunakan Playwright terhadap *production build* lokal Next.js untuk Sprint 2 (Zero-Warning Node 24 CI & Playwright Caching, Navigation State Machine & Multi-Wing Spatial Layout, 3D Exterior Facade, Lobby Hub & Diegetic 3D Directory Map, Arc-Length Camera & Click-Drag Look-Around, serta Ultra-Minimal Public HUD & First-Gesture Audio), beserta temuan *self-healing fix loop* dan ukuran bundle produksi setelah seluruh 12 test case lulus (`12/12 PASS`).

---

## 1. Ringkasan Eksekutif

- **Tanggal Verifikasi**: 2026-12-07
- **Status Akhir**: **PASS (12/12 Test Cases)** — durasi total suite `10.7m`
- **Lingkungan Uji**:
  - Node.js `v26.2.0` / Next.js `16.5.0` (Turbopack, `npm run start` pada `http://127.0.0.1:3000`)
  - Playwright `@playwright/test` (`chromium`, headless SwiftShader WebGL via `--use-gl=angle --use-angle=swiftshader --enable-webgl --ignore-gpu-blocklist`)
- **Validasi Kualitas Kode**:
  - `npm run lint`: **PASS** (`0` error, `0` warning)
  - `npx tsc --noEmit`: **PASS** (`0` error)
  - `npm run build`: **PASS** (static prerender `/`, `/_not-found`, dan `/wishlist`)
  - Runtime hygiene di seluruh 12 test: `0` `console.error`, `0` shader compilation error (`THREE.WebGLProgram`), `0` `pageerror`, `0` HTTP response `>= 400`.

---

## 2. Hasil Pengujian Black-Box (`tests/blackbox.spec.ts`)

| ID | Test Case | Status | Durasi | Ringkasan Verifikasi |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Direct 3D Boot & Zero Errors | PASS | `9.3s` | Rute `/` langsung merender `<canvas>` 3D (dimensi & pixel buffer `> 0`) tanpa penghalang `EntryOverlay`, bebas `"WebGL Context Interrupted"`, `0` runtime/shader/HTTP error. |
| **TC-02** | Ultra-Minimal Public HUD | PASS | `10.4s` | Rute `/` bebas tautan `/wishlist`, bebas elemen `<nav>`/sidebar, dan tanpa tombol `"RETURN TO HUB"` saat di `exterior`; hanya tombol audio dan prompt `"SCROLL TO ENTER"` yang tampil. |
| **TC-03** | First-Gesture Audio Unlock & Toggle | PASS | `19.0s` | Interaksi pertama (`wheel` di atas kanvas) memicu auto-unlock audio tanpa error, dan tombol audio beralih bersih `SOUND ON` (`aria-pressed="true"`) ↔ `SOUND OFF` (`aria-pressed="false"`). |
| **TC-04** | Exterior Scroll In to Hub & Scroll Out | PASS | `1.2m` | Scroll ke bawah memindahkan `data-nav-mode` dari `exterior` ke `hub` (dan menghilangkan `"SCROLL TO ENTER"`), lalu scroll ke atas memulihkan `exterior` dengan `data-exterior-progress <= 0.15`. |
| **TC-05** | Click & Drag Look-Around Stability | PASS | `41.5s` | Drag horizontal/vertikal `> 6px` di atas pusat kanvas (di atas Papan Peta 3D) tetap menjaga `data-nav-mode="hub"`, tidak memicu klik masuk ruangan atau `InspectDrawer`, dan WebGL tetap sehat. |
| **TC-06** | Interactive Hub 3D Map -> Walking Glide to Wing 01 | PASS | `46.7s` | Klik baris `WING 01` pada `MuseumDirectoryMap` memicu walking glide (`transitioning` → `room`), `data-active-room="wing-a-sample"`, tombol `"← RETURN TO HUB"`, dan label `"WING 01 — SAMPLE ARCHIVE I"`. |
| **TC-07** | Strict Sequential Scroll in Wing 01 | PASS | `1.1m` | Scroll bertahap `0% -> 100%` di dalam `wing-a-sample` menelusuri eksibit secara berurutan ketat `['wing-a-ex-01', 'wing-a-ex-02', 'wing-a-ex-03']` dengan progressbar mencapai `>= 95%`. |
| **TC-08** | Multi-Media Inspect Drawer & Escape | PASS | `1.5m` | Drag look-around ke dinding kiri (`wing-a-ex-01`) dan klik membuka `InspectDrawer` (`W1-01`, `SLOT 01 — PORTRAIT ARCHIVE`, `IMAGE`), `Escape` menutup dan memulihkan scroll; berlanjut ke dinding kanan (`wing-a-ex-02`, `W1-02`, `SLOT 02 — MOTION ARCHIVE`, `VIDEO`), `Escape` menutup dan scroll kembali aktif. |
| **TC-09** | Return to Hub & Enter Wing 02 — Dynamic Room Length | PASS | `1.7m` | Klik `"← RETURN TO HUB"` mengembalikan kamera ke `hub`, dilanjutkan memilih `wing-b-sample` di Peta 3D dan scroll penuh memverifikasi urutan slot `['wing-b-ex-01', 'wing-b-ex-02']` dengan progressbar `>= 95%`. |
| **TC-10** | Legacy `/wishlist` Route Integrity | PASS | `22.7s` | Rute `/wishlist` dan `/wishlist?preview=sample` tetap termuat bersih (`THE FUTURE PAVILION`, `TOTAL 00`, dan 3 kartu preview `WL-001`–`WL-003`), lalu navigasi `"RETURN TO MUSEUM"` kembali ke `/` dengan `<canvas>` dan scroll tetap responsif. |
| **TC-11** | Responsive Layout Audit — Desktop & Mobile | PASS | `59.3s` | Pada viewport Desktop (`1440x900`) dan Mobile (`390x844`) di state `exterior`, `hub`, serta `/wishlist`, `document.documentElement.scrollWidth <= window.innerWidth` dan kontrol minimal HUD tetap terlihat. |
| **TC-12** | WebGL Cleanup & No Context Loss | PASS | `1.8m` | Perpindahan `Wing 01 -> Hub -> Wing 02 -> /wishlist -> /` serta scroll lanjutan berjalan bersih tanpa `"WebGL Context Interrupted"`, `console.error`, shader error, atau `pageerror`. |

---

## 3. Temuan Bug & Perbaikan (Self-Healing Fix Loop)

| No | Gejala Awal | Akar Penyebab | Perbaikan Kode Sumber & Verifikasi |
| :--- | :--- | :--- | :--- |
| 1 | Scroll `Exterior -> Hub` dan transisi `Hub -> Wing` melambat drastis hingga timeout di headless SwiftShader CPU WebGL (`TC-04`..`TC-09`, `TC-12`). | Di [CameraRig.tsx](../src/components/canvas/CameraRig.tsx), `METERS_PER_WHEEL_PX` (`0.009`) membutuhkan puluhan tick wheel untuk menempuh plaza 20.3m, dan `safeDelta` dibatasi `0.1s` per frame sehingga transisi 2.5s memakan >25 frame (~25–35s di SwiftShader). Selain itu, seluruh zona dan 8 `pointLight` dirender bersamaan di balik dinding. | Menaikkan `METERS_PER_WHEEL_PX` menjadi `0.014` dan `safeDelta` menjadi `Math.min(delta, 0.25)` di [CameraRig.tsx](../src/components/canvas/CameraRig.tsx), serta menambahkan *zone visibility culling* (`<group visible={...}>`) di [MuseumCanvas.tsx](../src/components/canvas/MuseumCanvas.tsx) dan *active-room light culling* di [Lighting.tsx](../src/components/canvas/Lighting.tsx) (mempertahankan semua aset tetap ter-mount di GPU tanpa flicker). |
| 2 | Pada `TC-08`, setelah menutup `InspectDrawer` untuk `wing-a-ex-01` dengan `Escape` lalu melakukan drag ke dinding kanan untuk `wing-a-ex-02`, kamera tetap menghadap lurus ke depan (`yaw = 0`). | Penulusuran `trace.zip` menunjukkan reset `targetYawRef.current = 0` dan `targetPitchRef.current = 0` sebelumnya hanya dijalankan di dalam `useFrame` saat `isInspecting === true`. Ketika drawer dibuka dan ditutup cepat sebelum frame berikutnya dirender di SwiftShader, `targetYawRef` tertinggal di `+1.248 rad`, sehingga drag `-390px` (`-1.248 rad`) hanya menetralkannya kembali ke `0`. | Menambahkan `useMuseumStore.subscribe(...)` di dalam `useEffect` pada [CameraRig.tsx](../src/components/canvas/CameraRig.tsx) (beserta `unsubscribeStore()` saat cleanup) agar `targetYawRef` dan `targetPitchRef` langsung di-reset secara sinkron begitu `inspectedExhibitId` dibuka atau `navigationMode` masuk `'transitioning'`. `TC-08` langsung lulus setelah perbaikan ini. |
| 3 | Timeout eksekusi berurutan pada SwiftShader di viewport besar (`TC-11` di `1440x900`) dan loop langkah berlebih (`TC-07`, `TC-09`). | Viewport `1440x900` me-rasterize pixel ~1.3x lebih banyak per frame di SwiftShader, dan beberapa skenario panjang menjalankan roundtrip `boundingBox()`/`mouse.move()` berulang di dalam loop wheel. | Menyelaraskan batas timeout polling SwiftShader (`40_000ms` untuk `scrollExteriorToHub`, `35_000ms` untuk `enterWingFromHub`, `120s`–`180s` untuk test multi-transisi) serta memindahkan `mouse.move` ke luar loop di [blackbox.spec.ts](../tests/blackbox.spec.ts) tanpa melonggarkan satu pun asersi fungsional. |

---

## 4. Ringkasan Ukuran Build & Aset

### A. Output Production Build (`next build`)
- Rute statis ter-prerender:
  - `/` (`Static`)
  - `/_not-found` (`Static`)
  - `/wishlist` (`Static`)
- Total direktori `.next`: `161M` (termasuk cache inkremental Turbopack)
- Total `.next/static`: `2.5M` (`2.0M` di `.next/static/chunks`)
- 5 chunk JS terbesar di `.next/static/chunks/`:
  - `3r1nqnx33m1pe.js`: `1.2M` (bundel engine 3D Three.js / R3F / Postprocessing yang dimuat dinamis di klien)
  - `0yyh_w5anu0ik.js`: `224K`
  - `3kndric6gux4l.js`: `158K`
  - `0cz1d0mv5g_q7.js`: `110K`
  - `3dyed46jkzaiz.js`: `49K`

### B. Ringkasan Aset Publik (`public/`)
- Total `public/`: `5.5M`
  - `public/textures/`: `3.8M` (seluruh file `< 2 MB`, 1K PBR lantai/plaster + 1K HDRI)
  - `public/audio/`: `1.6M` (piano ambient `.ogg` + foley klik `.wav`)
  - `public/fonts/`: `48K` (`jetbrains-mono-latin-400.woff` & `instrument-serif-latin-400.woff`)
