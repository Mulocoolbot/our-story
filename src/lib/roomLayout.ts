import * as THREE from 'three';
import {
  DEFAULT_FLOOR,
  type ExhibitAspectRatio,
  type ExhibitItem,
  ROOMS_CONFIG,
  type RoomConfig,
  type RoomType,
} from '@/data/rooms.config';
import {
  type AABB,
  CAMERA_RADIUS,
  type SpatialWorldBounds,
  type WalkableVolume,
  clampInspectPosition,
} from '@/lib/spatialCollision';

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
export const FLOOR_HEIGHT = FLOOR_HEIGHT_STEP;

export const PORTAL_WIDTH = 3.0;
export const PORTAL_HEIGHT = 3.4;
export const PORTAL_WALL_OFFSET = 0.06;
export const PORTAL_CAMERA_OFFSET = 4.4;

const FACADE_WIDTH = 22.0;
const FACADE_HEIGHT = 7.3;
const FACADE_THICKNESS = 0.7;
const EXTERIOR_PORTAL_WIDTH = 4.6;
const EXTERIOR_PORTAL_HEIGHT = 4.2;
const EXTERIOR_PILLAR_XS = [-6.8, -3.1, 3.1, 6.8] as const;
const EXTERIOR_PILLAR_Z_OFFSET = 0.68;
const EXTERIOR_PILLAR_HALF_SIZE = 0.4;
const EXTERIOR_PILLAR_HEIGHT = 6.66;

export const HUB_PORTAL_HEIGHT = 3.5;
export const HUB_BENCH_WIDTH = 0.76;
export const HUB_BENCH_HEIGHT = 0.46;
export const HUB_BENCH_LENGTH = 2.6;
export const HUB_BENCH_X_OFFSET = 5.4;
export const HUB_BENCH_LOCAL_Z = 1.2;
const WALL_THICKNESS = 0.36;
const DIRECTORY_MAP_HALF_WIDTH = 1.38;
const DIRECTORY_MAP_HALF_DEPTH = 0.36;
const DIRECTORY_MAP_HEIGHT = 2.72;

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

export interface ComputedConnectorCorridor {
  zoneId: string;
  roomId: string;
  floor: number;
  floorY: number;
  minX: number;
  maxX: number;
  zSouth: number;
  zNorth: number;
  height: number;
  hubDoorCenterX: number;
  hubDoorWidth: number;
  hubDoorHeight: number;
  wingDoorCenterX: number;
  wingDoorWidth: number;
  wingDoorHeight: number;
  hasHubPortalFrame: boolean;
}

export interface ComputedRoom {
  id: string;
  index: number;
  type: RoomType;
  floor: number;
  centerX: number;
  floorY: number;
  floorElevationY: number;
  doorwayWaypoint: Vec3;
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
  connectorCorridor: ComputedConnectorCorridor;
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
  spatialBounds: SpatialWorldBounds;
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

export function getHubPortalPlacements(count: number): {
  xs: number[];
  portalWidth: number;
} {
  if (count <= 0) {
    return { xs: [], portalWidth: 2.6 };
  }
  if (count === 1) {
    return { xs: [0], portalWidth: 2.8 };
  }
  if (count === 2) {
    return { xs: [-4.4, 4.4], portalWidth: 2.6 };
  }
  const minX = -5.2;
  const maxX = 4.4;
  const portalWidth = Math.min(2.6, 9.6 / count - 0.55);
  const xs = Array.from(
    { length: count },
    (_, idx) => minX + (idx / (count - 1)) * (maxX - minX)
  );
  return { xs, portalWidth };
}

function buildSpatialWorldBounds(
  exterior: ComputedExteriorLayout,
  hub: ComputedHubLayout,
  wings: readonly ComputedRoom[]
): SpatialWorldBounds {
  const walkableVolumes: WalkableVolume[] = [];
  const obstacles: AABB[] = [];

  walkableVolumes.push({
    zoneId: 'exterior',
    floor: DEFAULT_FLOOR,
    bounds: {
      id: 'walkable-exterior',
      minX: -12.2,
      maxX: 12.2,
      minY: -0.36,
      maxY: 12.0,
      minZ: exterior.zEnd - CAMERA_RADIUS,
      maxZ: exterior.zStart + CAMERA_RADIUS + 0.8,
    },
  });

  walkableVolumes.push({
    zoneId: 'hub',
    floor: DEFAULT_FLOOR,
    bounds: {
      id: 'walkable-hub',
      minX: -hub.width / 2,
      maxX: hub.width / 2,
      minY: 0,
      maxY: hub.height,
      minZ: hub.zEnd,
      maxZ: hub.zStart + CAMERA_RADIUS,
    },
  });

  const hasUpperFloor = wings.some((wing) => wing.floor >= 2);
  if (hasUpperFloor) {
    walkableVolumes.push({
      zoneId: 'stair-f1-f2',
      floor: DEFAULT_FLOOR,
      bounds: {
        id: 'walkable-stair-f1-f2',
        minX: 5.4,
        maxX: 7.26,
        minY: 0,
        maxY: FLOOR_HEIGHT + CORRIDOR_HEIGHT,
        minZ: hub.zEnd - 2 * CAMERA_RADIUS,
        maxZ: -4.4,
      },
    });
  }

  // Exterior facade walls framing the grand entrance portal
  const facadeHalfW = FACADE_WIDTH / 2;
  const portalHalfW = EXTERIOR_PORTAL_WIDTH / 2;
  const facadeHalfT = FACADE_THICKNESS / 2;
  const facadeMinZ = exterior.facadeZ - facadeHalfT;
  const facadeMaxZ = exterior.facadeZ + facadeHalfT;

  obstacles.push(
    {
      id: 'obstacle-facade-wall-left',
      minX: -facadeHalfW,
      maxX: -portalHalfW,
      minY: 0,
      maxY: FACADE_HEIGHT,
      minZ: facadeMinZ,
      maxZ: facadeMaxZ,
    },
    {
      id: 'obstacle-facade-wall-right',
      minX: portalHalfW,
      maxX: facadeHalfW,
      minY: 0,
      maxY: FACADE_HEIGHT,
      minZ: facadeMinZ,
      maxZ: facadeMaxZ,
    },
    {
      id: 'obstacle-facade-lintel',
      minX: -portalHalfW,
      maxX: portalHalfW,
      minY: EXTERIOR_PORTAL_HEIGHT,
      maxY: FACADE_HEIGHT,
      minZ: facadeMinZ,
      maxZ: facadeMaxZ,
    }
  );

  // Exterior 4 main facade pillars
  const pillarCenterZ = exterior.facadeZ + EXTERIOR_PILLAR_Z_OFFSET;
  EXTERIOR_PILLAR_XS.forEach((px, idx) => {
    obstacles.push({
      id: `obstacle-facade-pillar-${idx}`,
      minX: px - EXTERIOR_PILLAR_HALF_SIZE,
      maxX: px + EXTERIOR_PILLAR_HALF_SIZE,
      minY: 0,
      maxY: EXTERIOR_PILLAR_HEIGHT,
      minZ: pillarCenterZ - EXTERIOR_PILLAR_HALF_SIZE,
      maxZ: pillarCenterZ + EXTERIOR_PILLAR_HALF_SIZE,
    });
  });

  // Hub side walls and corner pilasters (world coordinates)
  const hubHalfW = hub.width / 2;
  obstacles.push(
    {
      id: 'obstacle-hub-wall-west',
      minX: -hubHalfW - WALL_THICKNESS,
      maxX: -hubHalfW,
      minY: 0,
      maxY: hub.height,
      minZ: hub.zEnd,
      maxZ: facadeMinZ,
    },
    {
      id: 'obstacle-hub-wall-east',
      minX: hubHalfW,
      maxX: hubHalfW + WALL_THICKNESS,
      minY: 0,
      maxY: hub.height,
      minZ: hub.zEnd,
      maxZ: facadeMinZ,
    }
  );

  const pilasterX = hubHalfW - 0.45;
  const pilasterHalf = 0.29;
  const hubFrontPilasterZ = hub.origin[2] + (7.65 - 0.5);
  const hubBackPilasterZ = hub.zEnd + 0.55;
  const hubPilasterCoords: Array<[number, number]> = [
    [-pilasterX, hubFrontPilasterZ],
    [pilasterX, hubFrontPilasterZ],
    [-pilasterX, hubBackPilasterZ],
    [pilasterX, hubBackPilasterZ],
  ];
  hubPilasterCoords.forEach(([px, pz], idx) => {
    obstacles.push({
      id: `obstacle-hub-pilaster-${idx}`,
      minX: px - pilasterHalf,
      maxX: px + pilasterHalf,
      minY: 0,
      maxY: hub.height,
      minZ: pz - pilasterHalf,
      maxZ: pz + pilasterHalf,
    });
  });

  // Centerpiece 3D Museum Directory Map
  obstacles.push({
    id: 'obstacle-directory-map',
    minX: hub.mapPosition[0] - DIRECTORY_MAP_HALF_WIDTH,
    maxX: hub.mapPosition[0] + DIRECTORY_MAP_HALF_WIDTH,
    minY: 0,
    maxY: DIRECTORY_MAP_HEIGHT,
    minZ: hub.mapPosition[2] - DIRECTORY_MAP_HALF_DEPTH,
    maxZ: hub.mapPosition[2] + DIRECTORY_MAP_HALF_DEPTH,
  });

  // Symmetrical stone gallery benches (aligned with scripts/blender/build_lobby_hub.py)
  const benchWorldZ = hub.origin[2] + HUB_BENCH_LOCAL_Z;
  const benchHalfW = HUB_BENCH_WIDTH / 2;
  const benchHalfL = HUB_BENCH_LENGTH / 2;
  obstacles.push(
    {
      id: 'obstacle-hub-bench-left',
      minX: -HUB_BENCH_X_OFFSET - benchHalfW,
      maxX: -HUB_BENCH_X_OFFSET + benchHalfW,
      minY: 0,
      maxY: HUB_BENCH_HEIGHT,
      minZ: benchWorldZ - benchHalfL,
      maxZ: benchWorldZ + benchHalfL,
      blockStandingBody: true,
    },
    {
      id: 'obstacle-hub-bench-right',
      minX: HUB_BENCH_X_OFFSET - benchHalfW,
      maxX: HUB_BENCH_X_OFFSET + benchHalfW,
      minY: 0,
      maxY: HUB_BENCH_HEIGHT,
      minZ: benchWorldZ - benchHalfL,
      maxZ: benchWorldZ + benchHalfL,
      blockStandingBody: true,
    }
  );

  // Hub back wall segmented around Floor 1 wing portals
  const floor1Wings = wings.filter((wing) => wing.floor === DEFAULT_FLOOR);
  const { xs: portalXs, portalWidth } = getHubPortalPlacements(
    floor1Wings.length
  );
  const effectivePortalHalfW = Math.max(
    portalWidth / 2,
    CAMERA_RADIUS + 0.25
  );
  const backWallMinZ = hub.zEnd - WALL_THICKNESS / 2;
  const backWallMaxZ = hub.zEnd + WALL_THICKNESS / 2;

  if (floor1Wings.length === 0) {
    obstacles.push({
      id: 'obstacle-hub-back-wall-0',
      minX: -hubHalfW,
      maxX: hubHalfW,
      minY: 0,
      maxY: hub.height,
      minZ: backWallMinZ,
      maxZ: backWallMaxZ,
    });
  } else {
    const portalOpenings = floor1Wings
      .map((wing, idx) => {
        const px = portalXs[idx] ?? 0;
        return {
          wingId: wing.id,
          minX: Math.max(-hubHalfW, px - effectivePortalHalfW),
          maxX: Math.min(hubHalfW, px + effectivePortalHalfW),
        };
      })
      .sort((a, b) => a.minX - b.minX);

    let cursorX = -hubHalfW;
    let wallSegmentIndex = 0;

    for (const opening of portalOpenings) {
      if (opening.minX > cursorX + 0.05) {
        obstacles.push({
          id: `obstacle-hub-back-wall-${wallSegmentIndex++}`,
          minX: cursorX,
          maxX: opening.minX,
          minY: 0,
          maxY: hub.height,
          minZ: backWallMinZ,
          maxZ: backWallMaxZ,
        });
      }

      const lintelMinX = Math.max(cursorX, opening.minX);
      if (opening.maxX > lintelMinX + 0.05) {
        obstacles.push({
          id: `obstacle-hub-portal-lintel-${opening.wingId}`,
          minX: lintelMinX,
          maxX: opening.maxX,
          minY: HUB_PORTAL_HEIGHT,
          maxY: hub.height,
          minZ: backWallMinZ,
          maxZ: backWallMaxZ,
        });
      }

      cursorX = Math.max(cursorX, opening.maxX);
    }

    if (cursorX < hubHalfW - 0.05) {
      obstacles.push({
        id: `obstacle-hub-back-wall-${wallSegmentIndex}`,
        minX: cursorX,
        maxX: hubHalfW,
        minY: 0,
        maxY: hub.height,
        minZ: backWallMinZ,
        maxZ: backWallMaxZ,
      });
    }
  }

  // Wing corridors, walkable room volumes, and wing structural obstacles
  const floor1PortalXById = new Map<string, number>();
  floor1Wings.forEach((wing, idx) => {
    floor1PortalXById.set(wing.id, portalXs[idx] ?? 0);
  });

  for (const room of wings) {
    const corridorHalfW = CORRIDOR_WIDTH / 2;
    const corridorMinX =
      room.floor === DEFAULT_FLOOR
        ? Math.min(
            (floor1PortalXById.get(room.id) ?? 0) - effectivePortalHalfW,
            room.centerX - corridorHalfW
          )
        : Math.min(room.centerX - corridorHalfW, 5.4);
    const corridorMaxX =
      room.floor === DEFAULT_FLOOR
        ? Math.max(
            (floor1PortalXById.get(room.id) ?? 0) + effectivePortalHalfW,
            room.centerX + corridorHalfW
          )
        : Math.max(room.centerX + corridorHalfW, 7.26);

    walkableVolumes.push({
      zoneId: `corridor-${room.id}`,
      floor: room.floor,
      bounds: {
        id: `walkable-corridor-${room.id}`,
        minX: corridorMinX,
        maxX: corridorMaxX,
        minY: room.floorElevationY,
        maxY: room.floorElevationY + CORRIDOR_HEIGHT,
        minZ: room.zStart - 2 * CAMERA_RADIUS,
        maxZ: hub.zEnd + 2 * CAMERA_RADIUS,
      },
    });

    const roomHalfW = room.width / 2;
    const roomMinX = room.centerX - roomHalfW;
    const roomMaxX = room.centerX + roomHalfW;
    const roomMinY = room.floorElevationY;
    const roomMaxY = room.floorElevationY + room.height;

    walkableVolumes.push({
      zoneId: room.id,
      floor: room.floor,
      bounds: {
        id: `walkable-${room.id}`,
        minX: roomMinX,
        maxX: roomMaxX,
        minY: roomMinY,
        maxY: roomMaxY,
        minZ: room.zEnd,
        maxZ: room.zStart,
      },
    });

    // Wing outer side walls and back wall
    obstacles.push(
      {
        id: `obstacle-${room.id}-wall-west`,
        minX: roomMinX - WALL_THICKNESS,
        maxX: roomMinX,
        minY: roomMinY,
        maxY: roomMaxY,
        minZ: room.zEnd,
        maxZ: room.zStart,
      },
      {
        id: `obstacle-${room.id}-wall-east`,
        minX: roomMaxX,
        maxX: roomMaxX + WALL_THICKNESS,
        minY: roomMinY,
        maxY: roomMaxY,
        minZ: room.zEnd,
        maxZ: room.zStart,
      },
      {
        id: `obstacle-${room.id}-wall-back`,
        minX: roomMinX - WALL_THICKNESS,
        maxX: roomMaxX + WALL_THICKNESS,
        minY: roomMinY,
        maxY: roomMaxY,
        minZ: room.zEnd - WALL_THICKNESS,
        maxZ: room.zEnd,
      }
    );

    // Front entry wall with archway opening
    const frontMinZ = room.zStart - WALL_THICKNESS / 2;
    const frontMaxZ = room.zStart + WALL_THICKNESS / 2;
    obstacles.push(
      {
        id: `obstacle-${room.id}-front-wall-left`,
        minX: roomMinX,
        maxX: room.centerX - corridorHalfW,
        minY: roomMinY,
        maxY: roomMaxY,
        minZ: frontMinZ,
        maxZ: frontMaxZ,
      },
      {
        id: `obstacle-${room.id}-front-wall-right`,
        minX: room.centerX + corridorHalfW,
        maxX: roomMaxX,
        minY: roomMinY,
        maxY: roomMaxY,
        minZ: frontMinZ,
        maxZ: frontMaxZ,
      },
      {
        id: `obstacle-${room.id}-front-wall-lintel`,
        minX: room.centerX - corridorHalfW,
        maxX: room.centerX + corridorHalfW,
        minY: roomMinY + CORRIDOR_HEIGHT,
        maxY: roomMaxY,
        minZ: frontMinZ,
        maxZ: frontMaxZ,
      }
    );

    // Bay boundary pilasters along west and east wing walls
    const bayCount = Math.max(1, room.exhibits.length);
    for (let b = 0; b <= bayCount; b++) {
      const bz = room.zStart - ENTRY_ZONE_LENGTH - b * BAY_SPACING;
      obstacles.push(
        {
          id: `obstacle-${room.id}-pilaster-${b}-west`,
          minX: roomMinX,
          maxX: roomMinX + 0.28,
          minY: roomMinY,
          maxY: roomMaxY,
          minZ: bz - 0.21,
          maxZ: bz + 0.21,
        },
        {
          id: `obstacle-${room.id}-pilaster-${b}-east`,
          minX: roomMaxX - 0.28,
          maxX: roomMaxX,
          minY: roomMinY,
          maxY: roomMaxY,
          minZ: bz - 0.21,
          maxZ: bz + 0.21,
        }
      );
    }
  }

  return {
    cameraRadius: CAMERA_RADIUS,
    walkableVolumes,
    obstacles,
  };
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
      spatialBounds: buildSpatialWorldBounds(exterior, hub, []),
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
    const floorY = (floor - 1) * FLOOR_HEIGHT;

    for (let slotIdx = 0; slotIdx < count; slotIdx++) {
      const centerX = (slotIdx - (count - 1) / 2) * WING_X_SPACING;
      slotPlacementById.set(floorRooms[slotIdx].id, {
        floor,
        centerX,
        floorY,
      });
    }
  }

  const floor1Configs = rooms.filter(
    (room) => (room.floor ?? DEFAULT_FLOOR) === DEFAULT_FLOOR
  );
  const { xs: floor1PortalXs, portalWidth: floor1PortalWidth } =
    getHubPortalPlacements(floor1Configs.length);
  const floor1EffectivePortalHalfW = Math.max(
    floor1PortalWidth / 2,
    CAMERA_RADIUS + 0.25
  );
  const floor1PortalXById = new Map<string, number>();
  floor1Configs.forEach((room, idx) => {
    floor1PortalXById.set(room.id, floor1PortalXs[idx] ?? 0);
  });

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

    const corridorHalfW = CORRIDOR_WIDTH / 2;
    const isFloor1 = floor === DEFAULT_FLOOR;
    const hubDoorCenterX = isFloor1
      ? (floor1PortalXById.get(config.id) ?? 0)
      : 6.33;
    const hubDoorHalfW = isFloor1 ? floor1EffectivePortalHalfW : 0.93;
    const connectorCorridor: ComputedConnectorCorridor = {
      zoneId: `corridor-${config.id}`,
      roomId: config.id,
      floor,
      floorY,
      minX: Math.min(hubDoorCenterX - hubDoorHalfW, centerX - corridorHalfW),
      maxX: Math.max(hubDoorCenterX + hubDoorHalfW, centerX + corridorHalfW),
      zSouth: hub.zEnd,
      zNorth: zStart,
      height: CORRIDOR_HEIGHT,
      hubDoorCenterX,
      hubDoorWidth: hubDoorHalfW * 2,
      hubDoorHeight: HUB_PORTAL_HEIGHT,
      wingDoorCenterX: centerX,
      wingDoorWidth: CORRIDOR_WIDTH,
      wingDoorHeight: CORRIDOR_HEIGHT,
      hasHubPortalFrame: isFloor1,
    };

    const computedWing: ComputedRoom = {
      id: config.id,
      index: config.index,
      type: config.type,
      floor,
      centerX,
      floorY,
      floorElevationY: floorY,
      doorwayWaypoint: [centerX, floorY + CAMERA_EYE_Y, zStart],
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
      connectorCorridor,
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

  const spatialBounds = buildSpatialWorldBounds(exterior, hub, computedWings);
  const volumeByZoneId = new Map<string, WalkableVolume>(
    spatialBounds.walkableVolumes.map((volume) => [volume.zoneId, volume])
  );
  const inspectScratch = new THREE.Vector3();

  for (const wing of computedWings) {
    const roomVolume = volumeByZoneId.get(wing.id);
    if (!roomVolume) continue;

    for (const exhibit of wing.exhibits) {
      inspectScratch.set(...exhibit.inspectCameraPos);
      clampInspectPosition(
        inspectScratch,
        roomVolume,
        spatialBounds,
        inspectScratch
      );
      exhibit.inspectCameraPos = [
        inspectScratch.x,
        inspectScratch.y,
        inspectScratch.z,
      ];
    }
  }

  return {
    exterior,
    hub,
    wings: computedWings,
    rooms: computedWings,
    corridors: [],
    exhibits: allExhibits,
    wishlistPortal,
    cameraWaypoints,
    spatialBounds,
    totalLength: Math.abs(minZEnd - exterior.zStart),
  };
}

export const EMPTY_MUSEUM_LAYOUT: MuseumLayout = computeMuseumLayout([]);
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
