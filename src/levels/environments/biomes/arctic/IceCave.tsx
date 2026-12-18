import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { ArcTable } from '@/track/arcLength'
import { distanceAtT } from '@/track/arcLength.hot'
import { DARKNESS } from '@/track/darkSection.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import { placeSound, sfx } from '@/audio/sfx'
import { ICE_BREAK_OUT_DEATH_STYLE } from '@/effects/deathStyles'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { SNOWMAN_BODY_GEO } from '@/entities/enemies/arcticEnemyAssets'
import { withRim } from '@/entities/enemies/enemyRim'
import type { DarkSectionSpec } from '@/types/level'
import type { HeightFunction } from '@/utils/terrainNoise'
import { buildIceCaveGeometry, iceCaveSpan } from './iceCaveGeometry'
import { THAW, thawSlots, type ThawSlot } from './iceCaveThaw'

/** Faceted, vertex-coloured ice whose veins (`aEmissive`) glow as the ride goes dark (`DARKNESS`). Caller disposes. */
function createIceCaveMaterial(clear: boolean): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.05, side: THREE.DoubleSide })
  // The inner shell is see-through (#1382): the frozen snowmen show behind it, against the outer shell's backlit inside.
  // Drawn first of the see-through things (`renderOrder`), writing no depth, so nothing inside the cave sorts behind it.
  if (clear) Object.assign(material, { transparent: true, opacity: 0.6, depthWrite: false })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDarkness = DARKNESS
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aEmissive;\nvarying vec3 vVein;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvVein = aEmissive;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uDarkness;\nvarying vec3 vVein;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vVein * (0.15 + 1.6 * uDarkness);')
  }
  material.customProgramCacheKey = () => 'ice-cave'
  return material
}

/** The frozen snowmen: dark ice, their edges catching a cold light (the enemies' rim). Caller disposes. */
const createFrozenMaterial = () =>
  withRim(new THREE.MeshStandardMaterial({ color: '#0c2442', roughness: 0.5 }), { color: '#4dadff', intensity: 0.6, power: 2 })

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0)
const _m = new THREE.Matrix4()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()

/** Slot `slot`'s frame in the ice: along the track, up the arch, out toward the middle. */
function slotBasis(out: THREE.Matrix4, slot: ThawSlot): THREE.Matrix4 {
  const { side, up, facing } = slot
  return out.set(side.x, up.x, facing.x, 0, side.y, up.y, facing.y, 0, side.z, up.z, facing.z, 0, 0, 0, 0, 1)
}

/** A rider this far past a slot's `breakS` in one frame jumped there (a seek or a replay): its snowman breaks quietly. */
const MAX_BREAK_STEP = 60
const _burst = new THREE.Vector3()

/** The ice bursting off the wall's inner face where a snowman breaks out: the explosion pool's shards, snow and flash, and its crunch. */
function burst(slot: ThawSlot) {
  const { from, facing, thickness } = slot
  _burst.set(from.x + facing.x * thickness / 2, from.y + facing.y * thickness / 2, from.z + facing.z * thickness / 2)
  getExplosionPool()?.explode(_burst, ICE_BREAK_OUT_DEATH_STYLE)
  sfx().kill(1, ICE_BREAK_OUT_DEATH_STYLE.sound, placeSound(_burst))
}

/**
 * The Thaw (#1382): snowmen frozen in the cave's walls, dark shapes behind the clear ice. As the rider comes to each one's
 * `breakS` the ice bursts in shards, snow and a cold flash (the explosion pool), and the shape is gone: the cave's `breakOut` wave leaps out of
 * the same slot (`spawning/breakOut.ts`).
 */
function Thaw({ table, slots }: { table: ArcTable; slots: readonly ThawSlot[] }) {
  const frozenRef = useRef<THREE.InstancedMesh>(null)
  const frozenMat = useMemo(createFrozenMaterial, [])
  useEffect(() => () => frozenMat.dispose(), [frozenMat])
  // Whether each slot has broken out, and whether the frozen shapes need writing.
  const broke = useMemo(() => new Uint8Array(slots.length), [slots])
  const dirty = useRef(true)

  useFrame(() => {
    const frozen = frozenRef.current
    if (!frozen) return
    const riderS = distanceAtT(table, rideProgress())
    for (let i = 0; i < slots.length; i++) {
      // Frozen again before its break-out (a replay starts the ride over).
      const broken = riderS >= slots[i].breakS ? 1 : 0
      if (broken === broke[i]) continue
      broke[i] = broken
      dirty.current = true
      if (broken && riderS - slots[i].breakS < MAX_BREAK_STEP) burst(slots[i])
    }
    if (!dirty.current) return
    dirty.current = false
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i]
      if (broke[i]) {
        frozen.setMatrixAt(i, HIDDEN)
        continue
      }
      // The snowman's model centred on its slot, flattened into the ice.
      _p.set(slot.from.x - slot.up.x * THAW.centre, slot.from.y - slot.up.y * THAW.centre, slot.from.z - slot.up.z * THAW.centre)
      frozen.setMatrixAt(i, slotBasis(_m, slot).scale(_s.set(1.3, 1.3, 1.3 * THAW.flatten)).setPosition(_p))
    }
    frozen.instanceMatrix.needsUpdate = true
  })

  return <instancedMesh ref={frozenRef} name="ice-cave-frozen" args={[SNOWMAN_BODY_GEO, frozenMat, slots.length]} frustumCulled={false} />
}

/** Level 4's ice cave (#866): its vault over the track's ice dark section, two draws, and the Thaw's snowmen frozen in its walls. */
export default function IceCave({ table, section, groundFn }: { table: ArcTable; section: DarkSectionSpec; groundFn: HeightFunction }) {
  const { shell, ice } = useMemo(() => buildIceCaveGeometry(table, iceCaveSpan(table, section), groundFn), [table, section, groundFn])
  const shellMat = useMemo(() => createIceCaveMaterial(false), [])
  const iceMat = useMemo(() => createIceCaveMaterial(true), [])
  const slots = useMemo(() => thawSlots(table, section, groundFn), [table, section, groundFn])
  useEffect(() => () => { shell.dispose(); ice.dispose() }, [shell, ice])
  useEffect(() => () => { shellMat.dispose(); iceMat.dispose() }, [shellMat, iceMat])
  return (
    <>
      <mesh name="ice-cave" geometry={shell} material={shellMat} />
      <mesh name="ice-cave-ice" geometry={ice} material={iceMat} renderOrder={-1} />
      <Thaw table={table} slots={slots} />
    </>
  )
}
