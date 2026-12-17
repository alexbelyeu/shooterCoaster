import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { levelTime } from '@/store/useGameStore'
import { gradientNoiseGlsl } from '../../shared/noiseGlsl'
import { DUSK } from '../../shared/dusk'
import type { MechanicProps } from '@/levels/levelMechanics'
import { levelWeather } from '../../shared/weatherPulse'
import { HABOOB, duskBlend, wallDistance, wallHeight, wallOpacity } from './haboob.hot'
import { PYRAMID, RIDE_FRAME } from './landmarks'

/** The curtain's half width across the ride's frame, and how much further away its ends bow (a front seen as an arc). */
const HALF_WIDTH = 14000
const BOW = 2500
/** Its foot, under the dunes, so no gap shows under it. */
const FOOT = -250
/**
 * The layered curtains: each `behind` the front, its top a share of the wall's height, its billows `scale` units across and
 * rolling at `roll`. The back one is the tallest, so its billows stand over the front ones'.
 */
const LAYERS = [
  { behind: 0, top: 0.82, scale: 520, roll: 1, seed: 0 },
  { behind: 260, top: 0.92, scale: 760, roll: 0.7, seed: 17.3 },
  { behind: 560, top: 1, scale: 1100, roll: 0.5, seed: 41.9 },
] as const
/** Mixed towards the horizon's colour with distance, so the wall sits in the same air as the terrain's fog. */
const HAZE = { from: 1500, to: 11000, most: 0.25 } as const
/** Drawn after the sun's flare core (10), so the dust hides the sun behind it. */
const RENDER_ORDER = 11

const vertexShader = /* glsl */ `
  uniform vec4 uShape; // front distance, height, half width, bow
  uniform float uBehind;
  varying vec2 vPos; // across the front, up from the foot (units)
  varying float vUp; // 0 at the foot, 1 at the wall's height

  void main() {
    float across = (uv.x - 0.5) * 2.0 * uShape.z;
    float bow = across / uShape.z;
    float up = uv.y * (uShape.y - ${FOOT.toFixed(1)});
    vec3 local = vec3(uShape.x + uBehind + uShape.w * bow * bow, ${FOOT.toFixed(1)} + up, across);
    vPos = vec2(across, up);
    vUp = uv.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(local, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  #define FBM_OCTAVES 4
  uniform float uTime;
  uniform vec4 uLayer; // top share, billow scale, roll, seed
  uniform vec3 uBody;
  uniform vec3 uShade;
  uniform vec3 uRim;
  uniform vec3 uHorizon;
  uniform float uHaze;
  uniform float uOpacity;
  varying vec2 vPos;
  varying float vUp;
  ${gradientNoiseGlsl}

  void main() {
    // Two layers of domain warping, the dust rolling up and over (no single flow direction: no stripes)
    vec2 p = vPos / uLayer.y + uLayer.w;
    float t = uTime * 0.06 * uLayer.z;
    vec2 q = vec2(fbm(p + vec2(0.0, -t)), fbm(p + vec2(5.2, 1.3) + vec2(t * 0.6, -t)));
    vec2 r = vec2(fbm(p + 2.0 * q + vec2(1.7, 9.2) - t * 0.5), fbm(p + 2.0 * q + vec2(8.3, 2.8) + t * 0.3));
    float billow = fbm(p + 2.2 * r) * 0.5 + 0.5;
    // The top edge: big heads of dust along the front, broken up by the billows
    float heads = fbm(vec2(vPos.x / (uLayer.y * 5.0) + uLayer.w, t * 0.4)) * 0.5 + 0.5;
    float top = uLayer.x * (0.72 + 0.28 * heads);
    float edge = vUp + (billow - 0.5) * 0.22;
    float alpha = 1.0 - smoothstep(top - 0.1, top, edge);
    // Its ends thin out into the haze
    alpha *= 1.0 - smoothstep(0.75, 1.0, abs(vPos.x) / ${HALF_WIDTH.toFixed(1)});
    // The sun is behind it: a shaded face, lumps catching light, the thin dust at the top lit through
    vec3 colour = mix(uShade, uBody, smoothstep(0.2, 0.8, billow) * (0.4 + 0.4 * vUp / max(top, 0.01)));
    colour = mix(colour, uRim, smoothstep(top - 0.05, top, edge) * 0.6);
    // Its foot is lost in the ground haze; the whole of it in the distance's
    colour = mix(colour, uHorizon, max(uHaze, 1.0 - smoothstep(0.0, 0.08, vUp)));
    gl_FragColor = vec4(colour, alpha * uOpacity);
    #include <colorspace_fragment>
  }
`

function createLayerMaterial(layer: (typeof LAYERS)[number], horizon: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      uTime: { value: 0 },
      uShape: { value: new THREE.Vector4(0, 0, HALF_WIDTH, BOW) },
      uBehind: { value: layer.behind },
      uLayer: { value: new THREE.Vector4(layer.top, layer.scale, layer.roll, layer.seed) },
      uBody: { value: new THREE.Color(0x9a5c34) },
      uShade: { value: new THREE.Color(0x5e3220) },
      uRim: { value: new THREE.Color(0xffc07a) },
      uHorizon: { value: new THREE.Color(horizon) },
      uHaze: { value: 0 },
      uOpacity: { value: 1 },
    },
    transparent: true,
    depthWrite: false,
    fog: false,
  })
}

/**
 * A desert level's haboob (its `mechanics.haboob`, #1363), timed from the level's weather wave: the storm's `insideAt` is
 * that wave's start, the second the rider goes into it (its `HABOOB` for the sun flare's veil while mounted).
 */
export default function Haboob({ waves, atmosphere }: Pick<MechanicProps<true>, 'waves' | 'atmosphere'>) {
  const insideAt = useMemo(() => levelWeather(waves)?.wave.spawnDelay, [waves])
  useEffect(() => {
    if (insideAt === undefined) return
    HABOOB.insideAt = insideAt
    return () => {
      HABOOB.insideAt = NaN
    }
  }, [insideAt])
  return insideAt === undefined ? null : <Storm insideAt={insideAt} horizon={atmosphere.sky.horizon} day={!atmosphere.lampGlow} />
}

/**
 * Three layered curtains of billowing dust (one plane each, shaped
 * and moved in the vertex shader, so no per-frame geometry) standing across the ride's frame beyond the Pyramid from GO,
 * rolling in as `haboob.hot.ts` says and gone once the rider is inside it at `insideAt`; and the dusk it leaves, written
 * to `DUSK` every frame on level time (`levelTime()`: a restart clears it, a Boss Rush stage starts in it).
 * `day` false (a Night Ride) keeps the dusk and draws no wall.
 */
function Storm({ insideAt, horizon, day }: { insideAt: number; horizon: number; day: boolean }) {
  const geometry = useMemo(() => new THREE.PlaneGeometry(1, 1, 64, 1).translate(0.5, 0.5, 0), [])
  const materials = useMemo(() => LAYERS.map((l) => createLayerMaterial(l, horizon)), [horizon])
  const group = useMemo(() => {
    const g = new THREE.Group()
    g.rotation.y = PYRAMID.yaw
    g.name = 'Haboob'
    for (const material of materials) {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.frustumCulled = false
      mesh.renderOrder = RENDER_ORDER
      g.add(mesh)
    }
    return g
  }, [geometry, materials])

  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials])
  useEffect(
    () => () => {
      DUSK.value = 0
    },
    [],
  )

  useFrame(({ camera }) => {
    const t = levelTime()
    DUSK.value = duskBlend(insideAt, t)
    const opacity = day ? wallOpacity(insideAt, t) : 0
    group.visible = opacity > 0
    if (!group.visible) return
    const front = wallDistance(insideAt, t)
    const height = wallHeight(insideAt, t)
    // The rider's distance to the front, along the ride's frame
    const along = camera.position.x * RIDE_FRAME.cos - camera.position.z * RIDE_FRAME.sin
    const haze = HAZE.most * THREE.MathUtils.clamp((front - along - HAZE.from) / (HAZE.to - HAZE.from), 0, 1)
    for (const material of materials) {
      const u = material.uniforms
      u.uTime.value = t
      ;(u.uShape.value as THREE.Vector4).x = front
      ;(u.uShape.value as THREE.Vector4).y = height
      u.uHaze.value = haze
      u.uOpacity.value = opacity
    }
  })

  return <primitive object={group} />
}
