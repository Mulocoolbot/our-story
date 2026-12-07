import {
  DEFAULT_FLOOR,
  type ExhibitAspectRatio,
  type ExhibitItem,
  ROOMS_CONFIG,
  type RoomConfig,
  type RoomType,
} from '@/data/rooms.config';

export type Vec3 = [number, number, number];
export type WallSide = 'left' | 'right';

export interface FrameDimensions {
  width: number;
  height: number;
}

export const CORRIDOR_LENGTH = 4.2;
export const CORRIDOR_WIDTH = 3.8;
export const CORRIDOR_HEIGHT = 3.6;

export const ROOM_WIDTH = 9.6;
export const ROOM_HEIGHT = 5.4;
export const FOYER_LENGTH = 10.0;
export const BAY_SPACING = 6.5;
export const ENTRY_ZONE_LENGTH = 4.2;
export const EXIT_ZONE_LENGTH = 5.0;

export const WALL_FRAME_INSET = 0.14;
export const EXHIBIT_CENTER_Y = 1.9;
export const CAMERA_EYE_Y = 1.72;

export const EXTERIOR_Z_START = 20;
export const EXTERIOR_Z_END = 6;
export const EXTERIOR_WIDTH = 28;
export const EXTERIOR_CAMERA_START: Vec3 = [0, 1.75, 19.5];
export const EXTERIOR_CAMERA_LOOK_AT: Vec3 = [0, 2.8, 6];

export const HUB_Z_START = 6;
export const HUB_Z_END = -10;
export const HUB_WIDTH = 16;
export const HUB_HEIGHT = 6.4;
export const HUB_MAP_POSITION: Vec3 = [0, 1.65, -4.5];
export const HUB_CAMERA_POS: Vec3 = [0, 1.72, -0.8];
export const HUB_CAMERA_LOOK_AT: Vec3 = [0, 1.65, -4.5];

export const WING_X_SPACING = 20.0;
export const WING_CONNECTOR_GAP = 4.2;
export const WING_Z_START = HUB_Z_END - WING_CONNECTOR_GAP;
export const FLOOR_HEIGHT_STEP = 8.0;

export const PORTAL_WIDTH = 3.0;
export const PORTAL_HEIGHT = 3.4;
export const PORTAL_WALL_OFFSET = 0.06;
export const PORTAL_CAMERA_OFFSET = 4.4;

export const ASPECT_RATIO_DIMENSIONS: Record<
  ExhibitAspectRatio,
  FrameDimensions
> = {
  '4:5': { width: 1.76, height: 2.2 },
  '16:9': { width: 2.88, height: 1.62 },
  '1:1': { width: 1.96, height: 1.96 },
  '9:16': { width: 1.35, height: 2.4 },
};

export interface ComputedExteriorLayout {
  zStart: number;
  zEnd: number;
  zCenter: number;
  width: number;
  length: number;
  facadeZ: number;
  origin: Vec3;
  cameraStartPos: Vec3;
  cameraStartLookAt: Vec3;
}

export interface ComputedHubLayout {
  zStart: number;
  zEnd: number;
  zCenter: number;
  width: number;
  height: number;
  length: number;
  origin: Vec3;
  dimensions: Vec3;
  mapPosition: Vec3;
  mapRotationY: number;
  cameraPos: Vec3;
  cameraLookAt: Vec3;
}

export interface ComputedExhibit {
  id: string;
  roomId: string;
  index: number;
  item: ExhibitItem;
  side: WallSide;
  centerAxisZ: number;
  position: Vec3;
  rotationY: number;
  rotation: Vec3;
  dimensions: FrameDimensions;
  cameraPos: Vec3;
  lookAt: Vec3;
  inspectCameraPos: Vec3;
  inspectLookAt: Vec3;
  roomProgress: number;
  scrollProgress: number;
}

export interface ComputedRoom {
  id: string;
  index: number;
  type: RoomType;
  floor: number;
  centerX: number;
  floorY: number;
  config: RoomConfig;
  zStart: number;
  zEnd: number;
  zCenter: number;
  length: number;
  width: number;
  height: number;
  origin: Vec3;
  dimensions: Vec3;
  cameraStartZ: number;
  cameraEndZ: number;
  entryCameraPos: Vec3;
  entryCameraLookAt: Vec3;
  scrollStart: number;
  scrollEnd: number;
  exhibits: ComputedExhibit[];
}

export interface ComputedCorridor {
  id: string;
  fromRoomId: string;
  toRoomId: string;
  zStart: number;
  zEnd: number;
  zCenter: number;
  length: number;
  width: number;
  height: number;
}

export interface ComputedWishlistPortal {
  roomId: string;
  wallZ: number;
  position: Vec3;
  width: number;
  height: number;
  cameraPos: Vec3;
  lookAt: Vec3;
}

export interface ComputedCameraWaypoint {
  progress: number;
  position: Vec3;
  lookAt: Vec3;
  roomId: string;
  exhibitId?: string;
}

export interface MuseumLayout {
  exterior: ComputedExteriorLayout;
  hub: ComputedHubLayout;
  wings: ComputedRoom[];
  rooms: ComputedRoom[];
  corridors: ComputedCorridor[];
  exhibits: ComputedExhibit[];
  wishlistPortal: ComputedWishlistPortal | null;
  cameraWaypoints: ComputedCameraWaypoint[];
  totalLength: number;
}

export interface NearestExhibitResult {
  exhibitId: string | null;
  exhibitIndex: number | null;
  axisZ: number;
}

export function getFrameDimensions(
  aspectRatio: ExhibitAspectRatio
): FrameDimensions {
  return ASPECT_RATIO_DIMENSIONS[aspectRatio];
}

function buildExteriorLayout(): ComputedExteriorLayout {
  const length = EXTERIOR_Z_START - EXTERIOR_Z_END;
  const zCenter = (EXTERIOR_Z_START + EXTERIOR_Z_END) / 2;

  return {
    zStart: EXTERIOR_Z_START,
    zEnd: EXTERIOR_Z_END,
    zCenter,
    width: EXTERIOR_WIDTH,
    length,
    facadeZ: EXTERIOR_Z_END,
    origin: [0, 0, zCenter],
    cameraStartPos: [...EXTERIOR_CAMERA_START],
    cameraStartLookAt: [...EXTERIOR_CAMERA_LOOK_AT],
  };
}

function buildHubLayout(): ComputedHubLayout {
  const length = HUB_Z_START - HUB_Z_END;
  const zCenter = (HUB_Z_START + HUB_Z_END) / 2;

  return {
    zStart: HUB_Z_START,
    zEnd: HUB_Z_END,
    zCenter,
    width: HUB_WIDTH,
    height: HUB_HEIGHT,
    length,
    origin: [0, 0, zCenter],
    dimensions: [HUB_WIDTH, HUB_HEIGHT, length],
    mapPosition: [...HUB_MAP_POSITION],
    mapRotationY: 0,
    cameraPos: [...HUB_CAMERA_POS],
    cameraLookAt: [...HUB_CAMERA_LOOK_AT],
  };
}

function buildExteriorToHubWaypoints(
  exterior: ComputedExteriorLayout,
  hub: ComputedHubLayout
): ComputedCameraWaypoint[] {
  const thresholdPos: Vec3 = [0, CAMERA_EYE_Y, exterior.facadeZ];
  const thresholdLookAt: Vec3 = [...hub.mapPosition];
  const startZ = exterior.cameraStartPos[2];
  const endZ = hub.cameraPos[2];
  const zSpan = Math.max(0.0001, startZ - endZ);

  return [
    {
      progress: 0,
      position: [...exterior.cameraStartPos],
      lookAt: [...exterior.cameraStartLookAt],
      roomId: 'lobby-hub',
    },
    {
      progress: Math.min(1, Math.max(0, (startZ - thresholdPos[2]) / zSpan)),
      position: thresholdPos,
      lookAt: thresholdLookAt,
      roomId: 'lobby-hub',
    },
    {
      progress: 1,
      position: [...hub.cameraPos],
      lookAt: [...hub.cameraLookAt],
      roomId: 'lobby-hub',
    },
  ];
}

export function computeMuseumLayout(
  rooms: readonly RoomConfig[]
): MuseumLayout {
  const exterior = buildExteriorLayout();
  const hub = buildHubLayout();
  const cameraWaypoints = buildExteriorToHubWaypoints(exterior, hub);

  if (rooms.length === 0) {
    return {
      exterior,
      hub,
      wings: [],
      rooms: [],
      corridors: [],
      exhibits: [],
      wishlistPortal: null,
      cameraWaypoints,
      totalLength: exterior.length + hub.length,
    };
  }

  const roomsByFloor = new Map<number, RoomConfig[]>();
  for (const config of rooms) {
    const floor = config.floor ?? DEFAULT_FLOOR;
    const list = roomsByFloor.get(floor);
    if (list) {
      list.push(config);
    } else {
      roomsByFloor.set(floor, [config]);
    }
  }

  const slotPlacementById = new Map<
    string,
    { floor: number; centerX: number; floorY: number }
  >();
  for (const [floor, floorRooms] of roomsByFloor.entries()) {
    const count = floorRooms.length;
    const floorY = (floor - 1) * FLOOR_HEIGHT_STEP;

    for (let slotIdx = 0; slotIdx < count; slotIdx++) {
      const centerX = (slotIdx - (count - 1) / 2) * WING_X_SPACING;
      slotPlacementById.set(floorRooms[slotIdx].id, {
        floor,
        centerX,
        floorY,
      });
    }
  }

  const computedWings: ComputedRoom[] = [];
  const allExhibits: ComputedExhibit[] = [];
  let minZEnd = HUB_Z_END;

  for (const config of rooms) {
    const placement = slotPlacementById.get(config.id) ?? {
      floor: config.floor ?? DEFAULT_FLOOR,
      centerX: 0,
      floorY: 0,
    };
    const { floor, centerX, floorY } = placement;

    const length =
      ENTRY_ZONE_LENGTH +
      Math.max(1, config.exhibits.length) * BAY_SPACING +
      EXIT_ZONE_LENGTH;

    const zStart = WING_Z_START;
    const zEnd = zStart - length;
    const zCenter = (zStart + zEnd) / 2;
    minZEnd = Math.min(minZEnd, zEnd);

    const cameraStartZ = zStart - Math.min(2.0, ENTRY_ZONE_LENGTH * 0.48);
    const cameraEndZ = zEnd + Math.min(3.5, EXIT_ZONE_LENGTH * 0.7);
    const roomCameraZSpan = Math.max(0.0001, cameraStartZ - cameraEndZ);

    const wallOffset = ROOM_WIDTH / 2 - WALL_FRAME_INSET;
    const frameY = floorY + EXHIBIT_CENTER_Y;
    const eyeY = floorY + CAMERA_EYE_Y;

    const roomExhibits: ComputedExhibit[] = config.exhibits.map((item, i) => {
      const side: WallSide = i % 2 === 0 ? 'left' : 'right';
      const frameX =
        side === 'left' ? centerX - wallOffset : centerX + wallOffset;
      const rotationY = side === 'left' ? Math.PI / 2 : -Math.PI / 2;
      const centerAxisZ =
        zStart - ENTRY_ZONE_LENGTH - (i + 0.5) * BAY_SPACING;

      const position: Vec3 = [frameX, frameY, centerAxisZ];
      const rotation: Vec3 = [0, rotationY, 0];
      const dimensions = getFrameDimensions(item.aspectRatio);
      const inwardSign = side === 'left' ? 1 : -1;

      const browseDist = Math.min(
        4.8,
        Math.max(4.1, dimensions.width * 1.45, dimensions.height * 1.85)
      );
      const inspectDist = Math.min(
        3.9,
        Math.max(2.5, dimensions.width * 1.05, dimensions.height * 1.35)
      );

      const cameraPos: Vec3 = [
        frameX + inwardSign * browseDist,
        eyeY,
        centerAxisZ,
      ];
      const lookAt: Vec3 = [frameX, frameY, centerAxisZ];

      const inspectCameraPos: Vec3 = [
        frameX + inwardSign * inspectDist,
        frameY,
        centerAxisZ,
      ];
      const inspectLookAt: Vec3 = [frameX, frameY, centerAxisZ];

      const roomProgress = Math.min(
        1,
        Math.max(0, (cameraStartZ - centerAxisZ) / roomCameraZSpan)
      );

      return {
        id: item.id,
        roomId: config.id,
        index: i,
        item,
        side,
        centerAxisZ,
        position,
        rotationY,
        rotation,
        dimensions,
        cameraPos,
        lookAt,
        inspectCameraPos,
        inspectLookAt,
        roomProgress,
        scrollProgress: roomProgress,
      };
    });

    const entryCameraPos: Vec3 = [centerX, eyeY, cameraStartZ];
    const entryCameraLookAt: Vec3 = [
      centerX,
      floorY + 1.85,
      zStart - Math.min(length * 0.6, 10.0),
    ];

    const computedWing: ComputedRoom = {
      id: config.id,
      index: config.index,
      type: config.type,
      floor,
      centerX,
      floorY,
      config,
      zStart,
      zEnd,
      zCenter,
      length,
      width: ROOM_WIDTH,
      height: ROOM_HEIGHT,
      origin: [centerX, floorY, zCenter],
      dimensions: [ROOM_WIDTH, ROOM_HEIGHT, length],
      cameraStartZ,
      cameraEndZ,
      entryCameraPos,
      entryCameraLookAt,
      scrollStart: 0,
      scrollEnd: 1,
      exhibits: roomExhibits,
    };

    computedWings.push(computedWing);
    allExhibits.push(...roomExhibits);
  }

  const lastWing = computedWings[computedWings.length - 1];
  const wishlistPortal: ComputedWishlistPortal = {
    roomId: lastWing.id,
    wallZ: lastWing.zEnd,
    position: [
      lastWing.centerX,
      lastWing.floorY,
      lastWing.zEnd + PORTAL_WALL_OFFSET,
    ],
    width: PORTAL_WIDTH,
    height: PORTAL_HEIGHT,
    cameraPos: [
      lastWing.centerX,
      lastWing.floorY + CAMERA_EYE_Y,
      lastWing.zEnd + PORTAL_CAMERA_OFFSET,
    ],
    lookAt: [lastWing.centerX, lastWing.floorY + 1.85, lastWing.zEnd],
  };

  return {
    exterior,
    hub,
    wings: computedWings,
    rooms: computedWings,
    corridors: [],
    exhibits: allExhibits,
    wishlistPortal,
    cameraWaypoints,
    totalLength: Math.abs(minZEnd - exterior.zStart),
  };
}

export const MUSEUM_LAYOUT: MuseumLayout = computeMuseumLayout(ROOMS_CONFIG);

export function getComputedRoomById(
  roomId: string | null | undefined,
  layout: MuseumLayout = MUSEUM_LAYOUT
): ComputedRoom | undefined {
  if (!roomId) return undefined;
  return layout.wings.find((room) => room.id === roomId);
}

export function getComputedRoomByScrollProgress(
  progress: number,
  layout: MuseumLayout = MUSEUM_LAYOUT
): ComputedRoom | undefined {
  if (layout.wings.length === 0) return undefined;
  const clamped = Math.min(1, Math.max(0, progress));
  const match = layout.wings.find(
    (room) => clamped >= room.scrollStart && clamped <= room.scrollEnd
  );
  return match ?? layout.wings[0];
}

export function getComputedExhibitById(
  exhibitId: string | null | undefined,
  layout: MuseumLayout = MUSEUM_LAYOUT
): ComputedExhibit | undefined {
  if (!exhibitId) return undefined;
  return layout.exhibits.find((exhibit) => exhibit.id === exhibitId);
}

export function getRoomAxisZAtProgress(
  room: ComputedRoom,
  roomScrollProgress: number
): number {
  const clamped = Math.min(1, Math.max(0, roomScrollProgress));
  return room.cameraStartZ + (room.cameraEndZ - room.cameraStartZ) * clamped;
}

export function getNearestExhibitInRoom(
  roomId: string | null | undefined,
  roomScrollProgress: number,
  layout: MuseumLayout = MUSEUM_LAYOUT
): NearestExhibitResult {
  const room = getComputedRoomById(roomId, layout);
  if (!room) {
    return {
      exhibitId: null,
      exhibitIndex: null,
      axisZ: 0,
    };
  }

  const axisZ = getRoomAxisZAtProgress(room, roomScrollProgress);
  let bestExhibit: ComputedExhibit | undefined;
  let bestDist = Infinity;

  for (const exhibit of room.exhibits) {
    const dist = Math.abs(axisZ - exhibit.centerAxisZ);
    if (dist < bestDist) {
      bestDist = dist;
      bestExhibit = exhibit;
    }
  }

  if (bestExhibit && bestDist <= BAY_SPACING * 0.55) {
    return {
      exhibitId: bestExhibit.id,
      exhibitIndex: bestExhibit.index,
      axisZ,
    };
  }

  return {
    exhibitId: null,
    exhibitIndex: null,
    axisZ,
  };
}
