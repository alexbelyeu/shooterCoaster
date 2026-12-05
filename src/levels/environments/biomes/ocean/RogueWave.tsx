import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { sfx } from '@/audio/sfx'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { layer, type DeathStyle } from '@/effects/deathStyles'
import type { ArcTable } from '@/track/arcLength'
import { distanceAtT } from '@/track/arcLength.hot'
import type { RideSpeeds } from '@/track/ridePhysics'
import { rideProgress } from '@/track/rideProgress.hot'
import type { RogueWaveSpec } from '@/types/level'
import type { Vec3 } from '@/utils/vec3'
import { WATER_COLOURS } from '../../shared/waterSurface'
import { rogueWaveSite } from './rogueWave'
import {
  ROGUE_WAVE, SECTION_SAMPLES, crestTaper, rogueWaveNow, shapeWave, waveSeconds, waveVisible, wavePoint,
} from './rogueWave.hot'

/**
 * The Rogue Wave's spray as the car clears its lip (#1375), either side of the car: many fine drops held close to where
 * they burst (high drag, a low throw), so none flies into the camera as a big flat quad.
 */
const ROGUE_SPRAY_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'drop', count: 44, colors: ['#ffffff', '#c8f8ff', '#5fe8f8'], glow: 1.9, speed: [6, 22], up: 40, drag: 1.6, gravity: 60, size: 0.7, hold: 0.6 }),
    layer({ shape: 'mote', count: 4, colors: ['#eafcff', '#9ff4ff'], glow: 1.4, speed: [8, 20], drag: 2.5, size: 1.6, hold: 0.3 }),
  ],
  lifetime: 1.6, scale: 4, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'splash',
}

/** Rows along the crest. */
const ROWS = 72
/** A step of the wave's clock this big is a jump (the smoke's `rideTo`), not the ride: no roar, no spray. */
const MAX_TAU_STEP = 1.5
const SPRAY_TRAUMA = 0.25
const SPRAY_TRAUMA_MS = 500
/** The spray's bursts either side of the car, along the lip. */
const SPRAY_SIDES = [-80, 80] as const

/** Lit through under the lip, the sea's own shades down the face and the back, foam along the crest. */
const LIT = new THREE.Color(0x5ff0d8)
const FACE = new THREE.Color(WATER_COLOURS.shallow)
const BACK = new THREE.Color(WATER_COLOURS.mid)
const FOAM = new THREE.Color(WATER_COLOURS.foam)

/** Colour and alpha down the section (0 the back's foot, 1 the face's), lighter toward the lip and fading into the sea at both feet. */
function sectionColour(p: number, out: THREE.Color): number {
  const crest = 3 / 7
  const lip = 3.7 / 7
  if (p < crest) {
    out.copy(BACK).lerp(FOAM, THREE.MathUtils.smoothstep(p, crest - 0.08, crest) * 0.7)
    return 0.15 + 0.7 * THREE.MathUtils.smoothstep(p, 0, 0.25)
  }
  if (p < lip) {
    out.copy(FOAM)
    return 0.92
  }
  // Down the face: glassy and lit through near the lip (a shark shows through it), the sea's colour at its foot.
  const k = THREE.MathUtils.smoothstep(p, lip, 1)
  out.copy(LIT).lerp(FACE, k)
  return 0.5 - 0.35 * k
}

function createWaveGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  const count = ROWS * SECTION_SAMPLES
  const colours = new Float32Array(count * 4)
  const c = new THREE.Color()
  for (let r = 0; r < ROWS; r++) {
    const fade = crestTaper(rowV(r))
    // Streaks down the face, so the glass reads as water moving and not a sheet.
    const streak = 0.92 + 0.08 * Math.sin(r * 2.3) * Math.sin(r * 0.71)
    for (let i = 0; i < SECTION_SAMPLES; i++) {
      const alpha = sectionColour(i / (SECTION_SAMPLES - 1), c)
      const o = (r * SECTION_SAMPLES + i) * 4
      colours[o] = c.r * streak
      colours[o + 1] = c.g * streak
      colours[o + 2] = c.b * streak
      colours[o + 3] = alpha * Math.min(1, fade * 3)
    }
  }
  const index: number[] = []
  for (let r = 0; r < ROWS - 1; r++) {
    for (let i = 0; i < SECTION_SAMPLES - 1; i++) {
      const a = r * SECTION_SAMPLES + i
      const b = a + SECTION_SAMPLES
      index.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage))
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 4))
  geometry.setIndex(index)
  return geometry
}

function rowV(r: number): number {
  return ((r / (ROWS - 1)) * 2 - 1) * ROGUE_WAVE.halfSpan
}

/**
 * Scenery, not a target: one translucent mesh, hidden but for its few seconds. It shares its shape with the sharks riding
 * its face (`rogueWaveNow`), drawn after the sea so they show through its glass.
 */
export default function RogueWave({ track, speeds, spec }: { track: ArcTable; speeds: RideSpeeds; spec: RogueWaveSpec }) {
  const site = useMemo(() => rogueWaveSite(track, speeds, spec), [track, speeds, spec])
  const geometry = useMemo(createWaveGeometry, [])
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    [],
  )
  const meshRef = useRef<THREE.Mesh>(null)
  const state = useMemo(() => ({ tau: -Infinity, p: { x: 0, y: 0, z: 0 } as Vec3, at: new THREE.Vector3() }), [])

  useEffect(() => {
    rogueWaveNow.site = site
    return () => {
      if (rogueWaveNow.site === site) rogueWaveNow.site = null
      rogueWaveNow.shape.tau = -Infinity
    }
  }, [site])

  useEffect(() => {
    return () => {
      geometry.dispose()
      material.dispose()
    }
  }, [geometry, material])

  useFrame(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const tau = waveSeconds(site, distanceAtT(track, rideProgress()))
    const last = state.tau
    state.tau = tau
    const shape = shapeWave(site, tau, rogueWaveNow.shape)
    mesh.visible = waveVisible(tau)
    if (!mesh.visible) return

    const position = geometry.attributes.position as THREE.BufferAttribute
    const arr = position.array as Float32Array
    const { p } = state
    for (let r = 0; r < ROWS; r++) {
      const v = rowV(r)
      for (let i = 0; i < SECTION_SAMPLES; i++) {
        wavePoint(site, shape, i, v, p)
        const o = (r * SECTION_SAMPLES + i) * 3
        arr[o] = p.x
        arr[o + 1] = p.y
        arr[o + 2] = p.z
      }
    }
    position.needsUpdate = true

    if (tau - last > MAX_TAU_STEP) return
    if (last <= -ROGUE_WAVE.riseSeconds && tau > -ROGUE_WAVE.riseSeconds) sfx().rogueWave()
    if (last < 0 && tau >= 0) {
      const pool = getExplosionPool()
      for (const side of SPRAY_SIDES) {
        state.at.set(shape.x - site.dirZ * side, shape.height * 0.9, shape.z + site.dirX * side)
        pool?.explode(state.at, ROGUE_SPRAY_DEATH_STYLE)
      }
      eventBus.emit(CAMERA_TRAUMA_EVENT, SPRAY_TRAUMA, SPRAY_TRAUMA_MS)
    }
  })

  return <mesh ref={meshRef} geometry={geometry} material={material} visible={false} frustumCulled={false} renderOrder={1} />
}
