import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { valueNoiseGlsl } from '../../shared/noiseGlsl'
import { WATER_HOLE } from '../../shared/OceanWater'
import { WATER_COLOURS } from '../../shared/waterSurface'
import { WATER_WAVE_GLSL } from '../../shared/waterWaves'
import type { MechanicProps } from '@/levels/levelMechanics'
import { distanceAtT } from '@/track/arcLength.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import { placeSound, sfx } from '@/audio/sfx'
import { useGameStore } from '@/store/useGameStore'
import {
  FUNNEL, funnelDepth, funnelRadius, funnelSlope, funnelY, maelstromOpen, maelstromSite, spiralAt, spiralSeconds, type MaelstromSpec, type SpiralPoint,
} from './maelstrom'
import { MAELSTROM_NOW } from './maelstromNow'
import { useDispose } from '../../shared/useDispose'
import { prefersReducedMotion } from '@/ui/reducedMotion'
import { feedbackSeconds, sceneSeconds } from '@/testing/e2eState'
import { clamp01 } from '@/utils/ease'
import { patchShader } from '../../shared/patchShader'

/** Rings from the eye to the edge of its reach (closer together at the eye, where the wall is steep) and segments round it. */
const RINGS = 24
const SEGMENTS = 72
/** Seconds one life of the foam lasts (`fragmentFunnel`). */
const TURN_SECONDS = 1.8
const PLANK = 0x9a6236
/**
 * Neither mesh hides a target from the sight check (`lineOfSight.ts`): shots pass through the planks, and a ray would meet
 * the funnel as the flat disc it is before its shader sinks it.
 */
const SEE_THROUGH = { seeThrough: true }
/** The planks' reach, for culling: their matrices move every frame. */
const bounds = new THREE.Sphere(new THREE.Vector3(), FUNNEL.radius * FUNNEL.reach)
/** The eye, for the roar: one vector, set every frame. */
const _eye = new THREE.Vector3()

/** A unit disc in x / z, its rings bunched toward the centre; the shader sinks it into the funnel. */
function createFunnelGeometry(): THREE.BufferGeometry {
  const geo = new THREE.RingGeometry(0, 1, SEGMENTS, RINGS).rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const bunch = Math.hypot(pos.getX(i), pos.getZ(i)) ** 0.4
    pos.setXYZ(i, pos.getX(i) * bunch, 0, pos.getZ(i) * bunch)
  }
  // The shader moves it down by up to the depth; keep it from being culled while its edge is in view.
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1)
  return geo
}

const vertexHead = /* glsl */ `
uniform float uDepth;
uniform float uSwell;
${WATER_WAVE_GLSL}
varying vec2 vDisc;
`

// The mesh is scaled by its reach in x / z, so the disc is a unit one here and the normal matrix undoes the scale.
// `wallDown` is `normalFunnel`'s, which three runs first. The swell
// fades out toward the eye.
const vertexFunnel = /* glsl */ `
vDisc = position.xz;
transformed.y = nR * waterWave((modelMatrix * vec4(position, 1.0)).xz, uSwell) - uDepth * pow(wallDown, ${FUNNEL.profile.toFixed(1)});
`

// The upward normal `(-slope * outward, 1)` (`funnelSlope`): the wall climbs outward, so it leans in toward the eye.
const normalFunnel = /* glsl */ `
float nR = length(position.xz);
float wallDown = 1.0 - min(nR, 1.0);
vec2 nDir = position.xz / max(nR, 1e-4);
float nSlope = uDepth * ${FUNNEL.profile.toFixed(1)} * pow(wallDown, ${(FUNNEL.profile - 1).toFixed(1)});
objectNormal = normalize(vec3(-nDir.x * nSlope, 1.0, -nDir.y * nSlope));
`

// `swirlFoam`: the foam `life` (0 to 1) of the way through its life, in arms and finer threads along the way the water runs
// in, torn by noise; `turned` is how far the water there has carried it.
const fragmentHead = /* glsl */ `
uniform float uTime;
uniform vec3 uRim;
uniform vec3 uDeep;
uniform vec3 uFoam;
varying vec2 vDisc;
${valueNoiseGlsl}

float swirlFoam(float rho, float life) {
  float turned = (life - 0.5) * ${TURN_SECONDS.toFixed(1)} / (rho + 0.15);
  float ang = atan(vDisc.y, vDisc.x) - turned;
  vec2 at = rho * vec2(cos(ang), sin(ang));
  float run = log(rho);
  float torn = vnoise(at * 13.0);
  float arms = sin(ang * 4.0 + run * 9.0 + torn * 2.5);
  float threads = sin(ang * 11.0 + run * 25.0 + torn * 5.0);
  return smoothstep(0.35, 1.0, arms * 0.6 + threads * 0.4 + (vnoise(at * 31.0) - 0.5) * 0.9) * smoothstep(0.2, 0.55, torn);
}
`

// The sea's own colour where it starts to bend, darkening down the wall to a black eye. The foam turns faster nearer the
// eye, which would wind it up without end: two lives of it, half a life apart, each fade out before they shear too far.
const fragmentFunnel = /* glsl */ `
float rho = max(length(vDisc), 0.01);
vec3 funnel = mix(uDeep, uRim, smoothstep(0.35, 0.85, rho)) * mix(0.12, 1.0, smoothstep(0.06, 0.5, rho));
float life = fract(uTime / ${TURN_SECONDS.toFixed(1)});
float foam = mix(swirlFoam(rho, fract(life + 0.5)), swirlFoam(rho, life), 1.0 - abs(life * 2.0 - 1.0));
diffuseColor.rgb = mix(funnel, uFoam, foam * smoothstep(0.04, 0.3, rho) * 0.85);
`

/** The wreckage going round: planks `[across, high, long]`, each from `from` out, `step` further for the next. */
const PLANKS = { count: 12, size: [5, 2.5, 22], from: 105, step: 9 } as const
// Each plank rides the swell as the funnel under it does (`vertexFunnel`): a rise in the world, brought into its own axes.
const plankHead = /* glsl */ `
uniform float uSwell;
${WATER_WAVE_GLSL}
`
const plankSwell = /* glsl */ `
vec3 plankAt = instanceMatrix[3].xyz;
float swell = waterWave((modelMatrix * vec4(plankAt, 1.0)).xz, uSwell) * length(plankAt.xz) / ${(FUNNEL.radius * FUNNEL.reach).toFixed(1)};
transformed += swell * (vec3(0.0, 1.0, 0.0) * mat3(instanceMatrix)) / max(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), 1e-4);
`
/** Its share of the full pace under reduced motion. */
const CALM = 0.3

const _spiral: SpiralPoint = { r: 0, angle: 0, s: 0 }
const _plank = new THREE.Object3D()
_plank.rotation.order = 'YXZ'

/** Lays the planks on the wall at `time`: each spirals in along `spiralAt`, lying along its way round, and starts over once swallowed. */
function layPlanks(planks: THREE.InstancedMesh, time: number, radius: number, depth: number) {
  const open = radius / FUNNEL.radius
  for (let i = 0; i < PLANKS.count; i++) {
    const r0 = PLANKS.from + i * PLANKS.step
    const { r, angle, s } = spiralAt(r0, i * 2.4, (time + i * 1.7) % spiralSeconds(r0), _spiral)
    const at = r * open
    _plank.position.set(Math.cos(angle) * at, funnelY(at, radius, depth) + 1, Math.sin(angle) * at)
    _plank.rotation.set(0, -angle, Math.atan(funnelSlope(at, radius, depth)))
    _plank.scale.setScalar(open * Math.max(0, Math.min(1, s * 6, (0.75 - s) * 3)) * (0.6 + (i % 3) * 0.2))
    _plank.updateMatrix()
    planks.setMatrixAt(i, _plank.matrix)
  }
  planks.instanceMatrix.needsUpdate = true
}

/**
 * Level 3's Maelstrom (#1378): from `spec.openSeconds` a whirlpool opens in the sea and deepens into a funnel by
 * `spec.fullSeconds` (`maelstrom.ts`, on ride distance), the sea cut away over it (`WATER_HOLE`). One mesh, sunk by its
 * vertex shader; it publishes where it stands to `MAELSTROM_NOW` for the Kraken and the jellyfish.
 */
export default function Maelstrom({ config: spec, track, speeds }: MechanicProps<MaelstromSpec>) {
  const site = useMemo(() => maelstromSite(track, speeds, spec), [track, speeds, spec])
  const geometry = useMemo(createFunnelGeometry, [])
  const { material, uniforms } = useMemo(() => {
    const look = WATER_COLOURS
    const uniforms = {
      uTime: { value: 0 },
      uDepth: { value: 0 },
      uSwell: { value: 0 },
      uRim: { value: new THREE.Color(look.mid) },
      uDeep: { value: new THREE.Color(look.deep).multiplyScalar(0.6) },
      uFoam: { value: new THREE.Color(look.foam) },
    }
    const material = new THREE.MeshLambertMaterial()
    patchShader(material, 'ocean-maelstrom', uniforms, {
      common: vertexHead,
      beginnormal_vertex: normalFunnel,
      begin_vertex: vertexFunnel,
    }, {
      common: fragmentHead,
      color_fragment: fragmentFunnel,
    })
    return { material, uniforms }
  }, [])
  const plankGeometry = useMemo(() => new THREE.BoxGeometry(...PLANKS.size), [])
  const plankMaterial = useMemo(
    () => patchShader(new THREE.MeshLambertMaterial({ color: PLANK }), 'ocean-maelstrom-planks', { uSwell: uniforms.uSwell }, {
      common: plankHead,
      begin_vertex: plankSwell,
    }),
    [uniforms],
  )
  const meshRef = useRef<THREE.Mesh>(null)
  const planksRef = useRef<THREE.InstancedMesh>(null)
  const fill = useRef(0)
  const settled = useRef(0)

  useDispose(geometry, material, plankGeometry, plankMaterial)
  useEffect(
    () => () => {
      WATER_HOLE.value.set(0, 0, 0)
      MAELSTROM_NOW.radius = 0
      MAELSTROM_NOW.depth = 0
      MAELSTROM_NOW.risen = false
      sfx().maelstrom(0, 0, 0, 0)
    },
    [],
  )

  useFrame(({ clock, camera }, delta) => {
    const mesh = meshRef.current
    const planks = planksRef.current
    if (!mesh || !planks) return
    const open = maelstromOpen(site, distanceAtT(track, rideProgress()))
    const radius = funnelRadius(open)
    // A new run (Replay) starts shut, with no Kraken in it yet.
    if (open <= 0) MAELSTROM_NOW.risen = false
    const pour = feedbackSeconds(delta) / FUNNEL.fillSeconds
    fill.current = open > 0 ? clamp01(fill.current + (MAELSTROM_NOW.risen ? pour : -pour)) : 0
    settled.current = open > 0 ? Math.max(settled.current, fill.current) : 0
    const depth = funnelDepth(open, fill.current)
    MAELSTROM_NOW.x = site.x
    MAELSTROM_NOW.z = site.z
    MAELSTROM_NOW.radius = radius
    MAELSTROM_NOW.depth = depth
    // The roar (#1564) comes from the eye, grows as it opens and the rider nears it, and settles for the fight as it first fills; never behind the results.
    _eye.set(site.x, -depth, site.z)
    const roarOpen = useGameStore.getState().phase === 'results' ? 0 : open
    sfx().maelstrom(roarOpen, settled.current, camera.position.distanceTo(_eye), roarOpen > 0 ? placeSound(_eye)?.pan ?? 0 : 0)
    WATER_HOLE.value.set(site.x, site.z, radius * FUNNEL.hole)
    mesh.visible = radius > 0
    planks.visible = mesh.visible
    if (!mesh.visible) return
    const reach = radius * FUNNEL.reach
    mesh.scale.set(reach, 1, reach)
    uniforms.uDepth.value = depth
    uniforms.uSwell.value = sceneSeconds(clock.elapsedTime)
    const time = uniforms.uSwell.value * (prefersReducedMotion() ? CALM : 1)
    uniforms.uTime.value = time
    layPlanks(planks, time, radius, depth)
  })

  return (
    <group position={[site.x, -FUNNEL.sink, site.z]}>
      <mesh ref={meshRef} geometry={geometry} material={material} userData={SEE_THROUGH} visible={false} />
      <instancedMesh ref={planksRef} args={[plankGeometry, plankMaterial, PLANKS.count]} boundingSphere={bounds} userData={SEE_THROUGH} visible={false} />
    </group>
  )
}
