# Laporan QA & Pengujian Black-Box Sprint 0 — `our-story`

Dokumen ini merangkum hasil pengujian Black-Box otomatis menggunakan Playwright terhadap *production build* lokal Next.js, temuan bug selama *self-healing fix loop*, perbaikan akar masalah pada kode sumber, serta ukuran *build* dan aset setelah seluruh 9 test case lulus (`9/9 PASS`).

---

## 1. Ringkasan Eksekutif

- **Tanggal Verifikasi**: 2026-12-07
- **Status Akhir**: **PASS (9/9 Test Cases)** — durasi total suite `1.1m`
- **Lingkungan Uji**:
  - Node.js `v26.2.0` / Next.js `16.5.0` (Turbopack, `npm run start` pada `http://127.0.0.1:3000`)
  - Playwright `@playwright/test` (`chromium`, headless SwiftShader WebGL via `--use-gl=angle --use-angle=swiftshader --enable-webgl --ignore-gpu-blocklist`)
- **Validasi Kualitas Kode**:
  - `npx tsc --noEmit`: **PASS** (`0` error)
  - `npm run lint`: **PASS** (`0` error, `0` warning)
  - `npm run build`: **PASS** (static prerender `/` dan `/wishlist`)
  - Runtime hygiene di seluruh test: `0` `console.error`, `0` `pageerror`, `0` HTTP response `>= 400`.

---

## 2. Hasil Pengujian Black-Box (`tests/blackbox.spec.ts`)

| ID | Test Case | Status | Durasi | Ringkasan Verifikasi |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Clean Boot & Zero Errors | PASS | `6.4s` | Rute `/` termuat bersih; `<canvas>` dan `EntryOverlay` tampil dengan `0` `console.error`, `0` `pageerror`, serta `0` response HTTP `>= 400`. |
| **TC-02** | Entry Overlay & Audio Unlock | PASS | `5.8s` | Klik `"Enter Exhibition"` menutup overlay, menampilkan HUD (`OUR STORY`, `SOUND ON`), dan menginisialisasi audio tanpa exception. |
| **TC-03** | WebGL Canvas Health | PASS | `3.0s` | `<canvas>` ter-render dengan dimensi bounding box dan pixel buffer `> 0`, serta bebas dari layar fallback `"WebGL Context Interrupted"`. |
| **TC-04** | Scroll Progression & Room Switch | PASS | `15.6s` | Scroll bertahap dari awal ke akhir mengubah indikator HUD dari `ROOM 00 / 01 — PROLOGUE FOYER` ke `ROOM 01 / 01 — SAMPLE EXHIBITION WING`, `aria-valuenow >= 60`, dan prompt `"SCROLL TO WALK"` memudar ke `opacity: 0`. |
| **TC-05** | Focus Inspect Mode | PASS | `14.1s` | Scroll ke slot `SLOT 01 — AWAITING MEMORY`, hover memicu cursor `pointer`, klik membuka `InspectDrawer` (`RM-01 / SLOT 01`), `Escape` menutup drawer, dan scroll Lenis kembali aktif sesudahnya. |
| **TC-06** | Audio Toggle Control | PASS | `7.7s` | Tombol `SOUND ON` beralih menjadi `SOUND OFF` (`aria-pressed="false"`) dan kembali ke `SOUND ON` (`aria-pressed="true"`) tanpa console error. |
| **TC-07** | Wishlist Empty State & Sample Preview | PASS | `1.1s` | `/wishlist` menampilkan `"THE FUTURE PAVILION"`, statistik `TOTAL 00`, empty state `LEDGER 000 — NO ENTRIES RECORDED YET`, tab filter aktif, dan `/wishlist?preview=sample` merender 3 kartu (`WL-001`–`WL-003`) dengan filter status yang akurat. |
| **TC-08** | Route Round-Trip Stability | PASS | `7.8s` | Navigasi `/` → `/wishlist` bebas `overflow: hidden`, dan kembali ke `/` via `"RETURN TO MUSEUM"` memulihkan `<canvas>` serta scroll tanpa macet. |
| **TC-09** | Responsive Overflow Check | PASS | `1.4s` | Viewport Desktop (`1440x900`) dan Mobile (`390x844`) pada `/`, `/wishlist`, dan `/wishlist?preview=sample` memenuhi `document.documentElement.scrollWidth <= window.innerWidth`. |

---

## 3. Temuan Bug & Perbaikan (Self-Healing Fix Loop)

| No | Gejala Awal | Akar Penyebab | Perbaikan Kode Sumber |
| :--- | :--- | :--- | :--- |
| 1 | `TC-02` sempat timeout saat menunggu kestabilan jaringan awal. | Komponen `<Text>` (`troika-three-text`) dari `@react-three/drei` melakukan fetch font eksternal ke `cdn.jsdelivr.net` secara berantai, serta `networkidle` tidak cocok untuk aset streaming/WebGL. | Mengunduh font lokal `public/fonts/jetbrains-mono-latin-400.woff` (`27.8 KB`, SIL OFL 1.1) dan memasang prop `font="/fonts/jetbrains-mono-latin-400.woff"` pada seluruh `<Text>` di [RoomEntryFoyer.tsx](../src/components/canvas/rooms/RoomEntryFoyer.tsx) dan [RoomSampleGallery.tsx](../src/components/canvas/rooms/RoomSampleGallery.tsx), serta mengganti `waitUntil: 'networkidle'` menjadi `waitUntil: 'load'` di [blackbox.spec.ts](../tests/blackbox.spec.ts). |
| 2 | `TC-05` gagal membuka `InspectDrawer` saat mengklik bagian tengah bingkai `SLOT 01`. | Handler `onClick`/`onPointerOver`/`onPointerOut` terduplikasi pada child mesh bertumpuk dan terhalang oleh mesh `<Text>` di depannya, sehingga `onPointerOut` terpicu saat kursor melewati label teks. | Menyatukan handler `onClick`, `onPointerOver`, dan `onPointerOut` di level `<group>` slot/portal serta memasang `raycast={() => null}` pada `<Text>` di [RoomSampleGallery.tsx](../src/components/canvas/rooms/RoomSampleGallery.tsx). |
| 3 | Konvergensi kamera pada SwiftShader (~5 FPS) lambat dan `TC-05` gagal mendeteksi hover sebelum kamera selesai berhenti. | `CameraRig.tsx` membatasi `delta` terlalu ketat (`Math.min(delta, 0.1)`) sehingga pada frame rate rendah animasi damping melambat, dan R3F hanya melakukan raycast ulang saat event `pointermove` terjadi. | Menaikkan batas delta konvergensi menjadi `Math.min(delta, 0.25)` di [CameraRig.tsx](../src/components/canvas/CameraRig.tsx) dan memperbarui sinkronisasi pointer poll pada `TC-05` di [blackbox.spec.ts](../tests/blackbox.spec.ts). |
| 4 | `TC-08` terkena strict-mode violation pada tautan `"RETURN TO MUSEUM"`. | Terdapat dua tautan `"RETURN TO MUSEUM"` di `/wishlist` (di header masthead dan di panel empty state). | Memfokuskan selector `TC-08` ke `page.locator('header').getByRole('link', { name: /RETURN TO MUSEUM/i })` di [blackbox.spec.ts](../tests/blackbox.spec.ts). |

---

## 4. Ringkasan Ukuran Build & Aset

### A. Output Production Build (`next build`)
- Rute statis ter-prerender:
  - `/` (`Static`)
  - `/_not-found` (`Static`)
  - `/wishlist` (`Static`)
- Total direktori `.next`: `47M`
- Total `.next/static`: `2.4M` (`1.9M` di `.next/static/chunks`)
- Chunk JS terbesar di `.next/static/chunks/`:
  - `3wvbsj92lyj0y.js`: `843K` (bundel engine 3D/Three/R3F yang dimuat dinamis pada klien)
  - `0k--fd6eaelm7.js`: `419K`
  - `0yyh_w5anu0ik.js`: `224K`
  - `39opy_rabvaoj.js`: `162K`
  - `0cz1d0mv5g_q7.js`: `110K`

### B. Ringkasan Aset Publik (`public/`)
- Total `public/`: `5.5M`
  - `public/textures/`: `3.8M` (seluruh file `< 2 MB`, 1K PBR lantai/plaster + 1K HDRI)
  - `public/audio/`: `1.6M` (piano ambient `.ogg` `1.45 MB` + foley klik `.wav` `199 KB`)
  - `public/fonts/`: `28K` (`jetbrains-mono-latin-400.woff`)
