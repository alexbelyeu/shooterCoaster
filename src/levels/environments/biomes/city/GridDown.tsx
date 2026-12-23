import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { levelTime } from '@/store/useGameStore'
import { e2eGrid, isE2E } from '@/testing/e2eState'
import type { BossDefeatedEvent, BossHitEvent } from '@/entities/bosses/BossBase'
import type { ArcTable } from '@/track/arcLength'
import { DUSK } from '../../shared/dusk'
import { trackExtent } from '../../shared/trackScatter'
import { CITY_REACH } from './cityLayout'
import { quadVertex } from './cityShaders'
import { STREET_GRID } from './config'
import { arcFlash, clearDistricts, duskAt, GRID_DOWN, layoutDistricts, LOCKDOWN_AT, RELIGHT, relightDistrict, stepGrid, SURGES } from './grid'
import { LIVE_GRID, liveLitAt, LOCKDOWN_AGE, resetGrid, SURGE_Y, writeGridUniforms } from './gridLights'
import { useDispose } from '../../shared/useDispose'

/** The arc's quad (units across) at the substation, ~1500 from the crest: the flash and its sparks. */
const ARC_SIZE = 520
/** How far past white the arc burns at its peak, for the bloom. */
const ARC_GAIN = 6
const ARC_TINT = [0.72, 0.84, 1]
/** A surge's share of the arc's glow: on the street, a fifth as far away. */
const SURGE_FLASH = 0.25

// A blue-white core and a burst of spark streaks round it, all scaled by the strike's envelope
const arcFragment = /* glsl */ `
uniform float uFlash;
uniform vec3 uTint;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float a = atan(p.y, p.x);
  float core = exp(-r * r * 40.0) + 0.35 * exp(-r * r * 6.0);
  float rays = pow(abs(cos(a * 5.0 + 0.7)) * abs(cos(a * 3.0 - 1.3)), 24.0) * smoothstep(1.0, 0.1, r) * step(0.08, r);
  float glow = (core + rays * 0.8) * uFlash * ${ARC_GAIN.toFixed(1)};
  gl_FragColor = vec4(uTint * glow, 1.0);
}
`

/**
 * Grid Down (#1406, pure in `grid.ts`): steps the blackout's fronts on level time (`levelTime()`, so a
 * restart starts lit and a Boss Rush stage starts dark) into `LIVE_GRID` and the city materials' uniforms, darkens the
 * run's light by the car's block (`DUSK`, the city's `AtmosphereConfig.dusk`), strikes the substation's arc and
 * the surges' (#2461) with the same quad, calls it,
 * relights the dark district nearest the Helicopter at each hit on its hub (#1408, #2099) and brings the rest back from where it
 * falls, "Lights On!". Times the highway's lockdown signals too (#2291). Puts the city back on when it unmounts.
 */
export default function GridDown({ track }: { track: ArcTable }) {
  const reach = useMemo(() => trackExtent(track) * CITY_REACH, [track])
  useEffect(() => {
    layoutDistricts(LIVE_GRID, reach)
    if (isE2E) e2eGrid.city = { litAt: liveLitAt, pitch: STREET_GRID.pitch, reach }
  }, [reach])
  const fell = useRef<{ at: number; x: number; z: number } | null>(null)
  const lastT = useRef<number | null>(null)
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uFlash: { value: 0 }, uTint: { value: new THREE.Color() } },
        vertexShader: quadVertex,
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
      resetGrid()
      DUSK.value = 0
      if (isE2E) e2eGrid.city = null
    },
    [],
  )
  useDispose(material, geometry)

  useFrame(({ camera }) => {
    const t = levelTime()
    // A restart: the boss hasn't fallen in this run
    if (fell.current && t < fell.current.at) fell.current = null
    if (LIVE_GRID.relit > 0 && t < LIVE_GRID.firstAt) clearDistricts(LIVE_GRID)
    const f = fell.current
    stepGrid(LIVE_GRID, t, f ? f.at : null, f?.x, f?.z)
    writeGridUniforms()
    LOCKDOWN_AGE.value = t - LOCKDOWN_AT
    DUSK.value = duskAt(LIVE_GRID, camera.position.x, camera.position.z)

    const flash = arcFlash(t)
    const { surge, surgeLevel } = LIVE_GRID
    const { x, z, color } = SURGES[surge]
    material.uniforms.uFlash.value = flash + SURGE_FLASH * surgeLevel
    material.uniforms.uTint.value.fromArray(flash ? ARC_TINT : color)
    if (arc.current) {
      arc.current.visible = flash + surgeLevel > 0
      if (flash) arc.current.position.copy(GRID_DOWN.substation)
      else arc.current.position.set(x, SURGE_Y, z)
      arc.current.quaternion.copy(camera.quaternion)
    }
    // The showman calls it as the arc strikes (not on a Boss Rush stage that starts past it)
    if (lastT.current !== null && lastT.current < GRID_DOWN.at && t >= GRID_DOWN.at) eventBus.emit('wave:announce', GRID_DOWN.label)
    lastT.current = t
    if (isE2E) {
      e2eGrid.dusk = DUSK.value
      e2eGrid.flash = flash
      e2eGrid.relit = f !== null
      e2eGrid.districts = LIVE_GRID.relit
    }
  })

  return <mesh ref={arc} geometry={geometry} material={material} visible={false} frustumCulled={false} renderOrder={12} />
}
