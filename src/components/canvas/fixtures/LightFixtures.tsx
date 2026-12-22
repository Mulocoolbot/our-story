'use client';

import { Suspense, useEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { GlbErrorBoundary } from '@/components/canvas/GlbModelBoundary';
import {
  DRACO_DECODER_PATH,
  GALLERY_KIT_GLB,
  configureGltfDecoder,
  extractGalleryKitAssets,
} from '@/lib/gltfLoaderConfig';
import { getPbrNormalRoughnessPair } from '@/lib/pbrTextureRegistry';
import type { Vec3 } from '@/lib/roomLayout';

configureGltfDecoder();

const KIT_STEM_HEIGHT = 0.24;

const NOOP_RAYCAST = () => null;
const WARM_LENS_HEX = '#FFF0D6';
const WARM_DIFFUSER_HEX = '#F6E7CE';
const BRUSHED_BRASS_HEX = '#A68A64';
const MATTE_CHARCOAL_HEX = '#1B1918';
const INACTIVE_LENS_HEX = '#23201D';
const INACTIVE_DIFFUSER_HEX = '#252320';
const INACTIVE_LED_HEX = '#26221E';

interface FixtureBaseMaterials {
  brushedBrass: THREE.MeshStandardMaterial;
  matteCharcoal: THREE.MeshStandardMaterial;
}

function useFixtureBaseMaterials(): FixtureBaseMaterials {
  const materials = useMemo<FixtureBaseMaterials>(() => {
    const brassMaps = getPbrNormalRoughnessPair('brass');
    const brushedBrass = new THREE.MeshStandardMaterial({
      color: BRUSHED_BRASS_HEX,
      roughness: 0.32,
      metalness: 0.86,
      envMapIntensity: 1.45,
      ...(brassMaps.normalMap ? { normalMap: brassMaps.normalMap } : {}),
      ...(brassMaps.roughnessMap
        ? { roughnessMap: brassMaps.roughnessMap }
        : {}),
    });
    if (brassMaps.normalMap) {
      brushedBrass.normalScale.set(0.38, 0.38);
    }

    const matteCharcoal = new THREE.MeshStandardMaterial({
      color: MATTE_CHARCOAL_HEX,
      roughness: 0.78,
      metalness: 0.18,
      envMapIntensity: 0.55,
    });

    return { brushedBrass, matteCharcoal };
  }, []);

  useEffect(() => {
    return () => {
      // Only dispose owned materials; base brass PBR textures live in shared cache.
      materials.brushedBrass.dispose();
      materials.matteCharcoal.dispose();
    };
  }, [materials]);

  return materials;
}

function useEmissiveLensMaterial(options: {
  active: boolean;
  activeColor: string;
  inactiveColor: string;
  activeIntensity: number;
  roughness: number;
  metalness: number;
  side?: THREE.Side;
}): THREE.MeshStandardMaterial {
  const {
    active,
    activeColor,
    inactiveColor,
    activeIntensity,
    roughness,
    metalness,
    side,
  } = options;

  const materials = useMemo(() => {
    const shared = {
      emissive: activeColor,
      roughness,
      metalness,
      toneMapped: false,
      ...(side !== undefined ? { side } : {}),
    };
    return {
      lit: new THREE.MeshStandardMaterial({
        ...shared,
        color: activeColor,
        emissiveIntensity: activeIntensity,
      }),
      unlit: new THREE.MeshStandardMaterial({
        ...shared,
        color: inactiveColor,
        emissiveIntensity: 0.0,
      }),
    };
  }, [activeColor, inactiveColor, activeIntensity, roughness, metalness, side]);

  useEffect(() => {
    return () => {
      materials.lit.dispose();
      materials.unlit.dispose();
    };
  }, [materials]);

  return active ? materials.lit : materials.unlit;
}

export interface RecessedFloorUplightProps {
  position: Vec3;
  active?: boolean;
  shape?: 'round' | 'square';
  intensity?: number;
  distance?: number;
  color?: string;
  name?: string;
}

export function RecessedFloorUplight({
  position,
  active = true,
  shape = 'round',
  intensity = 4.2,
  distance = 7.5,
  color = '#F3D6AE',
  name = 'recessed-floor-uplight',
}: RecessedFloorUplightProps) {
  const { brushedBrass, matteCharcoal } = useFixtureBaseMaterials();
  const lensMaterial = useEmissiveLensMaterial({
    active,
    activeColor: WARM_LENS_HEX,
    inactiveColor: INACTIVE_LENS_HEX,
    activeIntensity: 2.6,
    roughness: 0.22,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });

  return (
    <group name={name} position={position}>
      {shape === 'round' ? (
        <>
          <mesh
            position={[0, 0.006, 0]}
            castShadow={false}
            receiveShadow={false}
            raycast={NOOP_RAYCAST}
            material={matteCharcoal}
          >
            <cylinderGeometry args={[0.132, 0.138, 0.012, 24]} />
          </mesh>
          <mesh
            position={[0, 0.01, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            castShadow={false}
            receiveShadow={false}
            raycast={NOOP_RAYCAST}
            material={brushedBrass}
          >
            <torusGeometry args={[0.136, 0.011, 8, 28]} />
          </mesh>
          {/* Concave glass cap positioned so its bottom clears y=0 at y=0.003 without z-fighting */}
          <mesh
            position={[0, 0.653, 0]}
            castShadow={false}
            receiveShadow={false}
            raycast={NOOP_RAYCAST}
            material={lensMaterial}
          >
            <sphereGeometry
              args={[0.65, 20, 8, 0, Math.PI * 2, Math.PI - 0.165, 0.165]}
            />
          </mesh>
        </>
      ) : (
        <>
          <mesh
            position={[0, 0.006, 0]}
            castShadow={false}
            receiveShadow={false}
            raycast={NOOP_RAYCAST}
            material={matteCharcoal}
          >
            <boxGeometry args={[0.3, 0.012, 0.14]} />
          </mesh>
          <mesh
            position={[0, 0.0075, -0.063]}
            castShadow={false}
            receiveShadow={false}
            raycast={NOOP_RAYCAST}
            material={brushedBrass}
          >
            <boxGeometry args={[0.304, 0.015, 0.014]} />
          </mesh>
          <mesh
            position={[0, 0.0075, 0.063]}
            castShadow={false}
            receiveShadow={false}
            raycast={NOOP_RAYCAST}
            material={brushedBrass}
          >
            <boxGeometry args={[0.304, 0.015, 0.014]} />
          </mesh>
          <mesh
            position={[-0.145, 0.0075, 0]}
            castShadow={false}
            receiveShadow={false}
            raycast={NOOP_RAYCAST}
            material={brushedBrass}
          >
            <boxGeometry args={[0.014, 0.015, 0.14]} />
          </mesh>
          <mesh
            position={[0.145, 0.0075, 0]}
            castShadow={false}
            receiveShadow={false}
            raycast={NOOP_RAYCAST}
            material={brushedBrass}
          >
            <boxGeometry args={[0.014, 0.015, 0.14]} />
          </mesh>
          <mesh
            position={[0, 0.009, 0]}
            castShadow={false}
            receiveShadow={false}
            raycast={NOOP_RAYCAST}
            material={lensMaterial}
          >
            <boxGeometry args={[0.25, 0.006, 0.095]} />
          </mesh>
        </>
      )}

      <pointLight
        position={[0, 0.18, 0]}
        intensity={active ? intensity : 0}
        distance={distance}
        decay={2}
        color={color}
      />
    </group>
  );
}

export interface SkylightDiffuserPanelProps {
  position: Vec3;
  size: [number, number];
  active?: boolean;
  mullions?: boolean;
  name?: string;
}

export function SkylightDiffuserPanel({
  position,
  size,
  active = true,
  mullions = true,
  name = 'skylight-diffuser-panel',
}: SkylightDiffuserPanelProps) {
  const [width, depth] = size;
  const { brushedBrass, matteCharcoal } = useFixtureBaseMaterials();
  const diffuserMaterial = useEmissiveLensMaterial({
    active,
    activeColor: WARM_DIFFUSER_HEX,
    inactiveColor: INACTIVE_DIFFUSER_HEX,
    activeIntensity: 1.55,
    roughness: 0.42,
    metalness: 0.02,
  });

  const frameThickness = 0.04;
  const frameHeight = 0.038;
  const xMullions = [-width / 6, width / 6] as const;
  const zMullions = [-depth / 6, depth / 6] as const;

  return (
    <group name={name} position={position}>
      <mesh
        position={[0, 0, 0]}
        castShadow={false}
        receiveShadow={false}
        raycast={NOOP_RAYCAST}
        material={diffuserMaterial}
      >
        <boxGeometry args={[width, 0.032, depth]} />
      </mesh>

      <mesh
        position={[0, 0, -depth / 2]}
        castShadow={false}
        receiveShadow={false}
        raycast={NOOP_RAYCAST}
        material={brushedBrass}
      >
        <boxGeometry args={[width + frameThickness, frameHeight, frameThickness]} />
      </mesh>
      <mesh
        position={[0, 0, depth / 2]}
        castShadow={false}
        receiveShadow={false}
        raycast={NOOP_RAYCAST}
        material={brushedBrass}
      >
        <boxGeometry args={[width + frameThickness, frameHeight, frameThickness]} />
      </mesh>
      <mesh
        position={[-width / 2, 0, 0]}
        castShadow={false}
        receiveShadow={false}
        raycast={NOOP_RAYCAST}
        material={brushedBrass}
      >
        <boxGeometry args={[frameThickness, frameHeight, depth]} />
      </mesh>
      <mesh
        position={[width / 2, 0, 0]}
        castShadow={false}
        receiveShadow={false}
        raycast={NOOP_RAYCAST}
        material={brushedBrass}
      >
        <boxGeometry args={[frameThickness, frameHeight, depth]} />
      </mesh>

      {mullions && (
        <group name="skylight-mullions">
          {xMullions.map((mx, idx) => (
            <mesh
              key={`skylight-mullion-x-${idx}`}
              position={[mx, -0.024, 0]}
              castShadow={false}
              receiveShadow={false}
              raycast={NOOP_RAYCAST}
              material={matteCharcoal}
            >
              <boxGeometry args={[0.032, 0.026, depth]} />
            </mesh>
          ))}
          {zMullions.map((mz, idx) => (
            <mesh
              key={`skylight-mullion-z-${idx}`}
              position={[0, -0.024, mz]}
              castShadow={false}
              receiveShadow={false}
              raycast={NOOP_RAYCAST}
              material={matteCharcoal}
            >
              <boxGeometry args={[width, 0.026, 0.032]} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}

export interface MonumentRailLightProps {
  position: Vec3;
  width: number;
  active?: boolean;
  rotationY?: number;
  armDepth?: number;
  emitLight?: boolean;
  intensity?: number;
  name?: string;
}

export function MonumentRailLight({
  position,
  width,
  active = true,
  rotationY = 0,
  armDepth = 0.32,
  emitLight = true,
  intensity = 2.0,
  name = 'monument-rail-light',
}: MonumentRailLightProps) {
  const { brushedBrass, matteCharcoal } = useFixtureBaseMaterials();
  const ledMaterial = useEmissiveLensMaterial({
    active,
    activeColor: WARM_LENS_HEX,
    inactiveColor: INACTIVE_LED_HEX,
    activeIntensity: 2.2,
    roughness: 0.25,
    metalness: 0.02,
  });

  const mountOffsetX = width * 0.34;
  const ledWidth = Math.max(0.1, width - 0.05);

  return (
    <group
      name={name}
      position={position}
      rotation={[0, rotationY, 0]}
    >
      {([-1, 1] as const).map((sign) => (
        <group key={`rail-arm-${sign}`}>
          <mesh
            position={[sign * mountOffsetX, 0.02, 0]}
            castShadow={false}
            receiveShadow={false}
            raycast={NOOP_RAYCAST}
            material={matteCharcoal}
          >
            <boxGeometry args={[0.048, 0.042, 0.032]} />
          </mesh>
          <mesh
            position={[sign * mountOffsetX, 0.022, armDepth / 2]}
            castShadow={false}
            receiveShadow={false}
            raycast={NOOP_RAYCAST}
            material={brushedBrass}
          >
            <boxGeometry args={[0.016, 0.016, armDepth]} />
          </mesh>
        </group>
      ))}

      <group position={[0, 0, armDepth]}>
        <mesh
          position={[0, 0.032, 0]}
          castShadow={false}
          receiveShadow={false}
          raycast={NOOP_RAYCAST}
          material={brushedBrass}
        >
          <boxGeometry args={[width, 0.012, 0.058]} />
        </mesh>
        <mesh
          position={[0, 0.014, 0.025]}
          castShadow={false}
          receiveShadow={false}
          raycast={NOOP_RAYCAST}
          material={brushedBrass}
        >
          <boxGeometry args={[width, 0.034, 0.008]} />
        </mesh>
        <mesh
          position={[0, 0.018, -0.025]}
          castShadow={false}
          receiveShadow={false}
          raycast={NOOP_RAYCAST}
          material={brushedBrass}
        >
          <boxGeometry args={[width, 0.022, 0.008]} />
        </mesh>
        <mesh
          position={[-width / 2 + 0.005, 0.016, 0]}
          castShadow={false}
          receiveShadow={false}
          raycast={NOOP_RAYCAST}
          material={brushedBrass}
        >
          <boxGeometry args={[0.01, 0.032, 0.058]} />
        </mesh>
        <mesh
          position={[width / 2 - 0.005, 0.016, 0]}
          castShadow={false}
          receiveShadow={false}
          raycast={NOOP_RAYCAST}
          material={brushedBrass}
        >
          <boxGeometry args={[0.01, 0.032, 0.058]} />
        </mesh>
        <mesh
          position={[0, 0.02, 0]}
          castShadow={false}
          receiveShadow={false}
          raycast={NOOP_RAYCAST}
          material={matteCharcoal}
        >
          <boxGeometry args={[Math.max(0.08, width - 0.02), 0.014, 0.04]} />
        </mesh>
        <mesh
          position={[0, 0.009, 0]}
          rotation={[Math.PI / 2 + 0.16, 0, 0]}
          castShadow={false}
          receiveShadow={false}
          raycast={NOOP_RAYCAST}
          material={ledMaterial}
        >
          <planeGeometry args={[ledWidth, 0.026]} />
        </mesh>
      </group>

      {emitLight && (
        <pointLight
          position={[0, -0.08, armDepth]}
          intensity={active ? intensity : 0}
          distance={4.5}
          decay={2}
          color="#F3D8AC"
        />
      )}
    </group>
  );
}

export interface CeilingTrackSpotlightProps {
  position: Vec3;
  targetPosition: Vec3;
  active?: boolean;
  trackAxis?: 'x' | 'z';
  trackLength?: number;
  stemLength?: number;
  name?: string;
}

interface TrackSpotlightGlbFixtureProps {
  stemLength: number;
  yokeYawY: number;
  headQuaternion: THREE.Quaternion;
  active: boolean;
}

function TrackSpotlightGlbFixture({
  stemLength,
  yokeYawY,
  headQuaternion,
  active,
}: TrackSpotlightGlbFixtureProps) {
  const { scene } = useGLTF(GALLERY_KIT_GLB, DRACO_DECODER_PATH);
  const kit = useMemo(() => extractGalleryKitAssets(scene), [scene]);
  const mountScaleY = stemLength / KIT_STEM_HEIGHT;

  return (
    <group position={[0, -stemLength, 0]}>
      <group rotation={[0, yokeYawY, 0]} scale={[1, mountScaleY, 1]}>
        {kit.spotlightMountParts.map((part) => (
          <mesh
            key={part.name}
            geometry={part.geometry}
            material={part.material}
            castShadow={false}
            receiveShadow={false}
            raycast={NOOP_RAYCAST}
          />
        ))}
      </group>

      <group quaternion={headQuaternion}>
        {kit.spotlightHeadParts.map((part) => {
          const lensMat = active
            ? kit.spotlightLensLitMaterial
            : kit.spotlightLensUnlitMaterial;
          return (
            <mesh
              key={part.name}
              geometry={part.geometry}
              material={part.isEmissive && lensMat ? lensMat : part.material}
              castShadow={false}
              receiveShadow={false}
              raycast={NOOP_RAYCAST}
            />
          );
        })}
      </group>
    </group>
  );
}

export function CeilingTrackSpotlight({
  position,
  targetPosition,
  active = true,
  trackAxis = 'z',
  trackLength = 0.72,
  stemLength = 0.24,
  name = 'ceiling-track-spotlight',
}: CeilingTrackSpotlightProps) {
  const { brushedBrass, matteCharcoal } = useFixtureBaseMaterials();
  const lensMaterial = useEmissiveLensMaterial({
    active,
    activeColor: WARM_LENS_HEX,
    inactiveColor: INACTIVE_LENS_HEX,
    activeIntensity: 2.4,
    roughness: 0.2,
    metalness: 0.05,
  });

  const [px, py, pz] = position;
  const [tx, ty, tz] = targetPosition;

  const { headQuaternion, yokeYawY } = useMemo(() => {
    const dx = tx - px;
    const dz = tz - pz;
    const targetRel = new THREE.Vector3(dx, ty - (py - stemLength), dz);
    if (targetRel.lengthSq() < 1e-8) {
      targetRel.set(0, -1, 0);
    }
    const dir = targetRel.clone().normalize();
    const up =
      Math.abs(dir.y) > 0.999
        ? new THREE.Vector3(0, 0, 1)
        : new THREE.Vector3(0, 1, 0);
    // Matrix4.lookAt aligns local +Z along normalize(eye - target), so passing
    // targetRel as eye and origin as target aims the +Z nozzle at targetPosition.
    const lookMatrix = new THREE.Matrix4().lookAt(
      targetRel,
      new THREE.Vector3(0, 0, 0),
      up
    );
    return {
      headQuaternion: new THREE.Quaternion().setFromRotationMatrix(lookMatrix),
      yokeYawY: Math.hypot(dx, dz) > 1e-4 ? Math.atan2(dx, dz) : 0,
    };
  }, [px, py, pz, tx, ty, tz, stemLength]);

  const trackSize: Vec3 =
    trackAxis === 'x' ? [trackLength, 0.036, 0.056] : [0.056, 0.036, trackLength];
  const conductorSize: Vec3 =
    trackAxis === 'x'
      ? [Math.max(0.08, trackLength - 0.04), 0.006, 0.016]
      : [0.016, 0.006, Math.max(0.08, trackLength - 0.04)];

  const proceduralFixture = (
    <>
      <mesh
        position={[0, -0.052, 0]}
        castShadow={false}
        receiveShadow={false}
        raycast={NOOP_RAYCAST}
        material={matteCharcoal}
      >
        <boxGeometry args={[0.072, 0.034, 0.072]} />
      </mesh>

      <mesh
        position={[0, -stemLength / 2 - 0.02, 0]}
        castShadow={false}
        receiveShadow={false}
        raycast={NOOP_RAYCAST}
        material={matteCharcoal}
      >
        <cylinderGeometry args={[0.012, 0.012, Math.max(0.06, stemLength - 0.04), 12]} />
      </mesh>

      <mesh
        position={[0, -stemLength, 0]}
        castShadow={false}
        receiveShadow={false}
        raycast={NOOP_RAYCAST}
        material={brushedBrass}
      >
        <cylinderGeometry args={[0.024, 0.024, 0.028, 16]} />
      </mesh>

      <group position={[0, -stemLength, 0]} quaternion={headQuaternion}>
        <mesh
          position={[0, 0, 0.02]}
          rotation={[Math.PI / 2, 0, 0]}
          castShadow={false}
          receiveShadow={false}
          raycast={NOOP_RAYCAST}
          material={matteCharcoal}
        >
          <cylinderGeometry args={[0.056, 0.058, 0.21, 20]} />
        </mesh>
        <mesh
          position={[0, 0, -0.095]}
          rotation={[Math.PI / 2, 0, 0]}
          castShadow={false}
          receiveShadow={false}
          raycast={NOOP_RAYCAST}
          material={matteCharcoal}
        >
          <cylinderGeometry args={[0.05, 0.054, 0.035, 16]} />
        </mesh>
        <mesh
          position={[0, 0, 0.126]}
          castShadow={false}
          receiveShadow={false}
          raycast={NOOP_RAYCAST}
          material={brushedBrass}
        >
          <torusGeometry args={[0.055, 0.007, 8, 22]} />
        </mesh>
        <mesh
          position={[0, 0, 0.114]}
          rotation={[Math.PI / 2, 0, 0]}
          castShadow={false}
          receiveShadow={false}
          raycast={NOOP_RAYCAST}
          material={matteCharcoal}
        >
          <cylinderGeometry args={[0.051, 0.048, 0.024, 20, 1, true]} />
        </mesh>
        <mesh
          position={[0, 0, 0.118]}
          castShadow={false}
          receiveShadow={false}
          raycast={NOOP_RAYCAST}
          material={lensMaterial}
        >
          <circleGeometry args={[0.047, 20]} />
        </mesh>
      </group>
    </>
  );

  return (
    <group name={name} position={position}>
      <mesh
        position={[0, -0.018, 0]}
        castShadow={false}
        receiveShadow={false}
        raycast={NOOP_RAYCAST}
        material={matteCharcoal}
      >
        <boxGeometry args={trackSize} />
      </mesh>
      <mesh
        position={[0, -0.038, 0]}
        castShadow={false}
        receiveShadow={false}
        raycast={NOOP_RAYCAST}
        material={brushedBrass}
      >
        <boxGeometry args={conductorSize} />
      </mesh>

      <GlbErrorBoundary fallback={proceduralFixture}>
        <Suspense fallback={proceduralFixture}>
          <TrackSpotlightGlbFixture
            stemLength={stemLength}
            yokeYawY={yokeYawY}
            headQuaternion={headQuaternion}
            active={active}
          />
        </Suspense>
      </GlbErrorBoundary>
    </group>
  );
}
