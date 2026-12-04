import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { AtmosphereConfig } from '../../atmosphere'
import { valueNoiseGlsl } from '../../shared/noiseGlsl'
import { WATER_HOLE } from '../../shared/OceanWater'
import { WATER_COLOURS } from '../../shared/waterSurface'
import type { ArcTable } from '@/track/arcLength'
import { distanceAtT } from '@/track/arcLength.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import type { RideSpeeds } from '@/track/ridePhysics'
import type { MaelstromSpec } from '@/types/level'
import { placeSound, sfx } from '@/audio/sfx'
import { roarLevel } from '@/audio/sfxDesign'
import { useGameStore } from '@/store/useGameStore'
import { FUNNEL, funnelDepth, funnelRadius, maelstromOpen, maelstromSite } from './maelstrom'
import { MAELSTROM_NOW } from './maelstromNow'

/** Rings from the eye to the rim (closer together at the eye, where the wall is steep) and segments round it. */
const RINGS = 24
const SEGMENTS = 72
const REEF = 0xd8735a
const WRECK = 0x3a2a1c
/** The eye, for the roar: one vector, set every frame. */
const _eye = new THREE.Vector3()

/** A unit disc in x / z, its rings bunched toward the centre; the shader sinks it into the funnel. */
function createFunnelGeometry(): THREE.BufferGeometry {
  const positions: number[] = [0, 0, 0]
  for (let ring = 1; ring <= RINGS; ring++) {
    const r = Math.pow(ring / RINGS, 1.4)
    for (let s = 0; s < SEGMENTS; s++) {
      const a = (s / SEGMENTS) * Math.PI * 2
      positions.push(Math.cos(a) * r, 0, Math.sin(a) * r)
    }
  }
  const index: number[] = []
  const at = (ring: number, s: number) => 1 + (ring - 1) * SEGMENTS + (s % SEGMENTS)
  for (let s = 0; s < SEGMENTS; s++) index.push(0, at(1, s + 1), at(1, s))
  for (let ring = 1; ring < RINGS; ring++) {
    for (let s = 0; s < SEGMENTS; s++) {
      index.push(at(ring, s), at(ring, s + 1), at(ring + 1, s), at(ring, s + 1), at(ring + 1, s + 1), at(ring + 1, s))
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  // The shader moves it down by up to the depth; keep it from being culled while the rim is in view.
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1)
  return geo
}

const vertexHead = /* glsl */ `
uniform float uDepth;
varying vec2 vDisc;
`

// The mesh is scaled by the radius in x / z, so the disc is a unit one here and the normal matrix undoes the scale.
const vertexFunnel = /* glsl */ `
vDisc = position.xz;
float discR = length(position.xz);
float wallDown = 1.0 - min(discR, 1.0);
transformed.y = -uDepth * pow(wallDown, ${FUNNEL.profile.toFixed(1)});
`

// The upward normal `(-slope * outward, 1)` (`funnelSlope`): the wall climbs outward, so it leans in toward the eye.
const normalFunnel = /* glsl */ `
float nR = length(position.xz);
vec2 nDir = nR > 1e-4 ? position.xz / nR : vec2(0.0);
float nSlope = uDepth * ${FUNNEL.profile.toFixed(1)} * pow(1.0 - min(nR, 1.0), ${(FUNNEL.profile - 1).toFixed(1)});
objectNormal = normalize(vec3(-nDir.x * nSlope, 1.0, -nDir.y * nSlope));
`

const fragmentHead = /* glsl */ `
uniform float uTime;
uniform float uOpen;
uniform vec3 uRim;
uniform vec3 uDeep;
uniform vec3 uFoam;
uniform vec3 uReef;
uniform vec3 uWreck;
varying vec2 vDisc;
${valueNoiseGlsl}
`

// Rim the sea's own colour, darkening down the wall; the reef and an old wreck's ribs show through low on it, and foam
// streaks spiral in to the eye (anticlockwise from above, like everything it carries).
const fragmentFunnel = /* glsl */ `
float rho = max(length(vDisc), 0.001);
float ang = atan(vDisc.y, vDisc.x);
float down = 1.0 - rho;
vec3 funnel = mix(uRim, uDeep, smoothstep(0.02, 0.45, down));
float bed = smoothstep(0.35, 0.6, down) * uOpen;
float reef = smoothstep(0.55, 0.8, vnoise(vec2(ang * 7.0, rho * 10.0))) * bed;
funnel = mix(funnel, uReef, reef * 0.75);
float sector = 1.0 - smoothstep(0.25, 0.45, abs(mod(ang + 2.2, 6.28318) - 3.14159));
float ribs = step(0.72, fract(ang * 18.0)) * sector * bed * (1.0 - smoothstep(0.75, 0.85, down));
funnel = mix(funnel, uWreck, ribs);
float swirl = ang * 5.0 - log(rho) * 7.0 - uTime * 2.4;
float streak = sin(swirl) * 0.5 + 0.5 + (vnoise(vec2(ang * 4.0, rho * 14.0 + uTime)) - 0.5) * 0.7;
float foam = smoothstep(0.62, 0.92, streak) * (0.4 + 0.6 * smoothstep(0.6, 0.95, rho)) * uOpen;
// The lip: a band of churned white where the sea pours over the rim, which outlines the hole from afar.
foam = max(foam, smoothstep(0.8, 0.88, rho) * (0.75 + 0.25 * sin(swirl * 2.0)) * uOpen);
diffuseColor.rgb = mix(funnel, uFoam, foam * 0.9);
`

/** An open band one high round a unit circle, its foot at y 0; scaled to the rim and `FUNNEL.spray` high. */
function createSprayGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(1, 1, 1, SEGMENTS, 1, true)
  geo.translate(0, 0.5, 0)
  return geo
}

const sprayVertexHead = /* glsl */ `
varying vec2 vSpray;
`
const sprayVertex = /* glsl */ `
vSpray = vec2(atan(position.z, position.x), position.y);
`
const sprayFragmentHead = /* glsl */ `
uniform float uTime;
uniform float uOpen;
varying vec2 vSpray;
${valueNoiseGlsl}
`
// Plumes of spray thrown up round the rim, thinning upward and turning with the water.
const sprayFragment = /* glsl */ `
vec2 round = vec2(cos(vSpray.x + uTime * 0.25), sin(vSpray.x + uTime * 0.25));
float plume = vnoise(round * 9.0 + vec2(0.0, vSpray.y * 2.0 - uTime * 0.8));
float top = 0.35 + 0.65 * vnoise(round * 4.0 + uTime * 0.2);
diffuseColor.a *= smoothstep(0.25, 0.65, plume) * (1.0 - smoothstep(top * 0.5, top, vSpray.y)) * uOpen;
`

/**
 * Level 3's Maelstrom (#1378): from `spec.openSeconds` a whirlpool opens in the sea and deepens into a funnel by
 * `spec.fullSeconds` (`maelstrom.ts`, on ride distance), the sea cut away over it (`WATER_HOLE`). One mesh, sunk by its
 * vertex shader; it publishes where it stands to `MAELSTROM_NOW` for the Kraken and the jellyfish.
 */
export default function Maelstrom({
  track,
  speeds,
  spec,
  atmosphere,
}: {
  track: ArcTable
  speeds: RideSpeeds
  spec: MaelstromSpec
  atmosphere: AtmosphereConfig
}) {
  const site = useMemo(() => maelstromSite(track, speeds, spec), [track, speeds, spec])
  const geometry = useMemo(createFunnelGeometry, [])
  const { material, uniforms } = useMemo(() => {
    const look = atmosphere.water ?? WATER_COLOURS
    const uniforms = {
      uTime: { value: 0 },
      uOpen: { value: 0 },
      uDepth: { value: 0 },
      uRim: { value: new THREE.Color(look.mid) },
      uDeep: { value: new THREE.Color(look.deep).multiplyScalar(0.35) },
      uFoam: { value: new THREE.Color(look.foam) },
      uReef: { value: new THREE.Color(REEF) },
      uWreck: { value: new THREE.Color(WRECK) },
    }
    const material = new THREE.MeshLambertMaterial()
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${vertexHead}`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${normalFunnel}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertexFunnel}`)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${fragmentHead}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${fragmentFunnel}`)
    }
    material.customProgramCacheKey = () => 'ocean-maelstrom'
    return { material, uniforms }
  }, [atmosphere])
  const sprayGeometry = useMemo(createSprayGeometry, [])
  const sprayMaterial = useMemo(() => {
    const spray = new THREE.MeshBasicMaterial({
      color: uniforms.uFoam.value,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    spray.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime
      shader.uniforms.uOpen = uniforms.uOpen
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${sprayVertexHead}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${sprayVertex}`)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${sprayFragmentHead}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${sprayFragment}`)
    }
    spray.customProgramCacheKey = () => 'ocean-maelstrom-spray'
    return spray
  }, [uniforms])
  const meshRef = useRef<THREE.Mesh>(null)
  const sprayRef = useRef<THREE.Mesh>(null)
  const fill = useRef(0)

  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])
  useEffect(() => () => sprayGeometry.dispose(), [sprayGeometry])
  useEffect(() => () => sprayMaterial.dispose(), [sprayMaterial])
  useEffect(
    () => () => {
      WATER_HOLE.value.set(0, 0, 0)
      MAELSTROM_NOW.radius = 0
      MAELSTROM_NOW.depth = 0
      MAELSTROM_NOW.risen = false
      sfx().maelstrom(0, 0)
    },
    [],
  )

  useFrame(({ clock, camera }, delta) => {
    const mesh = meshRef.current
    const spray = sprayRef.current
    if (!mesh || !spray) return
    const open = maelstromOpen(site, distanceAtT(track, rideProgress()))
    const radius = funnelRadius(open)
    // A new run (Replay) starts shut, with no Kraken in it yet.
    if (open <= 0) MAELSTROM_NOW.risen = false
    fill.current = MAELSTROM_NOW.risen ? Math.min(1, fill.current + delta / FUNNEL.fillSeconds) : 0
    const depth = funnelDepth(open, fill.current)
    MAELSTROM_NOW.x = site.x
    MAELSTROM_NOW.z = site.z
    MAELSTROM_NOW.radius = radius
    MAELSTROM_NOW.depth = depth
    // The roar (#1564) comes from the eye, grows as it opens and the rider nears it, and settles as it fills; never behind the results.
    _eye.set(site.x, -depth, site.z)
    const roar = useGameStore.getState().phase === 'results' ? 0 : roarLevel(open, fill.current, camera.position.distanceTo(_eye))
    sfx().maelstrom(roar, roar > 0 ? placeSound(_eye)?.pan ?? 0 : 0)
    WATER_HOLE.value.set(site.x, site.z, radius * FUNNEL.hole)
    mesh.visible = radius > 0
    spray.visible = mesh.visible
    if (!mesh.visible) return
    mesh.scale.set(radius, 1, radius)
    spray.scale.set(radius * FUNNEL.hole, FUNNEL.spray * (0.4 + 0.6 * open), radius * FUNNEL.hole)
    uniforms.uOpen.value = open
    uniforms.uDepth.value = depth
    uniforms.uTime.value = clock.elapsedTime
  })

  return (
    <>
      <mesh ref={meshRef} geometry={geometry} material={material} position={[site.x, 0, site.z]} visible={false} />
      <mesh ref={sprayRef} geometry={sprayGeometry} material={sprayMaterial} position={[site.x, 0, site.z]} visible={false} />
    </>
  )
}
