import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { levelTime } from '@/store/useGameStore'
import { e2eGrid, isE2E } from '@/testing/e2eState'
import type { BossDefeatedEvent, BossHitEvent } from '@/entities/bosses/BossBase'
import type { MechanicProps } from '@/levels/levelMechanics'
import { DUSK } from '../../shared/dusk'
import { trackExtent } from '../../shared/trackScatter'
import { CITY_REACH } from './cityLayout'
import { arcFlash, clearDistricts, duskAt, GRID_DOWN, layoutDistricts, litShare, RELIGHT, relightDistrict, stepGrid } from './grid'
import { LIVE_GRID, liveLitAt, resetGrid, writeGridUniforms } from './gridLights'

/** The arc's quad (units across) at the substation, ~1500 from the crest: the flash and its sparks. */
const ARC_SIZE = 520
/** How far past white the arc burns at its peak, for the bloom. */
const ARC_GAIN = 6

const arcVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

// A blue-white core and a burst of spark streaks round it, all scaled by the strike's envelope
const arcFragment = /* glsl */ `
uniform float uFlash;
varying vec2 vUv;
void main() {
  float r = length(vUv);
  float a = atan(vUv.y, vUv.x);
  float core = exp(-r * r * 40.0) + 0.35 * exp(-r * r * 6.0);
  float rays = pow(abs(cos(a * 5.0 + 0.7)) * abs(cos(a * 3.0 - 1.3)), 24.0) * smoothstep(1.0, 0.1, r) * step(0.08, r);
  float glow = (core + rays * 0.8) * uFlash * ${ARC_GAIN.toFixed(1)};
  gl_FragColor = vec4(vec3(0.72, 0.84, 1.0) * glow, 1.0);
}
`

/**
 * The emergency searchlights that come on in the dark (#2099): each stands in a street at (`at` × the city's reach from
 * its centre, `angle`), tilted `tilt` off the vertical and sweeping round at `spin` rad/s; on as its block's power is out.
 * Slow sweeps, never a flash.
 */
const SEARCHLIGHTS = [
  { at: 0.12, angle: 0.4, tilt: 0.42, spin: 0.22 },
  { at: 0.32, angle: 2.3, tilt: 0.34, spin: -0.18 },
  { at: 0.38, angle: 4.1, tilt: 0.48, spin: 0.26 },
  { at: 0.55, angle: 5.5, tilt: 0.38, spin: -0.2 },
  { at: 0.6, angle: 1.3, tilt: 0.3, spin: 0.16 },
] as const
/** A beam's length and its far end's radius (units). */
const BEAM_LENGTH = 1500
const BEAM_RADIUS = 55

const beamVertex = /* glsl */ `
varying float vAlong;
varying float vFacing;
varying float vDepth;
void main() {
  vAlong = uv.y;
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  vFacing = abs(dot(normalize(normalMatrix * normal), normalize(-view.xyz)));
  vDepth = -view.z;
  gl_Position = projectionMatrix * view;
}
`

// Brightest at the lamp and down the beam's middle, soft at its sides, gone by its far end and faded near the camera so
// a beam the car passes through never walls the view
const beamFragment = /* glsl */ `
uniform float uOn;
varying float vAlong;
varying float vFacing;
varying float vDepth;
void main() {
  float facing = smoothstep(0.2, 1.0, vFacing);
  float glow = pow(1.0 - vAlong, 1.6) * facing * facing * smoothstep(200.0, 900.0, vDepth) * uOn * 0.3;
  gl_FragColor = vec4(vec3(0.62, 0.72, 0.95) * glow, 1.0);
}
`

/**
 * Grid Down (#1406, pure in `grid.ts`): steps the blackout's fronts on level time (`levelTime()`, so a
 * restart starts lit and a Boss Rush stage starts dark) into `LIVE_GRID` and the city materials' uniforms, darkens the
 * run's light by the car's block (`DUSK`, the city's `AtmosphereConfig.dusk`), strikes the substation's arc, calls it,
 * relights the dark district nearest the Helicopter at each hit on its hub (#1408, #2099), brings the rest back from where it
 * falls, "Lights On!", and sweeps the emergency searchlights while their blocks are dark. Puts the city back on when it
 * unmounts.
 */
export default function GridDown({ track, groundFn }: Pick<MechanicProps<true>, 'track' | 'groundFn'>) {
  const reach = useMemo(() => trackExtent(track) * CITY_REACH, [track])
  useEffect(() => layoutDistricts(LIVE_GRID, reach), [reach])
  const beams = useMemo(
    () =>
      SEARCHLIGHTS.map(({ at, angle }) => {
        const x = Math.cos(angle) * at * reach
        const z = Math.sin(angle) * at * reach
        return { x, y: groundFn(x, z), z }
      }),
    [reach, groundFn],
  )
  const beamGeometry = useMemo(
    () => new THREE.CylinderGeometry(BEAM_RADIUS, 4, BEAM_LENGTH, 16, 1, true).translate(0, BEAM_LENGTH / 2, 0),
    [],
  )
  const beamMaterials = useMemo(
    () =>
      SEARCHLIGHTS.map(
        () =>
          new THREE.ShaderMaterial({
            uniforms: { uOn: { value: 0 } },
            vertexShader: beamVertex,
            fragmentShader: beamFragment,
            blending: THREE.AdditiveBlending,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            fog: false,
            toneMapped: false,
          }),
      ),
    [],
  )
  const beamRefs = useRef<(THREE.Group | null)[]>([])
  const fell = useRef<{ at: number; x: number; z: number } | null>(null)
  const lastT = useRef<number | null>(null)
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uFlash: { value: 0 } },
        vertexShader: arcVertex,
        fragmentShader: arcFragment,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
    [],
  )
  const geometry = useMemo(() => new THREE.PlaneGeometry(ARC_SIZE, ARC_SIZE), [])
  const arc = useRef<THREE.Mesh>(null)

  useEffect(() => {
    const onHit = (e: unknown) => {
      const { weakPoint, position } = e as BossHitEvent
      if (weakPoint === 'hub') relightDistrict(LIVE_GRID, levelTime(), position.x, position.z)
    }
    const onDefeated = (e: unknown) => {
      const { position } = e as BossDefeatedEvent
      fell.current = { at: levelTime(), x: position.x, z: position.z }
      eventBus.emit('wave:announce', RELIGHT.label)
    }
    eventBus.on('boss:hit', onHit)
    eventBus.on('boss:defeated', onDefeated)
    return () => {
      eventBus.off('boss:hit', onHit)
      eventBus.off('boss:defeated', onDefeated)
    }
  }, [])
  useEffect(
    () => () => {
      material.dispose()
      geometry.dispose()
      beamGeometry.dispose()
      for (const m of beamMaterials) m.dispose()
      resetGrid()
      DUSK.value = 0
      if (isE2E) e2eGrid.mounted = false
    },
    [material, geometry, beamGeometry, beamMaterials],
  )

  useFrame(({ camera }) => {
    const t = levelTime()
    // A restart: the boss hasn't fallen in this run
    if (fell.current && t < fell.current.at) fell.current = null
    if (LIVE_GRID.relit > 0 && t < LIVE_GRID.districts[0].at) clearDistricts(LIVE_GRID)
    const f = fell.current
    stepGrid(LIVE_GRID, t, f ? f.at : null, f?.x, f?.z)
    writeGridUniforms()
    DUSK.value = duskAt(LIVE_GRID, camera.position.x, camera.position.z)

    const flash = arcFlash(t)
    material.uniforms.uFlash.value = flash
    if (arc.current) {
      arc.current.visible = flash > 0
      arc.current.quaternion.copy(camera.quaternion)
    }
    for (let i = 0; i < SEARCHLIGHTS.length; i++) {
      const on = 1 - liveLitAt(beams[i].x, beams[i].z)
      beamMaterials[i].uniforms.uOn.value = on
      const beam = beamRefs.current[i]
      if (!beam) continue
      beam.visible = on > 0.01
      beam.rotation.y = SEARCHLIGHTS[i].angle + t * SEARCHLIGHTS[i].spin
    }
    // The showman calls it as the arc strikes (not on a Boss Rush stage that starts past it)
    if (lastT.current !== null && lastT.current < GRID_DOWN.at && t >= GRID_DOWN.at) eventBus.emit('wave:announce', GRID_DOWN.label)
    lastT.current = t
    if (isE2E) {
      e2eGrid.mounted = true
      e2eGrid.litShare = litShare(LIVE_GRID, reach)
      e2eGrid.dusk = DUSK.value
      e2eGrid.flash = flash
      e2eGrid.relit = f !== null
      e2eGrid.districts = LIVE_GRID.relit
    }
  })

  const { x, y, z } = GRID_DOWN.substation
  return (
    <>
      <mesh ref={arc} geometry={geometry} material={material} position={[x, y, z]} visible={false} frustumCulled={false} renderOrder={12} />
      {beams.map((b, i) => (
        <group
          key={i}
          ref={(g) => {
            beamRefs.current[i] = g
          }}
          position={[b.x, b.y, b.z]}
          visible={false}
        >
          <mesh geometry={beamGeometry} material={beamMaterials[i]} rotation={[SEARCHLIGHTS[i].tilt, 0, 0]} renderOrder={11} />
        </group>
      ))}
    </>
  )
}
