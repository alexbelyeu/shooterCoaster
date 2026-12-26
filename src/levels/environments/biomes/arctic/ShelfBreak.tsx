import { useEffect, useMemo, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { placeSound, sfx } from '@/audio/sfx'
import { SNOW_BURST_DEATH_STYLE } from '@/effects/worldDeathStyles/arctic'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { levelTime, useGameStore } from '@/store/useGameStore'
import type { ArcTable } from '@/track/arcLength'
import type { HeightFunction, TrackSample } from '@/utils/terrainNoise'
import { CLIFFS, CRACK_PATH, layFloes, laySeracs, RAILS_X, SHELF_BOUNDS } from './shelfBreak'
import * as SHELF from './shelf'
import { auroraDown, brashReach, CALVED, crackFront, FIRST_BRASH, floePose, resetCalved, seaReach, seracPose, shelfBroken, type FloePose } from './shelfBreak.hot'
import { snow } from './snow'
import { useDispose } from '../../shared/useDispose'

/** The boom as the shelf cracks: a long, heavy shake. */
const CRACK_TRAUMA = 0.7
const CRACK_TRAUMA_MS = 1400
/** Track samples the floe field keeps clear of (every few of the table's). */
const CLEARANCE_SAMPLES = 900

const vertexShader = /* glsl */ `
  varying vec3 vWorld;
  #include <fog_pars_vertex>
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

// The sea under the shelf: cold, deep water opened out from the crack (uReach units of it), and before that only the crack, a
// jagged dark line with a pale rim drawn along its path up to uFront.
const fragmentShader = /* glsl */ `
  uniform vec2 uPath[3];
  uniform float uFront;
  uniform float uReach;
  uniform float uTime;
  uniform vec2 uBrash;
  uniform float uGlow;
  uniform vec3 uSea;
  uniform vec3 uRim;
  varying vec3 vWorld;
  #include <fog_pars_fragment>

  // Along the leg from a to b, signed distance off it, distance to it squared, and its length.
  vec4 onLeg(vec2 p, vec2 a, vec2 b) {
    vec2 d = b - a;
    float l = length(d);
    d /= l;
    float t = clamp(dot(p - a, d), 0.0, l);
    vec2 o = p - (a + d * t);
    return vec4(t, d.x * o.y - d.y * o.x, dot(o, o), l);
  }

  // Along the path (units from its start) and signed distance off it.
  vec2 onPath(vec2 p) {
    vec4 e = onLeg(p, uPath[0], uPath[1]);
    vec4 f = onLeg(p, uPath[1], uPath[2]);
    return e.z < f.z ? e.xy : vec2(e.w + f.x, f.y);
  }

  void main() {
    vec2 p = vWorld.xz;
    vec2 path = onPath(p);
    float jag = 7.0 * sin(path.x * 0.071) + 3.0 * sin(path.x * 0.23 + 1.3) + 1.5 * sin(path.x * 0.61);
    float off = abs(path.y - jag);
    float width = 2.2 + 1.2 * sin(path.x * 0.043);
    // The sea's edge is ragged: the shelf comes apart in pieces
    float edge = uReach + 18.0 * sin(p.x * 0.05 + p.y * 0.031) * sin(p.y * 0.047);
    float sea = step(abs(path.y), edge) * step(0.5, uReach);
    float crack = step(path.x, uFront) * step(off, width + 2.5);
    if (sea + crack < 0.5) discard;
    // Long swells, bent and broken up by a cross one, their crests thin pale lines; gone once a swell is a few pixels wide
    vec2 w = p * 0.1 + uTime * vec2(0.5, -0.35);
    w += 1.3 * sin(w.yx * 0.7 + uTime * 0.3);
    float near = smoothstep(1.6, 0.4, fwidth(w.x) + fwidth(w.y));
    vec2 swell = sin(w);
    float ripple = swell.x * swell.y * near;
    float crest = smoothstep(0.25, 0.0, abs(swell.x)) * (0.6 + 0.4 * swell.y) * near;
    // Blue-green looking down; at a low angle the horizon's own light, so a Night Ride's sea stays dark. Dims for the aurora
    vec3 eye = normalize(vWorld - cameraPosition);
    float low = pow(1.0 + eye.y, 3.0);
    vec3 colour = (uSea * (1.0 + 0.7 * ripple) + fogColor * (0.3 * low + 0.32 * crest)) * (1.0 - 0.8 * uGlow);
    // The falls' brash, pale ice with dark leads: a patch by the first, all over the sea from the second, gone under with the last
    vec2 q = p * 0.07;
    float ice = sin(q.x + 1.7 * sin(q.y * 0.6)) * sin(q.y + 1.7 * sin(q.x * 0.7));
    vec2 run = uBrash - vec2(distance(p, vec2(1850.0, -230.0)), distance(p, vec2(1970.0, 430.0)));
    float brash = smoothstep(25.0, 85.0, max(run.x, run.y) + 25.0 * ice);
    colour = mix(colour, uRim * 1.15, brash * smoothstep(-0.55, -0.25, ice) * (1.0 - 0.85 * uGlow));
    // The aurora down on the water: curtains standing towards the eye
    colour += uGlow * vec3(0.05, 0.8, 0.5) * (0.6 + 0.4 * sin(normalize(eye.xz).x * 38.0 + sin(uTime * 0.7) + 0.5 * ripple));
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
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uPath: { value: CRACK_PATH.flat() },
      uFront: { value: 0 },
      uReach: { value: 0 },
      uTime: { value: 0 },
      uBrash: { value: new THREE.Vector2() },
      uGlow: { value: 0 },
      uSea: { value: new THREE.Color(0x0a4a52) },
      uRim: { value: new THREE.Color(0x8fb8d4) },
    },
    fog: true,
  })
  return { geometry, material }
}

/** A floe: a 7-sided slab of unit radius, half under the sea. */
function createFloeGeometry(): THREE.CylinderGeometry {
  return new THREE.CylinderGeometry(1, 0.92, SHELF.floeThickness, 7)
}

function clearanceSamples({ count, x, y, z }: ArcTable): TrackSample[] {
  return Array.from({ length: CLEARANCE_SAMPLES }, (_, n) => Math.floor((n * count) / CLEARANCE_SAMPLES)).map((i) => ({ x: x[i], y: y[i], z: z[i] }))
}

/**
 * Antarctica's shelf break (#1384, `shelfBreak.ts`): at the airtime crest the crack races along the shelf (drawn on the
 * sea's plane, which shows nothing else until then), with a boom and a shake, then the sea opens out from it and the floes
 * drift apart on it. Two draws: the sea and the instanced floes. On level time: a Boss Rush stage starts on broken ice.
 */
export default function ShelfBreak({ heightFn, track }: { heightFn: HeightFunction; track: ArcTable }) {
  const sea = useMemo(createSea, [])
  const floes = useMemo(() => layFloes(heightFn, clearanceSamples(track)), [heightFn, track])
  const seracs = useMemo(laySeracs, [])
  const floeGeometry = useMemo(createFloeGeometry, [])
  const floeMaterial = useMemo(() => snow(new THREE.MeshLambertMaterial({ color: 0xe6f0f8, flatShading: true })), [])
  const floeMesh = useMemo(() => {
    const mesh = new THREE.InstancedMesh(floeGeometry, floeMaterial, floes.length + seracs.length)
    mesh.count = 0
    mesh.frustumCulled = false
    // The cliffs are clear blue ice, the floes snow
    const colour = new THREE.Color()
    for (let i = 0; i < mesh.instanceMatrix.count; i++) mesh.setColorAt(i, colour.set(i < floes.length ? 0xffffff : 0x58c4ea))
    return mesh
  }, [floeGeometry, floeMaterial, floes, seracs])
  const [state] = useState(() => ({ last: Number.NaN, played: CLIFFS.map(() => false), pose: { x: 0, y: 0, z: 0, yaw: 0, tiltX: 0, tiltZ: 0, scale: 1 } as FloePose, dummy: new THREE.Object3D(), at: new THREE.Vector3() }))
  const runId = useGameStore((s) => s.runId)

  useDispose(sea, floeGeometry, floeMaterial, floeMesh)
  // A restart's boom waits for its own crest
  // and a restart stands the ice back up; the boss that brings it down never does, it leaves before the run ends
  useEffect(() => {
    state.last = Number.NaN
    state.played.fill(false)
    resetCalved()
    return resetCalved
  }, [runId, state])

  useFrame(() => {
    const t = levelTime()
    if (state.last < SHELF.crackAt && t >= SHELF.crackAt && t < SHELF.crackAt + 1) {
      eventBus.emit(CAMERA_TRAUMA_EVENT, CRACK_TRAUMA, CRACK_TRAUMA_MS)
      sfx().iceBreak(placeSound(state.at.set(CRACK_PATH[1][0], SHELF.waterY, CRACK_PATH[1][1])))
    }
    for (let i = 0; i < CLIFFS.length; i++) {
      // A flag, not `state.last`: the Yeti may calve after this callback ran in the same frame
      if (state.played[i] || t < CALVED[i]) continue
      state.played[i] = true
      state.at.set(RAILS_X - 130, SHELF.waterY + 60, CLIFFS[i] + 90)
      getExplosionPool()?.explode(state.at, SNOW_BURST_DEATH_STYLE)
      sfx().iceBreak(placeSound(state.at))
    }
    state.last = t
    const u = sea.material.uniforms
    u.uFront.value = crackFront(t)
    u.uReach.value = seaReach(t)
    u.uTime.value = t
    const under = 4 * brashReach(2, t)
    u.uBrash.value.set(Math.min(FIRST_BRASH, brashReach(0, t)) - under, brashReach(1, t) - under)
    u.uGlow.value = auroraDown(t)
    if (!shelfBroken(t)) {
      floeMesh.count = 0
      return
    }
    const { pose, dummy } = state
    const slabs = floes.length + seracs.length
    for (let i = 0; i < slabs; i++) {
      const serac = i < floes.length ? null : seracs[i - floes.length]
      if (serac) seracPose(serac, t, pose)
      else floePose(floes[i], t, pose)
      dummy.position.copy(pose)
      dummy.rotation.set(pose.tiltX, pose.yaw, pose.tiltZ)
      dummy.scale.set(pose.scale, serac ? serac.height / SHELF.floeThickness : 1, pose.scale)
      dummy.updateMatrix()
      floeMesh.setMatrixAt(i, dummy.matrix)
    }
    floeMesh.count = slabs
    floeMesh.instanceMatrix.needsUpdate = true
  })

  return (
    <>
      <mesh geometry={sea.geometry} material={sea.material} frustumCulled={false} />
      <primitive object={floeMesh} />
    </>
  )
}
