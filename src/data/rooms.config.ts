export type Vec3 = [number, number, number];

export type RoomId = 'room-00-foyer' | 'room-01-gallery';

export type ExhibitType =
  | 'wall-frame'
  | 'pedestal-artifact'
  | 'editorial-plaque';

export interface PlaqueMeta {
  catalogueNumber: string;
  title: string;
  dateLabel: string;
  locationLabel: string;
  caption: string;
  isEmptySlot: boolean;
}

export interface ExhibitSlot {
  id: string;
  serialCode: string;
  label: string;
  roomId: RoomId;
  type: ExhibitType;
  position: Vec3;
  rotation: Vec3;
  focusPosition: Vec3;
  focusLookAt: Vec3;
  frameDimensions: [number, number];
  mediaUrl: string | null;
  plaque: PlaqueMeta;
}

export interface CameraWaypoint {
  progress: number;
  position: Vec3;
  lookAt: Vec3;
}

export interface RoomAtmosphere {
  ambientIntensity: number;
  keyLightIntensity: number;
  fogColor: string;
  accentColor: string;
  audioTrackUrl: string;
}

export interface RoomConfig {
  id: RoomId;
  slug: string;
  chapterIndex: string;
  title: string;
  subtitle: string;
  scrollStart: number;
  scrollEnd: number;
  origin: Vec3;
  dimensions: Vec3;
  atmosphere: RoomAtmosphere;
  cameraWaypoints: readonly CameraWaypoint[];
  exhibits: readonly ExhibitSlot[];
}

export const ROOMS_CONFIG: readonly RoomConfig[] = [
  {
    id: 'room-00-foyer',
    slug: 'entry-foyer',
    chapterIndex: '00',
    title: 'PROLOGUE FOYER',
    subtitle: 'The Prologue Foyer',
    scrollStart: 0,
    scrollEnd: 0.35,
    origin: [0, 0, 0],
    dimensions: [10, 4.6, 10],
    atmosphere: {
      ambientIntensity: 0.55,
      keyLightIntensity: 1.1,
      fogColor: '#F4F2EE',
      accentColor: '#A68A64',
      audioTrackUrl: '/audio/gallery-ambient-piano.ogg',
    },
    cameraWaypoints: [
      {
        progress: 0,
        position: [0, 1.68, 3.8],
        lookAt: [0, 1.85, -4.8],
      },
      {
        progress: 0.18,
        position: [0, 1.68, 0.2],
        lookAt: [0, 1.75, -5.0],
      },
      {
        progress: 0.35,
        position: [0, 1.68, -5.4],
        lookAt: [0, 1.68, -13.0],
      },
    ],
    exhibits: [],
  },
  {
    id: 'room-01-gallery',
    slug: 'main-gallery',
    chapterIndex: '01',
    title: 'SAMPLE EXHIBITION WING',
    subtitle: 'Sample Exhibition Wing',
    scrollStart: 0.35,
    scrollEnd: 1,
    origin: [0, 0, -14],
    dimensions: [12, 4.8, 18],
    atmosphere: {
      ambientIntensity: 0.65,
      keyLightIntensity: 1.25,
      fogColor: '#F4F2EE',
      accentColor: '#A68A64',
      audioTrackUrl: '/audio/gallery-ambient-piano.ogg',
    },
    cameraWaypoints: [
      {
        progress: 0.35,
        position: [0, 1.68, -5.4],
        lookAt: [0, 1.68, -13.0],
      },
      {
        progress: 0.55,
        position: [-1.5, 1.72, -10.5],
        lookAt: [-5.5, 1.85, -10.5],
      },
      {
        progress: 0.72,
        position: [1.75, 1.72, -14.4],
        lookAt: [0, 1.4, -14.2],
      },
      {
        progress: 0.86,
        position: [1.3, 1.72, -16.8],
        lookAt: [5.5, 1.85, -15.5],
      },
      {
        progress: 1,
        position: [0, 1.72, -19.0],
        lookAt: [0, 1.8, -22.9],
      },
    ],
    exhibits: [
      {
        id: 'exhibit-01',
        serialCode: 'EX-01',
        label: 'SLOT 01 — AWAITING MEMORY',
        roomId: 'room-01-gallery',
        type: 'wall-frame',
        position: [-5.82, 1.85, -10.5],
        rotation: [0, Math.PI / 2, 0],
        focusPosition: [-2.8, 1.85, -10.5],
        focusLookAt: [-5.82, 1.85, -10.5],
        frameDimensions: [1.6, 2.0],
        mediaUrl: null,
        plaque: {
          catalogueNumber: 'RM-01 / SLOT 01',
          title: 'Slot 01 — Awaiting Memory',
          dateLabel: 'Unscheduled',
          locationLabel: 'West Wall Frame (4:5)',
          caption:
            'Architectural wall frame prepared for curated photography and archival narrative in an upcoming content sprint.',
          isEmptySlot: true,
        },
      },
      {
        id: 'exhibit-02',
        serialCode: 'EX-02',
        label: 'SLOT 02 — AWAITING MEMORY',
        roomId: 'room-01-gallery',
        type: 'wall-frame',
        position: [5.82, 1.85, -15.5],
        rotation: [0, -Math.PI / 2, 0],
        focusPosition: [2.8, 1.85, -15.5],
        focusLookAt: [5.82, 1.85, -15.5],
        frameDimensions: [1.6, 2.0],
        mediaUrl: null,
        plaque: {
          catalogueNumber: 'RM-01 / SLOT 02',
          title: 'Slot 02 — Awaiting Memory',
          dateLabel: 'Unscheduled',
          locationLabel: 'East Wall Frame (4:5)',
          caption:
            'Architectural wall frame prepared for curated photography and archival narrative in an upcoming content sprint.',
          isEmptySlot: true,
        },
      },
      {
        id: 'exhibit-03',
        serialCode: 'EX-03',
        label: 'SLOT 03 — AWAITING MEMORY',
        roomId: 'room-01-gallery',
        type: 'pedestal-artifact',
        position: [0, 0, -14.2],
        rotation: [0, 0, 0],
        focusPosition: [0, 1.78, -11.4],
        focusLookAt: [0, 1.38, -14.2],
        frameDimensions: [0.95, 1.45],
        mediaUrl: null,
        plaque: {
          catalogueNumber: 'RM-01 / SLOT 03',
          title: 'Slot 03 — Awaiting Memory',
          dateLabel: 'Unscheduled',
          locationLabel: 'Central Glass Pedestal',
          caption:
            'Glass vitrine pedestal at the heart of the gallery wing, reserved for a focal 3D artifact or keepsake.',
          isEmptySlot: true,
        },
      },
    ],
  },
] as const;

export const ALL_EXHIBITS: readonly ExhibitSlot[] = ROOMS_CONFIG.flatMap(
  (room) => room.exhibits
);

export function getRoomByScrollProgress(progress: number): RoomConfig {
  const clamped = Math.min(1, Math.max(0, progress));
  const match = ROOMS_CONFIG.find(
    (room) => clamped >= room.scrollStart && clamped <= room.scrollEnd
  );
  return match ?? ROOMS_CONFIG[0];
}

export function getRoomById(roomId: string): RoomConfig | undefined {
  return ROOMS_CONFIG.find((room) => room.id === roomId);
}

export function getExhibitById(exhibitId: string): ExhibitSlot | undefined {
  return ALL_EXHIBITS.find((exhibit) => exhibit.id === exhibitId);
}
