import {
  ExhibitAspectRatio,
  ExhibitItem,
  ROOMS_CONFIG,
  RoomConfig,
  RoomType,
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

export interface ComputedExhibit {
  id: string;
  roomId: string;
  index: number;
  item: ExhibitItem;
  side: WallSide;
  position: Vec3;
  rotationY: number;
  rotation: Vec3;
  dimensions: FrameDimensions;
  cameraPos: Vec3;
  lookAt: Vec3;
  inspectCameraPos: Vec3;
  inspectLookAt: Vec3;
  scrollProgress: number;
}

export interface ComputedRoom {
  id: string;
  index: number;
  type: RoomType;
  config: RoomConfig;
  zStart: number;
  zEnd: number;
  zCenter: number;
  length: number;
  width: number;
  height: number;
  origin: Vec3;
  dimensions: Vec3;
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
  rooms: ComputedRoom[];
  corridors: ComputedCorridor[];
  exhibits: ComputedExhibit[];
  wishlistPortal: ComputedWishlistPortal | null;
  cameraWaypoints: ComputedCameraWaypoint[];
  totalLength: number;
}

export function getFrameDimensions(
  aspectRatio: ExhibitAspectRatio
): FrameDimensions {
  return ASPECT_RATIO_DIMENSIONS[aspectRatio];
}

interface RawWaypoint {
  position: Vec3;
  lookAt: Vec3;
  roomId: string;
  exhibitId?: string;
  isEndAnchor?: boolean;
}

export function computeMuseumLayout(
  rooms: readonly RoomConfig[]
): MuseumLayout {
  if (rooms.length === 0) {
    return {
      rooms: [],
      corridors: [],
      exhibits: [],
      wishlistPortal: null,
      cameraWaypoints: [],
      totalLength: 0,
    };
  }

  const computedRooms: ComputedRoom[] = [];
  const computedCorridors: ComputedCorridor[] = [];
  const allExhibits: ComputedExhibit[] = [];

  let cursorZ = 0;

  for (let r = 0; r < rooms.length; r++) {
    const config = rooms[r];
    const isEmptyFoyer =
      config.type === 'foyer' && config.exhibits.length === 0;
    const length = isEmptyFoyer
      ? FOYER_LENGTH
      : ENTRY_ZONE_LENGTH +
        Math.max(1, config.exhibits.length) * BAY_SPACING +
        EXIT_ZONE_LENGTH;

    const zStart = cursorZ;
    const zEnd = zStart - length;
    const zCenter = (zStart + zEnd) / 2;
    const wallX = ROOM_WIDTH / 2 - WALL_FRAME_INSET;

    const roomExhibits: ComputedExhibit[] = config.exhibits.map((item, i) => {
      const side: WallSide = i % 2 === 0 ? 'left' : 'right';
      const frameX = side === 'left' ? -wallX : wallX;
      const rotationY = side === 'left' ? Math.PI / 2 : -Math.PI / 2;
      const exhibitZ = zStart - ENTRY_ZONE_LENGTH - (i + 0.5) * BAY_SPACING;

      const position: Vec3 = [frameX, EXHIBIT_CENTER_Y, exhibitZ];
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
        CAMERA_EYE_Y,
        exhibitZ,
      ];
      const lookAt: Vec3 = [frameX, EXHIBIT_CENTER_Y, exhibitZ];

      const inspectCameraPos: Vec3 = [
        frameX + inwardSign * inspectDist,
        EXHIBIT_CENTER_Y,
        exhibitZ,
      ];
      const inspectLookAt: Vec3 = [frameX, EXHIBIT_CENTER_Y, exhibitZ];

      return {
        id: item.id,
        roomId: config.id,
        index: i,
        item,
        side,
        position,
        rotationY,
        rotation,
        dimensions,
        cameraPos,
        lookAt,
        inspectCameraPos,
        inspectLookAt,
        scrollProgress: 0,
      };
    });

    const computedRoom: ComputedRoom = {
      id: config.id,
      index: config.index,
      type: config.type,
      config,
      zStart,
      zEnd,
      zCenter,
      length,
      width: ROOM_WIDTH,
      height: ROOM_HEIGHT,
      origin: [0, 0, zCenter],
      dimensions: [ROOM_WIDTH, ROOM_HEIGHT, length],
      scrollStart: 0,
      scrollEnd: 1,
      exhibits: roomExhibits,
    };

    computedRooms.push(computedRoom);
    allExhibits.push(...roomExhibits);

    if (r < rooms.length - 1) {
      const nextRoom = rooms[r + 1];
      const corridorStart = zEnd;
      const corridorEnd = corridorStart - CORRIDOR_LENGTH;
      computedCorridors.push({
        id: `corridor-${config.id}-to-${nextRoom.id}`,
        fromRoomId: config.id,
        toRoomId: nextRoom.id,
        zStart: corridorStart,
        zEnd: corridorEnd,
        zCenter: (corridorStart + corridorEnd) / 2,
        length: CORRIDOR_LENGTH,
        width: CORRIDOR_WIDTH,
        height: CORRIDOR_HEIGHT,
      });
      cursorZ = corridorEnd;
    } else {
      cursorZ = zEnd;
    }
  }

  const firstRoom = computedRooms[0];
  const lastRoom = computedRooms[computedRooms.length - 1];
  const totalLength = Math.abs(lastRoom.zEnd - firstRoom.zStart);

  for (let r = 0; r < computedRooms.length; r++) {
    const room = computedRooms[r];
    if (r === 0) {
      room.scrollStart = 0;
    } else {
      const prevCorridor = computedCorridors[r - 1];
      room.scrollStart =
        totalLength > 0
          ? (firstRoom.zStart - prevCorridor.zCenter) / totalLength
          : 0;
    }

    if (r === computedRooms.length - 1) {
      room.scrollEnd = 1;
    } else {
      const nextCorridor = computedCorridors[r];
      room.scrollEnd =
        totalLength > 0
          ? (firstRoom.zStart - nextCorridor.zCenter) / totalLength
          : 1;
    }
  }

  const wishlistPortal: ComputedWishlistPortal = {
    roomId: lastRoom.id,
    wallZ: lastRoom.zEnd,
    position: [0, 0, lastRoom.zEnd + PORTAL_WALL_OFFSET],
    width: PORTAL_WIDTH,
    height: PORTAL_HEIGHT,
    cameraPos: [0, CAMERA_EYE_Y, lastRoom.zEnd + PORTAL_CAMERA_OFFSET],
    lookAt: [0, 1.85, lastRoom.zEnd],
  };

  const endZ = wishlistPortal.cameraPos[2];
  const rawWaypoints: RawWaypoint[] = [];

  for (let r = 0; r < computedRooms.length; r++) {
    const room = computedRooms[r];

    if (r === 0) {
      const entryZ = Math.max(endZ + 1.0, room.zStart - 1.5);
      rawWaypoints.push({
        position: [0, CAMERA_EYE_Y, entryZ],
        lookAt: [0, 1.85, room.zStart - Math.min(room.length * 0.85, 9.0)],
        roomId: room.id,
      });

      if (room.exhibits.length === 0) {
        const midZ = room.zCenter;
        if (midZ > endZ + 1.0 && entryZ - midZ >= 0.75) {
          rawWaypoints.push({
            position: [0, CAMERA_EYE_Y, midZ],
            lookAt: [0, 1.78, room.zEnd - 2.0],
            roomId: room.id,
          });
        }
      }
    } else {
      const wingEntryZ = room.zStart - Math.min(1.8, ENTRY_ZONE_LENGTH * 0.45);
      if (wingEntryZ > endZ + 0.75) {
        rawWaypoints.push({
          position: [0, CAMERA_EYE_Y, wingEntryZ],
          lookAt: [0, 1.8, room.zStart - Math.min(room.length * 0.65, 10.0)],
          roomId: room.id,
        });
      }
    }

    for (const exhibit of room.exhibits) {
      rawWaypoints.push({
        position: exhibit.cameraPos,
        lookAt: exhibit.lookAt,
        roomId: room.id,
        exhibitId: exhibit.id,
      });
    }

    if (r < computedCorridors.length) {
      const corridor = computedCorridors[r];
      const nextRoom = computedRooms[r + 1];
      if (corridor.zCenter > endZ + 0.75) {
        rawWaypoints.push({
          position: [0, CAMERA_EYE_Y, corridor.zCenter],
          lookAt: [0, 1.75, nextRoom.zStart - 6.0],
          roomId: nextRoom.id,
        });
      }
    }
  }

  rawWaypoints.push({
    position: wishlistPortal.cameraPos,
    lookAt: wishlistPortal.lookAt,
    roomId: lastRoom.id,
    isEndAnchor: true,
  });

  // Ensure strictly decreasing Z ordering so progress is strictly monotonic in [0, 1].
  const filteredWaypoints: RawWaypoint[] = [];
  for (const wp of rawWaypoints) {
    if (filteredWaypoints.length === 0) {
      filteredWaypoints.push(wp);
      continue;
    }

    if (wp.isEndAnchor) {
      while (
        filteredWaypoints.length > 1 &&
        filteredWaypoints[filteredWaypoints.length - 1].position[2] -
          wp.position[2] <
          0.5
      ) {
        filteredWaypoints.pop();
      }
      filteredWaypoints.push(wp);
      continue;
    }

    const prevZ = filteredWaypoints[filteredWaypoints.length - 1].position[2];
    if (prevZ - wp.position[2] >= 0.5 && wp.position[2] - endZ >= 0.5) {
      filteredWaypoints.push(wp);
    }
  }

  const startZ = filteredWaypoints[0].position[2];
  const lastWpZ = filteredWaypoints[filteredWaypoints.length - 1].position[2];
  const zSpan = Math.max(0.0001, startZ - lastWpZ);

  const cameraWaypoints: ComputedCameraWaypoint[] = filteredWaypoints.map(
    (wp, idx) => {
      let progress = (startZ - wp.position[2]) / zSpan;
      if (idx === 0) progress = 0;
      if (idx === filteredWaypoints.length - 1) progress = 1;
      return {
        progress,
        position: wp.position,
        lookAt: wp.lookAt,
        roomId: wp.roomId,
        exhibitId: wp.exhibitId,
      };
    }
  );

  const progressByExhibitId = new Map<string, number>();
  for (const wp of cameraWaypoints) {
    if (wp.exhibitId) {
      progressByExhibitId.set(wp.exhibitId, wp.progress);
    }
  }
  for (const exhibit of allExhibits) {
    const wpProgress = progressByExhibitId.get(exhibit.id);
    if (wpProgress !== undefined) {
      exhibit.scrollProgress = wpProgress;
    } else {
      const fallback = (startZ - exhibit.position[2]) / zSpan;
      exhibit.scrollProgress = Math.min(1, Math.max(0, fallback));
    }
  }

  return {
    rooms: computedRooms,
    corridors: computedCorridors,
    exhibits: allExhibits,
    wishlistPortal,
    cameraWaypoints,
    totalLength,
  };
}

export const MUSEUM_LAYOUT: MuseumLayout = computeMuseumLayout(ROOMS_CONFIG);

export function getComputedRoomById(
  roomId: string,
  layout: MuseumLayout = MUSEUM_LAYOUT
): ComputedRoom | undefined {
  return layout.rooms.find((room) => room.id === roomId);
}

export function getComputedRoomByScrollProgress(
  progress: number,
  layout: MuseumLayout = MUSEUM_LAYOUT
): ComputedRoom | undefined {
  if (layout.rooms.length === 0) return undefined;
  const clamped = Math.min(1, Math.max(0, progress));
  const match = layout.rooms.find(
    (room) => clamped >= room.scrollStart && clamped <= room.scrollEnd
  );
  return match ?? layout.rooms[0];
}

export function getComputedExhibitById(
  exhibitId: string,
  layout: MuseumLayout = MUSEUM_LAYOUT
): ComputedExhibit | undefined {
  return layout.exhibits.find((exhibit) => exhibit.id === exhibitId);
}
