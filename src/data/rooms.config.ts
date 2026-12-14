export type ExhibitMediaType = 'image' | 'video';

export type ExhibitAspectRatio = '4:5' | '16:9' | '1:1' | '9:16';

export type RoomType = 'foyer' | 'hub' | 'gallery-wing';

export type RoomThemeMood = 'twilight-foyer' | 'intimate-gallery';

export const DEFAULT_FLOOR = 1;

export interface ExhibitItem {
  id: string;
  roomId?: string;
  code: string;
  title: string;
  dateLabel: string;
  locationLabel: string;
  caption: string;
  mediaType: ExhibitMediaType;
  aspectRatio: ExhibitAspectRatio;
  src?: string;
  posterUrl?: string;
  storagePublicId?: string;
  sortOrder?: number;
}

export interface RoomConfig {
  id: string;
  index: number;
  type: RoomType;
  floor?: number;
  code: string;
  title: string;
  subtitle: string;
  locationTag: string;
  dateRange: string;
  themeMood: RoomThemeMood;
  sortOrder?: number;
  exhibits: ExhibitItem[];
}

export const ROOMS_CONFIG: RoomConfig[] = [
  {
    id: 'wing-a-sample',
    index: 1,
    type: 'gallery-wing',
    floor: DEFAULT_FLOOR,
    code: 'WING 01',
    title: 'SAMPLE ARCHIVE I',
    subtitle: 'West Gallery Exhibition Template',
    locationTag: 'FLOOR 01 — WEST GALLERY',
    dateRange: 'SANDBOX 01',
    themeMood: 'intimate-gallery',
    exhibits: [
      {
        id: 'wing-a-ex-01',
        code: 'W1-01',
        title: 'SLOT 01 — PORTRAIT ARCHIVE',
        dateLabel: 'UNSCHEDULED',
        locationLabel: 'WEST ALCOVE — 4:5 PORTRAIT',
        caption:
          'Vertical wall alcove proportioned for 4:5 archival photography and accompanying curatorial notes.',
        mediaType: 'image',
        aspectRatio: '4:5',
      },
      {
        id: 'wing-a-ex-02',
        code: 'W1-02',
        title: 'SLOT 02 — MOTION ARCHIVE',
        dateLabel: 'UNSCHEDULED',
        locationLabel: 'EAST ALCOVE — 16:9 MOTION',
        caption:
          'Widescreen wall alcove calibrated for 16:9 moving-image reels with synchronized poster framing.',
        mediaType: 'video',
        aspectRatio: '16:9',
      },
      {
        id: 'wing-a-ex-03',
        code: 'W1-03',
        title: 'SLOT 03 — SQUARE ARCHIVE',
        dateLabel: 'UNSCHEDULED',
        locationLabel: 'WEST ALCOVE — 1:1 SQUARE',
        caption:
          'Balanced 1:1 gallery recess prepared for square-format archival prints or contact sheets.',
        mediaType: 'image',
        aspectRatio: '1:1',
      },
    ],
  },
  {
    id: 'wing-b-sample',
    index: 2,
    type: 'gallery-wing',
    floor: DEFAULT_FLOOR,
    code: 'WING 02',
    title: 'SAMPLE ARCHIVE II',
    subtitle: 'East Gallery Exhibition Template',
    locationTag: 'FLOOR 01 — EAST GALLERY',
    dateRange: 'SANDBOX 02',
    themeMood: 'intimate-gallery',
    exhibits: [
      {
        id: 'wing-b-ex-01',
        code: 'W2-01',
        title: 'SLOT 01 — WIDESCREEN ARCHIVE',
        dateLabel: 'UNSCHEDULED',
        locationLabel: 'WEST ALCOVE — 16:9 LANDSCAPE',
        caption:
          'Panoramic 16:9 gallery recess calibrated for architectural landscapes and horizon studies.',
        mediaType: 'image',
        aspectRatio: '16:9',
      },
      {
        id: 'wing-b-ex-02',
        code: 'W2-02',
        title: 'SLOT 02 — PORTRAIT ARCHIVE',
        dateLabel: 'UNSCHEDULED',
        locationLabel: 'EAST ALCOVE — 4:5 PORTRAIT',
        caption:
          'Companion 4:5 portrait alcove configured for paired archival plates and sequence continuity.',
        mediaType: 'image',
        aspectRatio: '4:5',
      },
    ],
  },
];

export const ALL_EXHIBITS: ExhibitItem[] = ROOMS_CONFIG.flatMap(
  (room) => room.exhibits
);

export function getRoomById(
  roomId: string | null | undefined
): RoomConfig | undefined {
  if (!roomId) return undefined;
  return ROOMS_CONFIG.find((room) => room.id === roomId);
}

export function getExhibitById(
  exhibitId: string | null | undefined
): ExhibitItem | undefined {
  if (!exhibitId) return undefined;
  return ALL_EXHIBITS.find((exhibit) => exhibit.id === exhibitId);
}

export function getRoomsByFloor(floor: number = DEFAULT_FLOOR): RoomConfig[] {
  return ROOMS_CONFIG.filter(
    (room) => (room.floor ?? DEFAULT_FLOOR) === floor
  );
}
