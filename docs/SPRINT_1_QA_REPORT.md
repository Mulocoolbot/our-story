# Laporan QA & Pengujian Black-Box Sprint 1 — `our-story`

Dokumen ini merangkum hasil pengujian Black-Box otomatis menggunakan Playwright terhadap *production build* lokal Next.js untuk Sprint 1 (Pilar A: Visual Chiaroscuro Intimate Museum, Dynamic Adaptive Gallery Engine, Sequential Camera Spline, Custom GLSL Atmosphere, Multi-Media Frame, dan High-Contrast Nocturnal HUD), beserta temuan *self-healing fix loop* dan ukuran bundle produksi setelah seluruh 13 test case lulus (`13/13 PASS`).

---

## 1. Ringkasan Eksekutif

- **Tanggal Verifikasi**: 2026-12-07
- **Status Akhir**: **PASS (13/13 Test Cases)** — durasi total suite `3.8m`
- **Lingkungan Uji**:
  - Node.js `v26.2.0` / Next.js `16.5.0` (Turbopack, `npm run start` pada `http://127.0.0.1:3000`)
  - Playwright `@playwright/test` (`chromium`, headless SwiftShader WebGL via `--use-gl=angle --use-angle=swiftshader --enable-webgl --ignore-gpu-blocklist`)
- **Validasi Kualitas Kode**:
  - `npm run lint`: **PASS** (`0` error, `0` warning)
  - `npx tsc --noEmit`: **PASS** (`0` error)
  - `npm run build`: **PASS** (static prerender `/`, `/_not-found`, dan `/wishlist`)
  - Runtime hygiene di seluruh 13 test: `0` `console.error`, `0` shader compilation error (`THREE.WebGLProgram`), `0` `pageerror`, `0` HTTP response `>= 400`.

---

## 2. Hasil Pengujian Black-Box (`tests/blackbox.spec.ts`)

| ID | Test Case | Status | Durasi | Ringkasan Verifikasi |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Clean Boot & Zero Errors | PASS | `5.9s` | Rute `/` termuat bersih; `<canvas>` dan `EntryOverlay` tampil dengan `0` `console.error`, `0` shader error, `0` `pageerror`, dan `0` response HTTP `>= 400`. |
| **TC-02** | Entry Overlay & Audio Unlock | PASS | `8.4s` | Klik `"ENTER EXHIBITION"` menutup overlay, menampilkan HUD (`OUR STORY`, `SOUND ON`), dan membuka audio context tanpa exception. |
| **TC-03** | WebGL Canvas Health | PASS | `7.3s` | `<canvas>` ter-render dengan dimensi bounding box dan pixel buffer `> 0`, serta bebas dari layar fallback `"WebGL Context Interrupted"`. |
| **TC-04** | Scroll Progression & Room Switch | PASS | `25.1s` | Scroll bertahap memindahkan indikator HUD dari `ROOM 00 / 01 — PROLOGUE FOYER` ke `ROOM 01 / 01 — SAMPLE GALLERY WING`, `aria-valuenow >= 60`, dan prompt `"SCROLL TO WALK"` memudar ke `opacity: 0`. |
| **TC-05** | Focus Inspect Mode | PASS | `26.1s` | Scroll ke `exhibit-01`, hover memicu cursor `pointer`, klik membuka `InspectDrawer` (`EX-01` / `SLOT 01 — PORTRAIT ARCHIVE`), `Escape` menutup drawer, dan scroll Lenis kembali aktif. |
| **TC-06** | Audio Toggle Control | PASS | `9.3s` | Tombol `SOUND ON` beralih ke `SOUND OFF` (`aria-pressed="false"`) dan kembali ke `SOUND ON` (`aria-pressed="true"`) tanpa console error. |
| **TC-07** | Wishlist Empty State & Sample Preview | PASS | `1.7s` | `/wishlist` menampilkan `"THE FUTURE PAVILION"`, statistik `TOTAL 00`, empty state `LEDGER 000 — NO ENTRIES RECORDED YET`, tab filter aktif, dan `/wishlist?preview=sample` merender 3 kartu (`WL-001`–`WL-003`). |
| **TC-08** | Route Round-Trip Stability | PASS | `16.8s` | Navigasi `/` → `/wishlist` bebas `overflow: hidden`, dan kembali ke `/` via `"RETURN TO MUSEUM"` memulihkan `<canvas>` serta scroll tanpa macet. |
| **TC-09** | Responsive Overflow Check | PASS | `2.0s` | Viewport Desktop (`1440x900`) dan Mobile (`390x844`) pada `/`, `/wishlist`, dan `/wishlist?preview=sample` memenuhi `document.documentElement.scrollWidth <= window.innerWidth`. |
| **TC-10** | WebGL & GLSL Shader Integrity | PASS | `32.1s` | Scroll penuh dari `0%` hingga `>= 95%` melalui `VolumetricLightShaft`, `DustMotes`, `ExhibitFrame`, `Bloom`, `Vignette`, dan `Noise` menghasilkan `0` `console.error`, `0` `THREE.WebGLProgram` shader error, `0` `pageerror`, dan `0` failed network request. |
| **TC-11** | Strict Sequential Exhibit Order (`01 -> 02 -> 03`) | PASS | `47.2s` | Sampling progresif `data-active-room` dan `data-nearest-exhibit` sepanjang rute mengonfirmasi urutan ruang `['room-00-foyer', 'room-01-gallery']` dan urutan exhibit kronologis ketat `['exhibit-01', 'exhibit-02', 'exhibit-03']`. |
| **TC-12** | Multi-Media Image & Video Inspect Flow | PASS | `33.8s` | Klik `exhibit-01` menampilkan `InspectDrawer` berlabel `IMAGE` (`EX-01` / `SLOT 01 — PORTRAIT ARCHIVE`), lanjut ke `exhibit-02` menampilkan `VIDEO` (`EX-02` / `SLOT 02 — MOTION ARCHIVE`), dan `Escape` menutup drawer serta mengembalikan scroll Lenis dengan mulus. |
| **TC-13** | Dark-Theme HUD Visibility & Responsive Overflow | PASS | `7.3s` | Pada viewport Desktop (`1440x900`) dan Mobile (`390x844`), wordmark `OUR STORY`, indikator ruang aktif, tombol audio, tautan `WISHLIST`, dan progressbar terlihat jelas tanpa horizontal overflow. |

---

## 3. Temuan Bug & Perbaikan (Self-Healing Fix Loop)

| No | Gejala Awal | Akar Penyebab | Perbaikan Kode Sumber & Test |
| :--- | :--- | :--- | :--- |
| 1 | `TC-11` mengalami timeout `60000ms` saat scroll penuh (terhenti di progres `93%` pada eksekusi SwiftShader CPU WebGL). | Scene awal memiliki 13+ `<pointLight>` aktif bersamaan di [Lighting.tsx](../src/components/canvas/Lighting.tsx), [RoomEntryFoyer.tsx](../src/components/canvas/rooms/RoomEntryFoyer.tsx), [ExhibitFrame.tsx](../src/components/canvas/rooms/ExhibitFrame.tsx), dan [DynamicGalleryWing.tsx](../src/components/canvas/rooms/DynamicGalleryWing.tsx) sehingga menambah beban per-fragment forward shading pada GPU/SwiftShader, diperberat oleh 14–30 iterasi `mouse.wheel` terpisah pada `TC-11`. | Mengonsolidasikan lampu aksen redundan menjadi 5 `pointLight` idle terkalibrasi (1 fill skylight foyer + 1 lampu bay per exhibit di [Lighting.tsx](../src/components/canvas/Lighting.tsx) dengan `intensity={3.2}`, `distance={8.5}` + 1 lampu portal wishlist di [DynamicGalleryWing.tsx](../src/components/canvas/rooms/DynamicGalleryWing.tsx)), menjadikan `pointLight` di [ExhibitFrame.tsx](../src/components/canvas/rooms/ExhibitFrame.tsx) kondisional saat `active` saja, serta menyederhanakan loop `TC-11` menjadi 10 langkah dengan `hud.evaluate` tunggal tanpa melonggarkan asersi urutan `01 -> 02 -> 03`. Hasilnya `TC-10` turun dari `38.4s` ke `32.1s` dan `TC-11` lulus dalam `47.2s`. |

---

## 4. Ringkasan Ukuran Build & Aset

### A. Output Production Build (`next build`)
- Rute statis ter-prerender:
  - `/` (`Static`)
  - `/_not-found` (`Static`)
  - `/wishlist` (`Static`)
- Total direktori `.next`: `146M` (termasuk cache inkremental Turbopack)
- Total `.next/static`: `2.4M` (`2.0M` di `.next/static/chunks`)
- 5 chunk JS terbesar di `.next/static/chunks/`:
  - `06y_pdl9-sanc.js`: `863K` (bundel engine 3D Three.js / R3F / Postprocessing yang dimuat dinamis di klien)
  - `2hny090p2e6ni.js`: `423K`
  - `0yyh_w5anu0ik.js`: `224K`
  - `39opy_rabvaoj.js`: `162K`
  - `0cz1d0mv5g_q7.js`: `110K`

### B. Ringkasan Aset Publik (`public/`)
- Total `public/`: `5.5M`
  - `public/textures/`: `3.8M` (seluruh file `< 2 MB`, 1K PBR lantai/plaster + 1K HDRI)
  - `public/audio/`: `1.6M` (piano ambient `.ogg` + foley klik `.wav`)
  - `public/fonts/`: `28K` (`jetbrains-mono-latin-400.woff`)
