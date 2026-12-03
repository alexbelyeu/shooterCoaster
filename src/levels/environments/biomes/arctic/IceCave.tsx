import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { ArcTable } from '@/track/arcLength'
import { distanceAtT } from '@/track/arcLength.hot'
import { DARKNESS } from '@/track/darkSection.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import { gameTime } from '@/core/gameClock'
import { SNOWMAN_BODY_GEO } from '@/entities/enemies/arcticEnemyAssets'
import type { DarkSectionSpec } from '@/types/level'
import type { HeightFunction } from '@/utils/terrainNoise'
import { buildIceCaveGeometry, iceCaveSpan } from './iceCaveGeometry'
import { THAW, THAW_BURST, thawShards, thawSlots, type ThawShard, type ThawSlot } from './iceCaveThaw'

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

/** The frozen snowmen: dark ice, their edges catching a cold light as the car comes near. Caller disposes. */
function createFrozenMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color: '#0c2442', roughness: 0.5, metalness: 0 })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vThawWorld;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vec4 thawWorld = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
thawWorld = instanceMatrix * thawWorld;
#endif
vThawWorld = (modelMatrix * thawWorld).xyz;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vThawWorld;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float thawNear = 1.0 - smoothstep(${THAW_LIGHT.near.toFixed(1)}, ${THAW_LIGHT.far.toFixed(1)}, distance(vThawWorld, cameraPosition));
float thawEdge = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.0);
totalEmissiveRadiance += vec3(0.3, 0.68, 1.0) * thawNear * thawEdge * 0.6;`)
  }
  material.customProgramCacheKey = () => 'ice-cave-frozen'
  return material
}

/** How near the car's light reaches the frozen snowmen: full within `near`, none past `far`. */
const THAW_LIGHT = { near: 150, far: 700 }

/** A jagged star of light, unit radius, facing +z: the crack the ice gives as a snowman breaks out. Caller disposes. */
function buildCrackGeometry(): THREE.BufferGeometry {
  const rays = 9
  const positions: number[] = []
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + 0.4 * Math.sin(i * 7.3)
    const reach = 0.55 + 0.45 * Math.abs(Math.sin(i * 2.9 + 1))
    const width = 0.09
    const knee = 0.5 * reach
    const kneeA = a + 0.25 * Math.sin(i * 4.1)
    const [cx, cy] = [Math.cos(kneeA) * knee, Math.sin(kneeA) * knee]
    const [nx, ny] = [-Math.sin(a) * width, Math.cos(a) * width]
    // Root to knee, knee to tip: a ray that bends once, as a crack does.
    positions.push(nx, ny, 0, cx, cy, 0, -nx, -ny, 0)
    positions.push(cx + nx * 0.6, cy + ny * 0.6, 0, Math.cos(a) * reach, Math.sin(a) * reach, 0, cx - nx * 0.6, cy - ny * 0.6, 0)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  return geometry
}

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0)
const CRACK_LIGHT = new THREE.Color('#bfe6ff')
const _m = new THREE.Matrix4()
const _basis = new THREE.Matrix4()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _c = new THREE.Color()

/** Slot `slot`'s frame in the ice: along the track, up the arch, out toward the middle. */
function slotBasis(out: THREE.Matrix4, slot: ThawSlot): THREE.Matrix4 {
  const { side, up, facing } = slot
  return out.set(side.x, up.x, facing.x, 0, side.y, up.y, facing.y, 0, side.z, up.z, facing.z, 0, 0, 0, 0, 1)
}

/**
 * The Thaw (#1382): snowmen frozen in the cave's walls, dark shapes behind the clear ice. As the rider comes to each one's
 * `breakS` the ice cracks with light and sheds its shards, and the shape is gone: the cave's `breakOut` wave leaps out of
 * the same slot (`spawning/breakOut.ts`).
 */
function Thaw({ table, slots, shards }: { table: ArcTable; slots: readonly ThawSlot[]; shards: readonly ThawShard[] }) {
  const frozenRef = useRef<THREE.InstancedMesh>(null)
  const crackRef = useRef<THREE.InstancedMesh>(null)
  const shardRef = useRef<THREE.InstancedMesh>(null)
  const frozenMat = useMemo(createFrozenMaterial, [])
  const crackGeo = useMemo(buildCrackGeometry, [])
  const crackMat = useMemo(
    () => new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }),
    [],
  )
  const shardGeo = useMemo(() => new THREE.OctahedronGeometry(1, 0).scale(0.6, 1.6, 0.6), [])
  const shardMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#cfeaff', emissive: '#5fb4ff', emissiveIntensity: 0.9, roughness: 0.2, flatShading: true }),
    [],
  )
  useEffect(() => () => { frozenMat.dispose(); crackGeo.dispose(); crackMat.dispose(); shardGeo.dispose(); shardMat.dispose() }, [frozenMat, crackGeo, crackMat, shardGeo, shardMat])
  // Game seconds each slot broke out at, -1 while it is frozen; and whether the meshes need writing.
  const brokeAt = useMemo(() => new Float64Array(slots.length).fill(-1), [slots])
  const dirty = useRef(true)
  // The cracks' colours from the start, so their program is the one the warm-up compiles.
  useEffect(() => {
    const crack = crackRef.current
    if (!crack) return
    for (let i = 0; i < slots.length; i++) crack.setColorAt(i, _c.setRGB(0, 0, 0))
  }, [slots])

  useFrame(() => {
    const frozen = frozenRef.current
    const crack = crackRef.current
    const shard = shardRef.current
    if (!frozen || !crack || !shard) return
    const riderS = distanceAtT(table, rideProgress())
    const now = gameTime()
    let animating = false
    for (let i = 0; i < slots.length; i++) {
      // Frozen again before its break-out (a replay starts the ride over).
      const broken = riderS >= slots[i].breakS
      if (broken !== brokeAt[i] >= 0) {
        brokeAt[i] = broken ? now : -1
        dirty.current = true
      }
      if (broken && now - brokeAt[i] < THAW_BURST.shardSeconds) animating = true
    }
    if (!dirty.current && !animating) return
    dirty.current = animating

    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i]
      const age = brokeAt[i] < 0 ? -1 : now - brokeAt[i]
      slotBasis(_basis, slot)
      if (age < 0) {
        // The snowman's model centred on its slot, flattened into the ice.
        _p.set(slot.from.x - slot.up.x * THAW.centre, slot.from.y - slot.up.y * THAW.centre, slot.from.z - slot.up.z * THAW.centre)
        _m.copy(_basis).scale(_s.set(1.3, 1.3, 1.3 * THAW.flatten)).setPosition(_p)
        frozen.setMatrixAt(i, _m)
      } else frozen.setMatrixAt(i, HIDDEN)

      const glow = age < 0 ? 0 : Math.max(0, 1 - age / THAW_BURST.crackSeconds)
      if (glow > 0) {
        const r = THAW_BURST.crackRadius * Math.min(1, 0.35 + age / THAW_BURST.crackSpread)
        const lift = slot.thickness / 2 + 6
        _p.set(slot.from.x + slot.facing.x * lift, slot.from.y + slot.facing.y * lift, slot.from.z + slot.facing.z * lift)
        _m.copy(_basis).scale(_s.set(r, r, 1)).setPosition(_p)
        crack.setMatrixAt(i, _m)
        crack.setColorAt(i, _c.copy(CRACK_LIGHT).multiplyScalar(glow * glow * 2))
      } else crack.setMatrixAt(i, HIDDEN)
    }
    for (let k = 0; k < shards.length; k++) {
      const { slot: i, velocity: v, spin, size } = shards[k]
      const age = brokeAt[i] < 0 ? -1 : now - brokeAt[i]
      if (age < 0 || age >= THAW_BURST.shardSeconds) {
        shard.setMatrixAt(k, HIDDEN)
        continue
      }
      const { from, to } = slots[i]
      // Thrown out of the wall, falling to the floor it lands on (`to`, a snowman's height over it) and lying there.
      const floor = to.y - THAW.stand + size * 0.5
      _p.set(from.x + v.x * age, Math.max(floor, from.y + v.y * age - 0.5 * THAW_BURST.gravity * age * age), from.z + v.z * age)
      const shrink = Math.min(1, 4 * (1 - age / THAW_BURST.shardSeconds))
      _q.setFromEuler(_e.set(spin * age, spin * 0.7 * age + k, spin * 0.4 * age))
      _m.compose(_p, _q, _s.setScalar(size * shrink))
      shard.setMatrixAt(k, _m)
    }
    frozen.instanceMatrix.needsUpdate = true
    crack.instanceMatrix.needsUpdate = true
    if (crack.instanceColor) crack.instanceColor.needsUpdate = true
    shard.instanceMatrix.needsUpdate = true
  })

  return (
    <>
      <instancedMesh ref={frozenRef} name="ice-cave-frozen" args={[SNOWMAN_BODY_GEO, frozenMat, slots.length]} frustumCulled={false} />
      <instancedMesh ref={crackRef} name="ice-cave-crack" args={[crackGeo, crackMat, slots.length]} frustumCulled={false} renderOrder={1} />
      <instancedMesh ref={shardRef} name="ice-cave-shards" args={[shardGeo, shardMat, shards.length]} frustumCulled={false} />
    </>
  )
}

/** Level 4's ice cave (#866): its vault over the track's ice dark section, two draws, and the Thaw's snowmen frozen in its walls. */
export default function IceCave({ table, section, groundFn }: { table: ArcTable; section: DarkSectionSpec; groundFn: HeightFunction }) {
  const { shell, ice } = useMemo(() => buildIceCaveGeometry(table, iceCaveSpan(table, section), groundFn), [table, section, groundFn])
  const shellMat = useMemo(() => createIceCaveMaterial(false), [])
  const iceMat = useMemo(() => createIceCaveMaterial(true), [])
  const slots = useMemo(() => thawSlots(table, section, groundFn), [table, section, groundFn])
  const shards = useMemo(() => thawShards(slots), [slots])
  useEffect(() => () => { shell.dispose(); ice.dispose() }, [shell, ice])
  useEffect(() => () => { shellMat.dispose(); iceMat.dispose() }, [shellMat, iceMat])
  return (
    <>
      <mesh name="ice-cave" geometry={shell} material={shellMat} />
      <mesh name="ice-cave-ice" geometry={ice} material={iceMat} renderOrder={-1} />
      <Thaw table={table} slots={slots} shards={shards} />
    </>
  )
}
