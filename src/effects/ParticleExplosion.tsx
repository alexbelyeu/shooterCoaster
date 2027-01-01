import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useGameStore } from '@/store/useGameStore'
import { isFeedbackHeld } from '@/combat/hitFeedback'
import { e2eDeaths, e2eMisses, feedbackSeconds, isE2E } from '@/testing/e2eState'
import { buildDotTexture } from '@/levels/environments/shared/lampGlow'
import { patchShader } from '@/levels/environments/shared/patchShader'
import { createRng } from '@/utils/rng'
import { useWorld } from '@/levels/environments/worlds'
import { setExplosionPool } from './explosionPoolHandle'
import {
  CHUNKS_PER_SLOT,
  DEATH_SLOTS,
  DUST_PER_SLOT,
  drawnSlots,
  MISS_SERIAL,
  flashIntensity,
  BOSS_PART_DEATH_STYLE,
  GLOW_PER_SLOT,
  SHAPE_STRETCH,
  dustSize,
  nearSizeCap,
  nextAge,
  particleOffset,
  pickDeathSlot,
  pickMissSlot,
  placeInFigure,
  particleSet,
  sizeAt,
  type ParticleSetName,
  type SlotState,
  type DeathStyle,
  SHAPE_BODY,
} from './deathStyles'


/** One side of a box halved each way (`BoxGeometry`'s nine points, row by row) as four triangles round its middle: the fewest that round off or cut to a crystal. */
const FAN = [0, 6, 4, 6, 8, 4, 8, 2, 4, 2, 0, 4]

/**
 * Makes a glow piece as solid as its `body` (`SHAPE_BODY`): the box's corners pulled in to a ball or an octahedron, lighter to
 * its top and darker to its foot. One big on the screen (`big`, by its side's share of the frame) also lifts a near-black colour
 * off black, and a flat one rounds off (#3269). Capping a white one too read as flicker in the pacing probe.
 */
const SOLID = {
  common: /* glsl */ `attribute float body;`,
  begin_vertex: /* glsl */ `
    if (body > 0.0) {
      float side = max(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
      float away = max(0.1, -(modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0)).z);
      float big = smoothstep(0.01, 0.018, 0.5 * side * min(projectionMatrix[0][0], projectionMatrix[1][1]) / away);
      float bright = max(max(vColor.r, vColor.g), max(vColor.b, 0.001));
      vColor *= mix(1.0, max(bright, 0.06) / bright, big);
      if (body > 1.5) transformed = 0.5 * (body > 2.5 ? position / dot(abs(position), vec3(1.0)) : normalize(position));
      else if (body < 1.0) transformed = mix(position, 0.5 * normalize(position), big);
      float lit = 0.8 + 0.4 * normalize(mat3(instanceMatrix) * transformed).y;
      vColor *= body < 1.0 ? mix(1.0, min(lit, 1.0), big) : lit;
    }`,
}

/** Holds a lit chunk's dark side to a share of its own colour, a near-black one's lifted, its facets still apart (#3269). */
const DARK_SIDE = {
  opaque_fragment: /* glsl */ `
    float bright = max(max(diffuseColor.r, diffuseColor.g), max(diffuseColor.b, 0.001));
    gl_FragColor.rgb = max(gl_FragColor.rgb, diffuseColor.rgb * max(0.3, 0.13 / bright) * (0.8 + 0.4 * normal.y));`,
}

/** Slot s owns instances [s * perSlot, s * perSlot + count). */
interface ParticleSet {
  perSlot: number
  mesh: THREE.InstancedMesh
  vel: Float32Array
  axis: Float32Array
  phase: Float32Array
  spin: Float32Array
  size: Float32Array
  layer: Uint8Array
  body: THREE.InstancedBufferAttribute
}

interface Slot extends SlotState {
  age: number
  style: DeathStyle
  /** The style's own scale, times a miss's for its distance. */
  scale: number
  origin: THREE.Vector3
  /** A Showstopper's figure rides along this far from the camera; the ride would pass it before it is read. */
  ahead?: THREE.Vector3
  counts: Record<ParticleSetName, number>
}

function createSet(name: string, perSlot: number, geometry: THREE.BufferGeometry, material: THREE.Material): ParticleSet {
  const cap = perSlot * DEATH_SLOTS
  const mesh = new THREE.InstancedMesh(geometry, material, cap)
  mesh.name = name
  mesh.count = 1 // `setDrawn` widens it as slots go live
  // Created up front: an instanceColor added later would compile a second program mid-run.
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
  mesh.frustumCulled = false
  // Debris hides nothing a player could shoot, and it ages on the frame's time: the smoke's line of sight skips it (#1107).
  mesh.userData.seeThrough = true
  const body = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1)
  geometry.setAttribute('body', body)
  const zero = new THREE.Matrix4().makeScale(0, 0, 0)
  for (let i = 0; i < cap; i++) mesh.setMatrixAt(i, zero)
  return {
    perSlot,
    mesh,
    vel: new Float32Array(cap * 3),
    axis: new Float32Array(cap * 3),
    phase: new Float32Array(cap),
    spin: new Float32Array(cap),
    size: new Float32Array(cap),
    layer: new Uint8Array(cap),
    body,
  }
}

const colorCache = new Map<string, THREE.Color>()
function colorOf(hex: string): THREE.Color {
  let c = colorCache.get(hex)
  if (!c) {
    c = new THREE.Color(hex)
    colorCache.set(hex, c)
  }
  return c
}

const _color = new THREE.Color()
const _pos = new THREE.Vector3()
/** The camera's turn and place, as of the last frame. */
const _face = new THREE.Quaternion()
const _eye = new THREE.Vector3()
/** The way it looks, and the smaller focal term of its projection (the frame's longer side). */
const _look = new THREE.Vector3()
let zoom = 1
/** Added to a figure's `serial`: ten kills in its 1.4 s would else take its slots, the oldest live (#2447). */
const FIGURE_SERIAL = 1e6

/**
 * The burst's cosmetic jitter (directions, spins, sizes, colours). Under the test hook each burst draws it from a seed of
 * where it went off, so a test run draws the same sparks every time: on `Math.random` a splash beside the camera filled a
 * different half of the frame each run, and level 8's flicker probe moved with it (#2211).
 */
let jitter: () => number = Math.random

function burstSeed(at: THREE.Vector3): number {
  return (Math.round(at.x * 8) * 73856093) ^ (Math.round(at.y * 8) * 19349663) ^ (Math.round(at.z * 8) * 83492791)
}

function launch(set: ParticleSet, s: number, { style, scale }: Slot, which: ParticleSetName): number {
  const base = s * set.perSlot
  let n = 0
  for (let li = 0; li < style.layers.length; li++) {
    const l = style.layers[li]
    if (particleSet(l) !== which) continue
    for (let p = 0; p < l.count && n < set.perSlot; p++, n++) {
      const i = base + n
      const z = jitter() * 2 - 1
      const a = jitter() * Math.PI * 2
      const r = Math.sqrt(1 - z * z)
      const speed = (l.speed[0] + jitter() * (l.speed[1] - l.speed[0])) * scale
      _pos.set(r * Math.cos(a), r * Math.sin(a), z)
      let roll: number | undefined
      if (l.form) {
        _pos.z = 0
        roll = placeInFigure(l, l.form, p, jitter, _pos, _face)
      }
      set.vel[i * 3] = _pos.x * speed
      set.vel[i * 3 + 1] = _pos.y * speed + l.up * scale
      set.vel[i * 3 + 2] = _pos.z * speed
      const az = jitter() * 2 - 1
      const aa = jitter() * Math.PI * 2
      const ar = Math.sqrt(1 - az * az)
      set.axis[i * 3] = ar * Math.cos(aa)
      set.axis[i * 3 + 1] = ar * Math.sin(aa)
      set.axis[i * 3 + 2] = az
      set.phase[i] = roll ?? jitter() * Math.PI * 2
      set.spin[i] = (jitter() * 2 - 1) * l.spin
      set.size[i] = l.size * scale * (0.7 + jitter() * 0.6)
      set.layer[i] = li
      _color.copy(colorOf(l.colors[Math.floor(jitter() * l.colors.length)]))
      if (which !== 'chunks') _color.multiplyScalar(l.glow)
      set.mesh.setColorAt(i, _color)
      // A figure's pieces all face the rider: shaded, they would only be darker.
      set.body.array[i] = l.form ? 0 : SHAPE_BODY[l.shape] ?? 0
    }
  }
  if (set.mesh.instanceColor) set.mesh.instanceColor.needsUpdate = true
  set.body.needsUpdate = true
  return n
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _axis = new THREE.Vector3()
const _scale = new THREE.Vector3()
const _off = { x: 0, y: 0, z: 0 }
const ZERO_MATRIX = new THREE.Matrix4().makeScale(0, 0, 0)
const VIEW_AXIS = new THREE.Vector3(0, 0, 1)
const UP = new THREE.Vector3(0, 1, 0)

/** Dust and a figure's particles face the camera (never seen edge-on), rolling about the view. */
function place(set: ParticleSet, s: number, count: number, slot: Slot, life: number): void {
  const base = s * set.perSlot
  const { style, scale, age, origin } = slot
  for (let n = 0; n < count; n++) {
    const i = base + n
    const l = style.layers[set.layer[i]]
    _axis.set(set.vel[i * 3], set.vel[i * 3 + 1], set.vel[i * 3 + 2])
    particleOffset(_off, _axis, l.drag, l.gravity * scale, age)
    _pos.set(_off.x, _off.y, _off.z)
    if (l.swirl) _pos.applyAxisAngle(UP, l.swirl * age)
    _pos.add(origin)
    const dust = l.shape === 'dust'
    const flat = dust || l.form
    if (flat) _axis.copy(VIEW_AXIS)
    else _axis.set(set.axis[i * 3], set.axis[i * 3 + 1], set.axis[i * 3 + 2])
    _q.setFromAxisAngle(_axis, set.phase[i] + set.spin[i] * age)
    if (flat) _q.premultiply(_face)
    let k = set.size[i] * (dust ? dustSize : sizeAt)(l.life ? Math.min(1, age / l.life) : life, l.hold)
    // A figure is meant to fill the view.
    if (!l.form) {
      const depth = (_pos.x - _eye.x) * _look.x + (_pos.y - _eye.y) * _look.y + (_pos.z - _eye.z) * _look.z
      k = Math.min(k, nearSizeCap(depth, zoom, particleSet(l)))
    }
    const st = SHAPE_STRETCH[l.shape]
    _scale.set(st[0] * k, st[1] * k, st[2] * k)
    _m.compose(_pos, _q, _scale)
    set.mesh.setMatrixAt(i, _m)
  }
}

/** Draws only the slots up to the highest live one (`drawnSlots`); the dust only while a live slot has some. */
function setDrawn(sets: Record<ParticleSetName, ParticleSet>, slots: readonly Slot[]): void {
  const n = drawnSlots(slots)
  // The last slot only as far as it is filled, and one piece of an idle pool: a glow piece is 24 triangles, a chunk 36.
  const last = slots[n - 1]
  sets.glow.mesh.count = (n - 1) * GLOW_PER_SLOT + (last.active ? last.counts.glow : 1)
  sets.chunks.mesh.count = (n - 1) * CHUNKS_PER_SLOT + (last.active ? last.counts.chunks : 1)
  let dust = 0
  for (let s = 0; s < slots.length; s++) if (slots[s].active && slots[s].counts.dust > 0) dust = s + 1
  sets.dust.mesh.count = dust * sets.dust.perSlot
  sets.dust.mesh.visible = dust > 0
}

function zero(set: ParticleSet, s: number): void {
  const base = s * set.perSlot
  for (let n = 0; n < set.perSlot; n++) set.mesh.setMatrixAt(base + n, ZERO_MATRIX)
}

function zeroSlot(sets: Record<ParticleSetName, ParticleSet>, s: number): void {
  zero(sets.glow, s)
  zero(sets.chunks, s)
  zero(sets.dust, s)
}

/** Every death effect: three InstancedMeshes shared by all slots (unlit glow shapes, lit chunks, soft dust puffs), ageing on the frame's time scaled by the slow-mo, so they play out on the results screen too. */
export default function ParticleExplosionPool() {
  const { showstopper } = useWorld()
  const pool = useMemo(() => {
    const glowMat = patchShader(new THREE.MeshBasicMaterial({ toneMapped: false }), 'death-glow', {}, SOLID)
    const glowGeo = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2)
    glowGeo.setIndex([0, 9, 18, 27, 36, 45].flatMap((side) => FAN.map((i) => side + i)))
    const chunkGeo = new THREE.DodecahedronGeometry(0.6, 0)
    const chunkMat = patchShader(new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, flatShading: true }), 'death-chunks', {}, {}, DARK_SIDE)
    const dustMap = buildDotTexture()
    const dustMat = new THREE.MeshBasicMaterial({ map: dustMap, transparent: true, opacity: 0.6, depthWrite: false })
    const dustGeo = new THREE.PlaneGeometry(1, 1)
    const slots: Slot[] = Array.from({ length: DEATH_SLOTS }, () => ({
      active: false, needsZero: false, age: 0, serial: 0,
      style: BOSS_PART_DEATH_STYLE, scale: 1, origin: new THREE.Vector3(), counts: { glow: 0, chunks: 0, dust: 0 },
    }))
    const dust = createSet('death-dust', DUST_PER_SLOT, dustGeo, dustMat)
    dust.mesh.count = 0
    dust.mesh.visible = false
    return {
      materials: [glowMat, chunkMat, dustMat],
      geometries: [glowGeo, chunkGeo, dustGeo],
      dustMap,
      sets: {
        glow: createSet('death-glow', GLOW_PER_SLOT, glowGeo, glowMat),
        chunks: createSet('death-chunks', CHUNKS_PER_SLOT, chunkGeo, chunkMat),
        dust,
      } satisfies Record<ParticleSetName, ParticleSet>,
      slots,
      serial: 0,
    }
  }, [])
  const lightRef = useRef<THREE.PointLight>(null)

  // Apart from the handle's effect, which re-runs on a world change: the pool stays mounted through one.
  useEffect(() => {
    const { sets, materials, geometries, dustMap } = pool
    const countDispose = () => {
      e2eDeaths.disposed += 1
    }
    if (isE2E) for (const set of Object.values(sets)) set.mesh.addEventListener('dispose', countDispose)
    return () => {
      for (const set of Object.values(sets)) set.mesh.dispose()
      for (const material of materials) material.dispose()
      for (const geometry of geometries) geometry.dispose()
      dustMap.dispose()
    }
  }, [pool])

  useEffect(() => {
    const { slots, sets } = pool
    const burst = ({ index: s, clear }: { index: number; clear: boolean }, position: THREE.Vector3, style: DeathStyle, scale: number, serial: number, ahead?: THREE.Vector3) => {
      if (clear) zeroSlot(sets, s)
      const slot = slots[s]
      slot.active = true
      slot.needsZero = false
      slot.age = 0
      slot.serial = ++pool.serial + serial
      slot.ahead = ahead
      slot.style = style
      slot.scale = style.scale * scale
      slot.origin.set(position.x, position.y + (style.lift ?? 0), position.z)
      if (isE2E) jitter = createRng(burstSeed(position))
      slot.counts.glow = launch(sets.glow, s, slot, 'glow')
      slot.counts.chunks = launch(sets.chunks, s, slot, 'chunks')
      slot.counts.dust = launch(sets.dust, s, slot, 'dust')
      setDrawn(sets, slots)
    }
    const explode = (position: THREE.Vector3, style: DeathStyle, kill = false, ahead?: THREE.Vector3) => {
      const picked = pickDeathSlot(slots)
      burst(picked, position, style, 1, ahead ? FIGURE_SERIAL : 0, ahead)
      if (isE2E) {
        e2eDeaths.spawned += 1
        e2eDeaths.lastStyle = style
        if (kill) e2eDeaths.killStyle = e2eDeaths.lastStyle
        e2eDeaths.hasLast = true
        e2eDeaths.last.copy(slots[picked.index].origin)
      }
    }
    setExplosionPool({
      explode,
      puff: (position, style, scale) => {
        const picked = pickMissSlot(slots)
        if (!picked) return
        burst(picked, position, style, scale, -MISS_SERIAL)
        if (isE2E) {
          e2eMisses.puffs += 1
          e2eMisses.last.copy(position)
        }
      },
      showstopper: (ahead, scale) => {
        const at = ahead.clone().add(_eye)
        for (const l of showstopper) explode(at, { layers: [l], lifetime: 1.4, scale, sound: 'pop', name: 'showstopper' }, false, ahead)
      },
    })
    if (isE2E) Object.assign(e2eDeaths, { mounted: true, spawned: 0, live: 0, lastStyle: null, killStyle: null, hasLast: false })
    return () => {
      setExplosionPool(null)
      if (isE2E) e2eDeaths.mounted = false
    }
  }, [pool, showstopper])

  useFrame(({ camera }, delta) => {
    _face.copy(camera.quaternion)
    _eye.copy(camera.position)
    _look.copy(VIEW_AXIS).negate().applyQuaternion(_face)
    zoom = Math.min(camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5])
    const { phase, timeScale } = useGameStore.getState()
    const dt = phase === 'paused' ? 0 : feedbackSeconds(delta) * timeScale
    const held = isFeedbackHeld()
    const { slots, sets } = pool
    let dirty = false
    let live = 0
    let flash: Slot | null = null

    for (let s = 0; s < DEATH_SLOTS; s++) {
      const slot = slots[s]
      if (!slot.active) {
        if (slot.needsZero) {
          zeroSlot(sets, s)
          slot.needsZero = false
          dirty = true
        }
        continue
      }
      slot.age = nextAge(slot.age, dt, slot.style.lifetime, held)
      if (slot.age >= slot.style.lifetime) {
        slot.active = false
        slot.needsZero = true
        continue
      }
      if (slot.serial > 0) live++
      // Not while paused, when photo mode flies the camera.
      if (slot.ahead && phase !== 'paused') slot.origin.addVectors(_eye, slot.ahead)
      const life = slot.age / slot.style.lifetime
      place(sets.glow, s, slot.counts.glow, slot, life)
      place(sets.chunks, s, slot.counts.chunks, slot, life)
      place(sets.dust, s, slot.counts.dust, slot, life)
      dirty = true
      if (slot.style.flash && (!flash || slot.serial > flash.serial)) flash = slot
    }

    if (dirty) {
      sets.glow.mesh.instanceMatrix.needsUpdate = true
      sets.chunks.mesh.instanceMatrix.needsUpdate = true
      sets.dust.mesh.instanceMatrix.needsUpdate = true
      setDrawn(sets, slots)
    }
    if (isE2E) e2eDeaths.live = live

    const light = lightRef.current
    if (light) {
      if (flash) {
        light.position.copy(flash.origin)
        light.color.copy(colorOf(flash.style.flashColor ?? '#fff'))
        light.intensity = flashIntensity(flash.age, flash.style.flash ?? 0)
      } else {
        light.intensity = 0
      }
    }
  })

  return (
    <group>
      <pointLight ref={lightRef} intensity={0} distance={200} decay={2} />
      <primitive object={pool.sets.glow.mesh} />
      <primitive object={pool.sets.chunks.mesh} />
      <primitive object={pool.sets.dust.mesh} />
    </group>
  )
}
