import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergePainted, painted, paintedAt, pose } from "./shared/paintedParts";
import { setLampGlow } from "./shared/lampGlow";

const SWING_RAD_S = 0.9;
const SWING_TILT = 0.62;
const SWING_CHAIRS = 16;
const SWING_TOP = 26;
const CHAIN = 12;
const RIM = 11;
const CHAIR_COLORS = [
  "#ff4444",
  "#ffaa00",
  "#4488ff",
  "#44cc44",
  "#ff44ff",
  "#ffffff",
];

function buildSwingBase(): THREE.BufferGeometry {
  return mergePainted([
    painted(
      new THREE.CylinderGeometry(15, 16, 1.6, 16),
      "#d8d4cc",
      [0, 0.8, 0],
    ),
    painted(
      new THREE.CylinderGeometry(1.4, 2, SWING_TOP, 8, 1, true),
      "#c8c4bc",
      [0, SWING_TOP / 2, 0],
    ),
  ]);
}

function buildSwingTop(): THREE.BufferGeometry {
  const parts = [
    painted(new THREE.ConeGeometry(14, 6, 16), "#ff44ff", [
      0,
      SWING_TOP + 3,
      0,
    ]),
    painted(new THREE.CylinderGeometry(14, 14, 1.4, 16, 1, true), "#ffd23f", [
      0,
      SWING_TOP - 0.3,
      0,
    ]),
  ];
  const m = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  for (let i = 0; i < SWING_CHAIRS; i++) {
    const a = (i / SWING_CHAIRS) * Math.PI * 2;
    m.copy(pose([0, SWING_TOP - 0.8, 0], [0, a, 0])).multiply(
      pose([RIM, 0, 0], [0, 0, SWING_TILT]),
    );
    local.copy(m).multiply(pose([0, -CHAIN / 2, 0]));
    parts.push(
      paintedAt(new THREE.BoxGeometry(0.25, CHAIN, 0.25), "#8a8a90", local),
    );
    local.copy(m).multiply(pose([0, -CHAIN, 0], [0, 0, -SWING_TILT]));
    parts.push(
      paintedAt(
        new THREE.BoxGeometry(2.4, 0.7, 2.2),
        CHAIR_COLORS[i % CHAIR_COLORS.length],
        local,
      ),
    );
    local.copy(m).multiply(pose([0, -CHAIN + 1.1, 0]));
    parts.push(
      paintedAt(new THREE.IcosahedronGeometry(0.7, 0), "#f0c8a0", local),
    );
  }
  return mergePainted(parts);
}

/** A chair swing ride (the title park's, #454; level 1's midway, #1206): a static mast and one spinning top.
 * `radius` (its chairs' reach) is fixed; it is taken so the park can place it like its other rides. */
export default function SwingRide({
  position,
  lampGlow = 0,
}: {
  position: [number, number, number];
  radius?: number;
  lampGlow?: number;
}) {
  const assets = useMemo(
    () => ({
      base: buildSwingBase(),
      top: buildSwingTop(),
      material: new THREE.MeshPhongMaterial({
        vertexColors: true,
        flatShading: true,
      }),
    }),
    [],
  );
  useEffect(
    () => () => Object.values(assets).forEach((a) => a.dispose()),
    [assets],
  );
  useEffect(
    () => setLampGlow(assets.material, 0.3 * lampGlow),
    [assets, lampGlow],
  );
  const topRef = useRef<THREE.Mesh>(null);
  useFrame((_, delta) => {
    if (topRef.current)
      topRef.current.rotation.y += SWING_RAD_S * Math.min(delta, 0.1);
  });
  return (
    <group position={position}>
      <mesh geometry={assets.base} material={assets.material} />
      <mesh ref={topRef} geometry={assets.top} material={assets.material} />
    </group>
  );
}
