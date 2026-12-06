# Aturan Kerja Agen — Proyek `our-story`

Dokumen ini adalah kontrak teknis wajib bagi seluruh agen AI dan kontributor yang bekerja pada repositori `our-story` (museum virtual 3D berbasis WebGL / React Three Fiber). Setiap perubahan kode, aset, maupun UI **wajib** mematuhi kelima skill di bawah ini tanpa pengecualian.

---

## 1. Skill 1 — Editorial Minimalist UI
Seluruh antarmuka 2D (HUD, menu navigasi ruangan, plakat kuratorial, dialog loading, dan kontrol audio) mengusung estetika galeri editorial broadsheet yang tenang, terstruktur, dan berjarak lega.

- **Tipografi Broadsheet Wajib**:
  - **Display / Judul Ruangan & Plakat**: `Instrument Serif` atau `Playfair Display` (`tracking-tight`, kontras bobot jelas).
  - **Body Copy / Narasi Kuratorial**: `Inter` (`15px–16px`, `leading-relaxed`, lebar baca maksimal `65ch`).
  - **Metadata / Nomor Katalog / Tanggal / Koordinat**: `JetBrains Mono` (`tabular-nums`, uppercase tracking lebar untuk label indeks).
- **Palet Warna Baku (Disiplin 60-30-10)**:
  - **Warm Gallery Stone (`#F4F2EE`)** — 60% kanvas & latar utama galeri.
  - **Charcoal Ink (`#1A1A1A`)** — 30% tipografi primer, garis hairline `1px`, dan elemen kontras tinggi.
  - **Muted Brass (`#A68A64`)** — maks. 10% aksen terarah untuk fokus interaktif (`focus-visible`), indikator ruangan aktif, dan detail bingkai/garis tipis.
- **Larangan Mutlak**:
  - Dilarang menggunakan emoji dekoratif di mana pun pada UI, tombol, plakat, atau label sistem.
  - Dilarang menumpuk card (*nested/stacked cards*), glassmorphism berlebihan, atau drop shadow berat yang keruh.
  - Dilarang menggunakan gaya neon, glow sibernetik, atau gradien AI generik (seperti ungu-indigo-sian).
- **Cakupan State UI Wajib**: Setiap panel/komponen interaktif wajib menyediakan 4 state lengkap: Default/Populated, Loading (skeleton struktural), Empty, dan Error dengan aksi pemulihan yang jelas serta memenuhi kontras WCAG AA.

---

## 2. Skill 2 — WebGL & R3F Performance
Pengalaman 3D harus berjalan mulus di desktop maupun perangkat mobile tanpa membebani GPU atau memicu *WebGL context loss*.

- **Adaptive DPR & Batas Resolusi**:
  - `<Canvas>` wajib menggunakan `dpr={[1, 1.5]}` (dilarang keras menggunakan `window.devicePixelRatio` tanpa batas).
  - Wajib menyertakan `<AdaptiveDpr pixelated />` dari `@react-three/drei` di dalam `<Canvas>` untuk menurunkan resolusi secara dinamis saat frame rate turun.
- **Kompresi Geometri & Tekstur**:
  - Seluruh model `.glb` eksternal wajib dikompresi dengan **Draco** melalui `gltf-transform`.
  - Seluruh tekstur wajib memakai format terkompresi (**WebP** atau **JPEG** teroptimasi) dengan batas resolusi: maks. **1K (`1024px`)** untuk PBR arsitektur/lantai/dinding dan maks. **2K (`2048px`)** untuk foto artefak utama.
  - Pertahankan batas payload tiap file aset mentah di repositori `< 2 MB`.
- **Manajemen Memori & Cleanup Wajib**:
  - Setiap komponen yang mengalokasikan `BufferGeometry`, `Material`, atau `Texture` secara manual wajib memanggil `.dispose()` pada cleanup `useEffect` saat unmount.
  - Dilarang membuat instans `new THREE.Vector3()`, `new THREE.Matrix4()`, atau objek baru di dalam loop `useFrame`.
  - Wajib memasang handler `webglcontextlost` dan `webglcontextrestored` pada elemen canvas serta memanfaatkan `InstancedMesh` untuk elemen berulang (bingkai, plint, lampu sorot).

---

## 3. Skill 3 — Modular Room & Exhibit Schema
Arsitektur konten galeri harus terpisah total dari mesin kamera dan renderer 3D.

- **Single Source of Truth**: Seluruh definisi ruangan, zona pencahayaan, titik spline kamera, dan slot artefak/foto kenangan **wajib** dideklarasikan di `src/data/rooms.config.ts`.
- **Zero Core-Engine Edits**: Menambahkan ruangan baru, mengubah urutan kurasi, atau mengganti foto/teks plakat di masa depan **hanya** boleh menyentuh `src/data/rooms.config.ts` dan folder aset (`public/`), tanpa perlu memodifikasi core camera spline engine maupun scene graph utama.
- **Kontrak Skema Minimum**:
  - `GalleryConfig`: metadata pameran global & urutan `rooms: RoomConfig[]`.
  - `RoomConfig`: `id`, `slug`, `title`, `subtitle`, `bounds` (dimensi & offset posisi), `atmosphere` (intensitas cahaya, warna kabut/aksen, track audio), `cameraWaypoints: CameraWaypoint[]`, dan `exhibits: ExhibitSlot[]`.
  - `ExhibitSlot`: `id`, `catalogueNumber`, `type` (`'wall-frame' | 'pedestal-artifact' | 'editorial-plaque'`), `position`, `rotation`, `scale`, `assetUrl`, dan `plaque` (`title`, `date`, `caption`, `locationLabel`).

---

## 4. Skill 4 — Spatial Audio Hygiene
Audio galeri bersifat kontemplatif, hemat sumber daya, dan patuh terhadap kebijakan autoplay browser modern.

- **Kontrol Terpusat via Howler.js**: Seluruh pemutaran musik latar dan efek foley interaksi artefak wajib dikelola melalui satu singleton/module controller berbasis `Howler.js` (dilarang menyebar tag `<audio>` atau instance `Howl` liar di dalam komponen UI/3D).
- **Visibility Lifecycle (`visibilitychange`)**: Controller wajib mendengarkan event `document.visibilitychange`. Ketika `document.hidden === true`, seluruh audio aktif wajib melakukan auto-pause/fade-out; saat tab kembali aktif, audio hanya dilanjutkan jika user sebelumnya tidak dalam kondisi mute.
- **Fallback Wajib Web Audio API**: Jika file audio eksternal gagal dimuat (`onloaderror`), diblokir jaringan, atau codec tidak didukung browser, controller wajib mengaktifkan synthesizer prosedural ringan berbasis **Web Audio API** (pad harmonik lembut terfilter *low-pass* untuk ambient, serta transient pendek untuk suara klik artefak) sehingga pengalaman tetap utuh tanpa error console yang memutus interaksi.
- **Etika Autoplay**: Audio baru diinisialisasi/dibuka kuncinya setelah interaksi pengguna eksplisit (klik tombol masuk galeri atau toggle audio), disertai tombol mute persisten di HUD.

---

## 5. Skill 5 — Zero-Secret Policy
Repositori `our-story` bersifat publik; kebersihan data sensitif adalah prioritas keamanan mutlak.

- **Larangan Rahasia & Kredensial**: Dilarang keras menyimpan API key, token akses, password, string koneksi database, maupun file `.env` / `.env.local` di dalam repositori git. Gunakan `.env.example` berisi placeholder kosong saja jika variabel lingkungan dibutuhkan.
- **Privasi Data Pribadi & Metadata Foto**:
  - Dilarang memasukkan PII sensitif (alamat rumah lengkap, nomor identitas, koordinat GPS presisi tinggi) ke dalam `rooms.config.ts` maupun dokumentasi.
  - Seluruh foto pribadi sebelum masuk ke `public/` wajib dibersihkan metadata EXIF-nya (terutama tag GPS/perangkat) menggunakan `exiftool -all= <file>` atau pipeline kompresi WebP tanpa metadata.
- **Audit Pra-Commit**: Sebelum melakukan commit, periksa `git diff --cached` untuk memastikan tidak ada rahasia, token, atau path lokal sensitif yang ikut tercatat.

---

## Referensi Dokumentasi Terkait
- Panduan & blueprint implementasi detail: [docs/AGENT_SKILLS.md](../docs/AGENT_SKILLS.md)
- Katalog studi kasus & sumber aset terverifikasi: [docs/REFERENCES_AND_ASSETS.md](../docs/REFERENCES_AND_ASSETS.md)
- Audit lisensi aset di `public/`: [docs/ASSETS_LICENSE.md](../docs/ASSETS_LICENSE.md)
