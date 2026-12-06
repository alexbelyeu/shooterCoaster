import { useEffect, useMemo, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { gameTime } from '@/core/gameClock'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { placeSound, sfx } from '@/audio/sfx'
import { useGameStore } from '@/store/useGameStore'
import type { ArcTable } from '@/track/arcLength'
import type { HeightFunction, TrackSample } from '@/utils/terrainNoise'
import { CRACK_PATH, layFloes, SHELF, SHELF_BOUNDS } from './shelfBreak'
import { crackFront, floePose, seaReach, shelfBroken, type FloePose } from './shelfBreak.hot'

/** The boom as the shelf cracks: a long, heavy shake. */
const CRACK_TRAUMA = 0.7
const CRACK_TRAUMA_MS = 1400
/** Track samples the floe field keeps clear of (every few of the table's). */
const CLEARANCE_SAMPLES = 900

const vertexShader = /* glsl */ `
  varying vec2 vWorld;
  #include <fog_pars_vertex>
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xz;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

// The sea under the shelf: black water opened out from the crack (uReach units of it), and before that only the crack, a
// jagged dark line with a pale rim drawn along its path up to uFront.
const fragmentShader = /* glsl */ `
  uniform vec2 uA;
  uniform vec2 uB;
  uniform vec2 uC;
  uniform float uFront;
  uniform float uReach;
  uniform float uTime;
  uniform vec3 uSea;
  uniform vec3 uRim;
  varying vec2 vWorld;
  #include <fog_pars_fragment>

  // Along the path (units from uA) and signed distance off it.
  vec2 onPath(vec2 p) {
    vec2 d1 = uB - uA;
    float l1 = length(d1);
    d1 /= l1;
    float a1 = clamp(dot(p - uA, d1), 0.0, l1);
    vec2 o1 = p - (uA + d1 * a1);
    vec2 d2 = uC - uB;
    float l2 = length(d2);
    d2 /= l2;
    float a2 = clamp(dot(p - uB, d2), 0.0, l2);
    vec2 o2 = p - (uB + d2 * a2);
    if (dot(o1, o1) < dot(o2, o2)) return vec2(a1, d1.x * o1.y - d1.y * o1.x);
    return vec2(l1 + a2, d2.x * o2.y - d2.y * o2.x);
  }

  void main() {
    vec2 path = onPath(vWorld);
    float jag = 7.0 * sin(path.x * 0.071) + 3.0 * sin(path.x * 0.23 + 1.3) + 1.5 * sin(path.x * 0.61);
    float off = abs(path.y - jag);
    float width = 2.2 + 1.2 * sin(path.x * 0.043);
    float drawn = step(path.x, uFront);
    // The sea's edge is ragged: the shelf comes apart in pieces
    float edge = uReach + 18.0 * sin(vWorld.x * 0.05 + vWorld.y * 0.031) * sin(vWorld.y * 0.047);
    float sea = step(abs(path.y), edge) * step(0.5, uReach);
    float crack = drawn * step(off, width + 2.5);
    if (sea + crack < 0.5) discard;
    float ripple = sin(vWorld.x * 0.06 + uTime * 0.8) * sin(vWorld.y * 0.05 - uTime * 0.6);
    vec3 colour = uSea * (1.0 + 0.25 * ripple);
    if (sea < 0.5) colour = mix(uSea, uRim, smoothstep(width - 0.5, width + 2.5, off));
    gl_FragColor = vec4(colour, 1.0);
    #include <fog_fragment>
  }
`

function createSea(): { geometry: THREE.PlaneGeometry; material: THREE.ShaderMaterial } {
  const { minX, maxX, minZ, maxZ } = SHELF_BOUNDS
  const geometry = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ)
  geometry.rotateX(-Math.PI / 2)
  geometry.translate((minX + maxX) / 2, SHELF.waterY, (minZ + maxZ) / 2)
  const [a, b, c] = CRACK_PATH
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uA: { value: new THREE.Vector2(a[0], a[1]) },
        uB: { value: new THREE.Vector2(b[0], b[1]) },
        uC: { value: new THREE.Vector2(c[0], c[1]) },
        uFront: { value: 0 },
        uReach: { value: 0 },
        uTime: { value: 0 },
        uSea: { value: new THREE.Color(0x0a1824) },
        uRim: { value: new THREE.Color(0x8fb8d4) },
      },
    ]),
    fog: true,
  })
  return { geometry, material }
}

/** A floe: a 7-sided slab of unit radius, half under the sea. */
function createFloeGeometry(): THREE.CylinderGeometry {
  return new THREE.CylinderGeometry(1, 0.92, SHELF.floeThickness, 7)
}

function clearanceSamples(track: ArcTable): TrackSample[] {
  const step = Math.max(1, Math.floor(track.count / CLEARANCE_SAMPLES))
  const samples: TrackSample[] = []
  for (let i = 0; i < track.count; i += step) samples.push({ x: track.x[i], y: track.y[i], z: track.z[i] })
  return samples
}

/**
 * Antarctica's shelf break (#1384, `shelfBreak.ts`): at the airtime crest the crack races along the shelf (drawn on the
 * sea's plane, which shows nothing else until then), with a boom and a shake, then the sea opens out from it and the floes
 * drift apart on it. Two draws: the sea and the instanced floes. On level time: a Boss Rush stage starts on broken ice.
 */
export default function ShelfBreak({ heightFn, track }: { heightFn: HeightFunction; track: ArcTable }) {
  const sea = useMemo(createSea, [])
  const floes = useMemo(() => layFloes(heightFn, clearanceSamples(track)), [heightFn, track])
  const floeGeometry = useMemo(createFloeGeometry, [])
  const floeMaterial = useMemo(() => new THREE.MeshLambertMaterial({ color: 0xe6f0f8, flatShading: true }), [])
  const floeMesh = useMemo(() => {
    const mesh = new THREE.InstancedMesh(floeGeometry, floeMaterial, floes.length)
    mesh.count = 0
    mesh.frustumCulled = false
    return mesh
  }, [floeGeometry, floeMaterial, floes])
  const [state] = useState(() => ({ last: Number.NaN, pose: { x: 0, y: 0, z: 0, yaw: 0, tiltX: 0, tiltZ: 0, scale: 1 } as FloePose, dummy: new THREE.Object3D(), at: new THREE.Vector3() }))
  const runId = useGameStore((s) => s.runId)

  useEffect(() => () => {
    sea.geometry.dispose()
    sea.material.dispose()
  }, [sea])
  useEffect(() => () => floeGeometry.dispose(), [floeGeometry])
  useEffect(() => () => floeMaterial.dispose(), [floeMaterial])
  useEffect(() => () => {
    floeMesh.dispose()
  }, [floeMesh])
  // A restart's boom waits for its own crest
  useEffect(() => {
    state.last = Number.NaN
  }, [runId, state])

  useFrame(() => {
    const t = gameTime() + useGameStore.getState().runStartAt
    if (state.last < SHELF.crackAt && t >= SHELF.crackAt && t < SHELF.crackAt + 1) {
      eventBus.emit(CAMERA_TRAUMA_EVENT, CRACK_TRAUMA, CRACK_TRAUMA_MS)
      sfx().iceBreak(placeSound(state.at.set(CRACK_PATH[1][0], SHELF.waterY, CRACK_PATH[1][1])))
    }
    state.last = t
    const u = sea.material.uniforms
    u.uFront.value = crackFront(t)
    u.uReach.value = seaReach(t)
    u.uTime.value = t
    if (!shelfBroken(t)) {
      floeMesh.count = 0
      return
    }
    const { pose, dummy } = state
    for (let i = 0; i < floes.length; i++) {
      floePose(floes[i], t, pose)
      dummy.position.set(pose.x, pose.y, pose.z)
      dummy.rotation.set(pose.tiltX, pose.yaw, pose.tiltZ)
      dummy.scale.set(pose.scale, 1, pose.scale)
      dummy.updateMatrix()
      floeMesh.setMatrixAt(i, dummy.matrix)
    }
    floeMesh.count = floes.length
    floeMesh.instanceMatrix.needsUpdate = true
  })

  return (
    <>
      <mesh geometry={sea.geometry} material={sea.material} frustumCulled={false} />
      <primitive object={floeMesh} />
    </>
  )
}
