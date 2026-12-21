import * as THREE from 'three';

export const CAMERA_RADIUS = 0.72;
export const PLAYER_EYE_HEIGHT = 1.72;

export interface AABB {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  blockStandingBody?: boolean;
}

export interface WalkableVolume {
  zoneId: string;
  floor: number;
  bounds: AABB;
}

export interface SpatialWorldBounds {
  cameraRadius: number;
  walkableVolumes: WalkableVolume[];
  obstacles: AABB[];
}

export interface CollisionResolutionResult {
  position: THREE.Vector3;
  clamped: boolean;
  activeZoneId: string;
}

const MAX_OBSTACLE_ITERATIONS = 3;
const EPSILON_SQ = 1e-10;
const INSIDE_EPSILON_SQ = 1e-12;

// Pre-allocated scratch geometry so hot-path collision checks allocate nothing per frame
const _shrunkBox = new THREE.Box3();
const _obstacleBox = new THREE.Box3();
const _closestPoint = new THREE.Vector3();
const _candidatePoint = new THREE.Vector3();

export function aabbToBox3(
  aabb: AABB,
  target: THREE.Box3 = new THREE.Box3()
): THREE.Box3 {
  target.min.set(aabb.minX, aabb.minY, aabb.minZ);
  target.max.set(aabb.maxX, aabb.maxY, aabb.maxZ);
  return target;
}

function shrinkAxis(min: number, max: number, radius: number): [number, number] {
  const shrunkMin = min + radius;
  const shrunkMax = max - radius;
  if (shrunkMin <= shrunkMax) {
    return [shrunkMin, shrunkMax];
  }
  const mid = (min + max) * 0.5;
  return [mid, mid];
}

function setShrunkBox(
  bounds: AABB,
  radius: number,
  outBox: THREE.Box3
): THREE.Box3 {
  const safeR = Math.max(0, radius);
  const [minX, maxX] = shrinkAxis(bounds.minX, bounds.maxX, safeR);
  const [minY, maxY] = shrinkAxis(bounds.minY, bounds.maxY, safeR);
  const [minZ, maxZ] = shrinkAxis(bounds.minZ, bounds.maxZ, safeR);
  outBox.min.set(minX, minY, minZ);
  outBox.max.set(maxX, maxY, maxZ);
  return outBox;
}

function resolveObstacleMTV(
  pos: THREE.Vector3,
  obstacles: readonly AABB[],
  radius: number
): boolean {
  if (obstacles.length === 0 || radius <= 0) {
    return false;
  }

  let movedAny = false;
  const radiusSq = radius * radius;

  for (let pass = 0; pass < MAX_OBSTACLE_ITERATIONS; pass++) {
    let movedInPass = false;

    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];

      if (obs.blockStandingBody) {
        const footY = pos.y - PLAYER_EYE_HEIGHT;
        if (pos.y < obs.minY || footY > obs.maxY) {
          continue;
        }

        const clampedX = Math.min(Math.max(pos.x, obs.minX), obs.maxX);
        const clampedZ = Math.min(Math.max(pos.z, obs.minZ), obs.maxZ);
        const dx = pos.x - clampedX;
        const dz = pos.z - clampedZ;
        const distSqXZ = dx * dx + dz * dz;

        if (distSqXZ >= radiusSq) {
          continue;
        }

        if (distSqXZ > INSIDE_EPSILON_SQ) {
          const dist = Math.sqrt(distSqXZ);
          const scale = (radius - dist) / dist;
          pos.x += dx * scale;
          pos.z += dz * scale;
        } else {
          const penMinX = pos.x - obs.minX + radius;
          const penMaxX = obs.maxX - pos.x + radius;
          const penMinZ = pos.z - obs.minZ + radius;
          const penMaxZ = obs.maxZ - pos.z + radius;

          let bestPen = penMinX;
          let bestAxis = 0;

          if (penMaxX < bestPen) {
            bestPen = penMaxX;
            bestAxis = 1;
          }
          if (penMinZ < bestPen) {
            bestPen = penMinZ;
            bestAxis = 2;
          }
          if (penMaxZ < bestPen) {
            bestAxis = 3;
          }

          if (bestAxis === 0) pos.x = obs.minX - radius;
          else if (bestAxis === 1) pos.x = obs.maxX + radius;
          else if (bestAxis === 2) pos.z = obs.minZ - radius;
          else pos.z = obs.maxZ + radius;
        }

        movedInPass = true;
        movedAny = true;
        continue;
      }

      aabbToBox3(obs, _obstacleBox);
      _obstacleBox.clampPoint(pos, _closestPoint);

      const dx = pos.x - _closestPoint.x;
      const dy = pos.y - _closestPoint.y;
      const dz = pos.z - _closestPoint.z;
      const distSq = dx * dx + dy * dy + dz * dz;

      if (distSq >= radiusSq) {
        continue;
      }

      if (distSq > INSIDE_EPSILON_SQ) {
        const dist = Math.sqrt(distSq);
        const penetration = radius - dist;
        const scale = penetration / dist;
        pos.x += dx * scale;
        pos.y += dy * scale;
        pos.z += dz * scale;
        movedInPass = true;
        movedAny = true;
        continue;
      }

      // Camera center lies inside or directly on the obstacle AABB: push along shallowest expanded face
      const penMinX = pos.x - obs.minX + radius;
      const penMaxX = obs.maxX - pos.x + radius;
      const penMinY = pos.y - obs.minY + radius;
      const penMaxY = obs.maxY - pos.y + radius;
      const penMinZ = pos.z - obs.minZ + radius;
      const penMaxZ = obs.maxZ - pos.z + radius;

      let bestPen = penMinX;
      let bestAxis = 0;

      if (penMaxX < bestPen) {
        bestPen = penMaxX;
        bestAxis = 1;
      }
      if (penMinY < bestPen) {
        bestPen = penMinY;
        bestAxis = 2;
      }
      if (penMaxY < bestPen) {
        bestPen = penMaxY;
        bestAxis = 3;
      }
      if (penMinZ < bestPen) {
        bestPen = penMinZ;
        bestAxis = 4;
      }
      if (penMaxZ < bestPen) {
        bestAxis = 5;
      }

      switch (bestAxis) {
        case 0:
          pos.x = obs.minX - radius;
          break;
        case 1:
          pos.x = obs.maxX + radius;
          break;
        case 2:
          pos.y = obs.minY - radius;
          break;
        case 3:
          pos.y = obs.maxY + radius;
          break;
        case 4:
          pos.z = obs.minZ - radius;
          break;
        case 5:
          pos.z = obs.maxZ + radius;
          break;
      }

      movedInPass = true;
      movedAny = true;
    }

    if (!movedInPass) {
      break;
    }
  }

  return movedAny;
}

function selectWalkableVolume(
  desiredPos: THREE.Vector3,
  volumes: readonly WalkableVolume[],
  radius: number,
  preferredZoneId?: string
): WalkableVolume {
  if (preferredZoneId) {
    const preferred = volumes.find((v) => v.zoneId === preferredZoneId);
    if (preferred) {
      return preferred;
    }
  }

  let bestVolume = volumes[0];
  let bestDistSq = Infinity;
  let bestClearance = -Infinity;

  for (let i = 0; i < volumes.length; i++) {
    const volume = volumes[i];
    setShrunkBox(volume.bounds, radius, _shrunkBox);
    _shrunkBox.clampPoint(desiredPos, _candidatePoint);
    const distSq = desiredPos.distanceToSquared(_candidatePoint);

    if (distSq <= EPSILON_SQ) {
      const clearance = Math.min(
        desiredPos.x - _shrunkBox.min.x,
        _shrunkBox.max.x - desiredPos.x,
        desiredPos.y - _shrunkBox.min.y,
        _shrunkBox.max.y - desiredPos.y,
        desiredPos.z - _shrunkBox.min.z,
        _shrunkBox.max.z - desiredPos.z
      );
      if (bestDistSq > EPSILON_SQ || clearance > bestClearance) {
        bestVolume = volume;
        bestDistSq = distSq;
        bestClearance = clearance;
      }
    } else if (distSq < bestDistSq) {
      bestVolume = volume;
      bestDistSq = distSq;
    }
  }

  return bestVolume;
}

export function resolveCameraCollision(
  desiredPos: THREE.Vector3,
  world: SpatialWorldBounds,
  preferredZoneId?: string,
  outPosition?: THREE.Vector3
): CollisionResolutionResult {
  const position = outPosition
    ? outPosition.copy(desiredPos)
    : desiredPos.clone();

  if (world.walkableVolumes.length === 0) {
    return {
      position,
      clamped: false,
      activeZoneId: preferredZoneId ?? '',
    };
  }

  const radius = world.cameraRadius > 0 ? world.cameraRadius : CAMERA_RADIUS;
  const selectedVolume = selectWalkableVolume(
    desiredPos,
    world.walkableVolumes,
    radius,
    preferredZoneId
  );

  setShrunkBox(selectedVolume.bounds, radius, _shrunkBox);
  _shrunkBox.clampPoint(desiredPos, position);

  const hitObstacle = resolveObstacleMTV(position, world.obstacles, radius);
  if (hitObstacle) {
    _shrunkBox.clampPoint(position, position);
  }

  const clamped = position.distanceToSquared(desiredPos) > EPSILON_SQ;

  return {
    position,
    clamped,
    activeZoneId: selectedVolume.zoneId,
  };
}

export function clampInspectPosition(
  inspectPos: THREE.Vector3,
  roomVolume: WalkableVolume,
  world: SpatialWorldBounds,
  outPosition?: THREE.Vector3
): THREE.Vector3 {
  const position = outPosition
    ? outPosition.copy(inspectPos)
    : inspectPos.clone();

  const radius = world.cameraRadius > 0 ? world.cameraRadius : CAMERA_RADIUS;

  setShrunkBox(roomVolume.bounds, radius, _shrunkBox);
  _shrunkBox.clampPoint(position, position);

  const hitObstacle = resolveObstacleMTV(position, world.obstacles, radius);
  if (hitObstacle) {
    _shrunkBox.clampPoint(position, position);
  }

  return position;
}
