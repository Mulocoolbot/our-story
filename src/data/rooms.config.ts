export type ExhibitMediaType = 'image' | 'video';

export type ExhibitAspectRatio = '4:5' | '16:9' | '1:1' | '9:16';

export type RoomType = 'foyer' | 'gallery-wing';

export type RoomThemeMood = 'twilight-foyer' | 'intimate-gallery';

export interface ExhibitItem {
  id: string;
  code: string;
  title: string;
  dateLabel: string;
  locationLabel: string;
  caption: string;
  mediaType: ExhibitMediaType;
  aspectRatio: ExhibitAspectRatio;
  src?: string;
  posterUrl?: string;
}

export interface RoomConfig {
  id: string;
  index: number;
  type: RoomType;
  code: string;
  title: string;
  subtitle: string;
  locationTag: string;
  dateRange: string;
  themeMood: RoomThemeMood;
  exhibits: ExhibitItem[];
}

export const ROOMS_CONFIG: RoomConfig[] = [
  {
    id: 'room-00-foyer',
    index: 0,
    type: 'foyer',
    code: 'ROOM 00',
    title: 'PROLOGUE FOYER',
    subtitle: 'The Prologue Foyer',
    locationTag: 'EXHIBITION THRESHOLD',
    dateRange: 'PROLOGUE',
    themeMood: 'twilight-foyer',
    exhibits: [],
  },
  {
    id: 'room-01-gallery',
    index: 1,
    type: 'gallery-wing',
    code: 'ROOM 01',
    title: 'SAMPLE GALLERY WING',
    subtitle: 'Curated Spatial Exhibition Template',
    locationTag: 'CURATED LOCATION TEMPLATE',
    dateRange: 'ARCHIVE SERIES 01',
    themeMood: 'intimate-gallery',
    exhibits: [
      {
        id: 'exhibit-01',
        code: 'EX-01',
        title: 'SLOT 01 — PORTRAIT ARCHIVE',
        dateLabel: 'UNSCHEDULED',
        locationLabel: 'WEST ALCOVE — 4:5 PORTRAIT',
        caption:
          'Vertical wall alcove proportioned for 4:5 archival photography and accompanying curatorial notes.',
        mediaType: 'image',
        aspectRatio: '4:5',
      },
      {
        id: 'exhibit-02',
        code: 'EX-02',
        title: 'SLOT 02 — MOTION ARCHIVE',
        dateLabel: 'UNSCHEDULED',
        locationLabel: 'EAST ALCOVE — 16:9 MOTION',
        caption:
          'Widescreen wall alcove calibrated for 16:9 moving-image reels with synchronized poster framing.',
        mediaType: 'video',
        aspectRatio: '16:9',
      },
      {
        id: 'exhibit-03',
        code: 'EX-03',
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
];

export const ALL_EXHIBITS: ExhibitItem[] = ROOMS_CONFIG.flatMap(
  (room) => room.exhibits
);

export function getRoomById(roomId: string): RoomConfig | undefined {
  return ROOMS_CONFIG.find((room) => room.id === roomId);
}

export function getExhibitById(exhibitId: string): ExhibitItem | undefined {
  return ALL_EXHIBITS.find((exhibit) => exhibit.id === exhibitId);
}
