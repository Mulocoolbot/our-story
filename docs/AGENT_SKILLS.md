# Agent Skills & Engineering Playbook — `our-story`

Dokumen ini menjabarkan implementasi teknis dari 5 skill wajib proyek `our-story` yang ditetapkan pada [rules.md](../.antigravity/rules.md). Setiap agen pengembang diwajibkan merujuk blueprint di bawah ini saat membangun fitur pada sprint-sprint berikutnya.

---

## Daftar Skill Wajib

| Kode | Nama Skill | Fokus Utama | Titik Penegakan |
| :--- | :--- | :--- | :--- |
| **Skill 1** | Editorial Minimalist UI | Tipografi broadsheet, palet Stone/Ink/Brass, tanpa visual slop | `src/styles/`, komponen HUD & plakat |
| **Skill 2** | WebGL & R3F Performance | `AdaptiveDpr` (max 1.5), Draco/WebP, cleanup `.dispose()` | `<Canvas>`, loader GLB/tekstur, `useEffect` |
| **Skill 3** | Modular Room & Exhibit Schema | Konfigurasi deklaratif tunggal terpisah dari engine kamera | `src/data/rooms.config.ts` |
| **Skill 4** | Spatial Audio Hygiene | Howler.js terpusat, `visibilitychange`, fallback Web Audio API | `src/audio/AudioManager.ts` |
| **Skill 5** | Zero-Secret Policy | Bebas kredensial, PII, dan metadata EXIF GPS pada aset publik | `.gitignore`, pra-commit, `public/` |

---

## Skill 1 — Editorial Minimalist UI

### Tujuan & Prinsip Desain
Antarmuka `our-story` berperan layaknya plakat museum dan katalog cetak broadsheet yang mendampingi ruang 3D tanpa mencuri fokus dari karya/kenangan. Keheningan visual dicapai lewat ruang negatif yang lapang, garis pembatas `1px`, dan hierarki tipografi yang tegas.

### Token Desain & Tipografi
```css
:root {
  /* Palet 60-30-10 */
  --color-gallery-stone: #F4F2EE; /* 60% — Latar utama & permukaan plakat */
  --color-charcoal-ink: #1A1A1A;  /* 30% — Teks primer, ikon garis, border 1px */
  --color-muted-brass: #A68A64;   /* <=10% — Aksen aktif, focus ring, penanda bab */

  /* Derivasi netral terukur */
  --color-stone-border: rgba(26, 26, 26, 0.14);
  --color-ink-muted: rgba(26, 26, 26, 0.64);

  /* Skala Font Broadsheet */
  --font-display: "Instrument Serif", "Playfair Display", Georgia, serif;
  --font-sans: "Inter", -apple-system, BlinkMacSystemFont, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;
}
```

### Checklist Kepatuhan (Do & Don't)
- **Do**:
  - Gunakan `font-variant-numeric: tabular-nums` pada angka katalog (`EX-01`), tanggal, progres scroll, dan penghitung ruangan.
  - Gunakan tag semantik (`<main>`, `<header>`, `<nav>`, `<article>`, `<aside>`) serta `aria-label` pada seluruh tombol kontrol ikon (mute, navigasi ruangan, tutup plakat).
  - Sediakan 4 state lengkap pada UI data-driven: **Default**, **Loading** (skeleton struktural berdimensi identik), **Empty** (penjelasan singkat + aksi kembali), dan **Error** (pesan manusiawi + tombol muat ulang).
- **Don't**:
  - Jangan gunakan emoji dekoratif di judul, tombol, notifikasi, maupun plakat.
  - Jangan menumpuk card di dalam card atau menambahkan efek neon/glow/gradien pelangi.
  - Jangan menimpa teks di atas viewport WebGL tanpa kontras solid `#F4F2EE` atau scrim tipis yang menjamin rasio kontras WCAG AA (>= 4.5:1).

---

## Skill 2 — WebGL & R3F Performance

### Tujuan & Anggaran Performa
Menjaga frame rate stabil (target 60 FPS di desktop, >= 30 FPS di mobile kelas menengah), mencegah lonjakan memori GPU, dan menghilangkan risiko *WebGL context lost*.

### Konfigurasi Canvas & DPR Wajib
```tsx
import { Canvas } from '@react-three/fiber';
import { AdaptiveDpr, Preload } from '@react-three/drei';

export function GalleryCanvas({ children }: { children: React.ReactNode }) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      shadows="percentage"
      gl={{
        antialias: true,
        powerPreference: 'high-performance',
        toneMappingExposure: 1.0,
      }}
      onCreated={({ gl }) => {
        const canvas = gl.domElement;
        canvas.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          // Trigger UI fallback/recovery notification
        });
      }}
    >
      <AdaptiveDpr pixelated />
      {children}
      <Preload all />
    </Canvas>
  );
}
```

### Pola Cleanup Resource GPU Wajib
Setiap geometri, material, atau tekstur yang dibuat atau di-clone secara programatik wajib dibersihkan saat unmount:

```ts
import { useEffect } from 'react';
import * as THREE from 'three';

export function useDisposableObject(
  geometries: THREE.BufferGeometry[],
  materials: THREE.Material[],
  textures: THREE.Texture[] = []
) {
  useEffect(() => {
    return () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    };
  }, [geometries, materials, textures]);
}
```

### Aturan Kompresi & Render Loop
- **Tekstur**: Arsitektur (lantai, dinding, HDRI) dibatasi maksimal **1K**; foto kenangan maksimal **2K** dalam format **WebP** (fallback JPEG). Set `texture.colorSpace = THREE.SRGBColorSpace` khusus pada peta warna/albedo (`diff`), sedangkan `nor_gl` dan `rough` tetap linear.
- **Model 3D**: Wajib melalui `gltf-transform` dengan Draco geometry compression dan WebP texture compression (lihat [REFERENCES_AND_ASSETS.md](./REFERENCES_AND_ASSETS.md)).
- **`useFrame` Discipline**: Alokasikan vector/quaternion scratch di luar `useFrame` (mis. `const _tempVec = new THREE.Vector3()`), jangan di dalam tick animasi.

---

## Skill 3 — Modular Room & Exhibit Schema

### Tujuan Arsitektural
Memastikan kurasi galeri bersifat *data-driven*. Penambahan bab cerita baru, ruangan baru, atau slot foto kenangan di masa depan **tidak boleh** menyentuh logika matematika kurva spline kamera maupun komponen renderer inti.

### Blueprint Kontrak `src/data/rooms.config.ts`
```ts
export type Vec3 = [number, number, number];

export interface PlaqueMeta {
  catalogueNumber: string; // mis. "RM-01 / 04"
  title: string;
  dateLabel: string;
  locationLabel?: string;
  caption: string;
}

export interface ExhibitSlot {
  id: string;
  kind: 'wall-frame' | 'pedestal-artifact' | 'editorial-plaque';
  position: Vec3;
  rotation: Vec3;
  scale?: Vec3;
  mediaUrl: string;       // path relatif di public/, mis. "/exhibits/room1-01.webp"
  aspectRatio?: number;   // width / height untuk proporsi bingkai otomatis
  plaque: PlaqueMeta;
}

export interface CameraWaypoint {
  progress: number;       // nilai ternormalisasi 0.0 - 1.0 sepanjang lintasan ruangan
  position: Vec3;
  lookAt: Vec3;
}

export interface RoomConfig {
  id: string;
  slug: string;
  chapterIndex: string;   // mis. "01"
  title: string;
  subtitle: string;
  origin: Vec3;           // offset pusat ruangan di koordinat dunia
  dimensions: Vec3;       // [width, height, depth]
  ambientIntensity: number;
  accentColor: string;    // default "#A68A64"
  audioTrackId: string;
  cameraWaypoints: CameraWaypoint[];
  exhibits: ExhibitSlot[];
}

export interface GalleryConfig {
  exhibitionTitle: string;
  rooms: RoomConfig[];
}
```

### Aturan Perubahan Konten
1. Untuk menambah foto kenangan pada ruangan yang sudah ada, tambahkan entri baru ke array `exhibits` pada `RoomConfig` terkait.
2. Untuk menambah ruangan baru, tambahkan satu objek `RoomConfig` ke array `rooms` dengan `origin` dan `cameraWaypoints` berurutan; engine spline kamera otomatis menyambung segmen kurva berdasarkan urutan `rooms`.

---

## Skill 4 — Spatial Audio Hygiene

### Tujuan & Perilaku
Audio memperdalam suasana galeri tanpa mengganggu privasi atau baterai pengguna. Semua suara dikontrol dari satu pintu melalui `Howler.js`, menghormati visibilitas tab browser, dan kebal terhadap kegagalan pemuatan berkas.

### Pola Arsitektur `AudioManager`
```ts
import { Howl, Howler } from 'howler';

class GalleryAudioManager {
  private bgm: Howl | null = null;
  private clickSfx: Howl | null = null;
  private webAudioCtx: AudioContext | null = null;
  private isMuted = false;
  private wasPlayingBeforeHide = false;
  private useFallbackSynth = false;

  init(bgmSrc: string[], clickSrc: string[]) {
    this.bgm = new Howl({
      src: bgmSrc,
      loop: true,
      volume: 0.35,
      onloaderror: () => {
        this.useFallbackSynth = true;
      },
    });

    this.clickSfx = new Howl({
      src: clickSrc,
      volume: 0.25,
      onloaderror: () => {
        this.useFallbackSynth = true;
      },
    });

    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private handleVisibilityChange = () => {
    if (document.hidden) {
      this.wasPlayingBeforeHide = Boolean(this.bgm?.playing());
      this.bgm?.pause();
      this.webAudioCtx?.suspend().catch(() => {});
    } else if (this.wasPlayingBeforeHide && !this.isMuted) {
      this.bgm?.play();
      this.webAudioCtx?.resume().catch(() => {});
    }
  };

  playClick() {
    if (this.isMuted) return;
    if (!this.useFallbackSynth && this.clickSfx?.state() === 'loaded') {
      this.clickSfx.play();
      return;
    }
    this.playProceduralClick();
  }

  private playProceduralClick() {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    this.webAudioCtx ??= new AudioCtx();
    const ctx = this.webAudioCtx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.045);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.05);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.055);
  }

  dispose() {
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.bgm?.unload();
    this.clickSfx?.unload();
    Howler.unload();
    this.webAudioCtx?.close().catch(() => {});
  }
}
```

### Checklist Wajib
- Selalu sediakan array `src` berurutan (mis. `['...mp3', '...ogg']` atau `.wav`) agar kompatibel lintas Safari/Chrome/Firefox, dengan fallback Web Audio API aktif otomatis bila `onloaderror` terjadi.
- Jangan memulai playback sebelum interaksi pengguna pertama (`Enter Exhibition` / toggle mute).

---

## Skill 5 — Zero-Secret Policy

### Standar Keamanan Repositori Publik
1. **Kredensial & Env**: File `.env`, `.env.local`, `.env.*.local`, serta file kunci privat (`*.pem`, `*.key`) wajib tercatat di `.gitignore`. Hanya `.env.example` tanpa nilai rahasia yang boleh masuk ke git.
2. **Privasi Konten & Foto**:
   - Bersihkan seluruh metadata EXIF (lokasi GPS, serial kamera, nama penulis perangkat) sebelum menambahkan foto pribadi ke `public/`:
     ```bash
     exiftool -all= -overwrite_original public/exhibits/*.jpg
     ```
   - Hindari menuliskan alamat lengkap, nomor telepon, atau data identitas sensitif pada teks plakat di `src/data/rooms.config.ts`.
3. **Verifikasi Sebelum Commit**:
   - Periksa `git status` dan `git diff --cached` untuk memastikan tidak ada secret atau token yang terselip.
   - Pastikan seluruh aset pihak ketiga terdokumentasi lisensinya di [ASSETS_LICENSE.md](./ASSETS_LICENSE.md).
