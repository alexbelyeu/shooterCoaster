import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useGameStore } from '@/store/useGameStore'
import { isFeedbackHeld } from '@/combat/hitFeedback'
import { e2eDeaths, isE2E } from '@/testing/e2eState'
import { setExplosionPool } from './explosionPoolHandle'
import {
  CHUNKS_PER_SLOT,
  DEATH_SLOTS,
  DUST_PER_SLOT,
  drawnSlots,
  BOSS_DEFEAT_DEATH_STYLE,
  FREEZE_DEATH_LAYERS,
  ICE_SHATTER_DEATH_STYLE,
  BOSS_PART_DEATH_STYLE,
  DEATH_STYLES,
  GOLDEN_BALLOON_DEATH_STYLE,
  GOLDEN_TARGET_DEATH_STYLE,
  JELLY_CHARGED_DEATH_STYLE,
  KRAKEN_SPLASH_DEATH_STYLE,
  GLOW_PER_SLOT,
  SHAPE_STRETCH,
  dustAt,
  nextAge,
  particleOffset,
  pickDeathSlot,
  particleSet,
  sizeAt,
  type ParticleSetName,
  type SlotState,
  type DeathStyle,
  unscaledDeathStyle,
} from './deathStyles'

const GLOW_GEO = new THREE.BoxGeometry(1, 1, 1)
const CHUNK_GEO = new THREE.DodecahedronGeometry(0.6, 0)

/**
 * The dust puffs (#2006): one quad each, turned to face the camera in the vertex shader (never seen edge-on), a soft
 * lobed disc with no hard edge, lit from above, in the scene's fog. `aDust` is each puff's opacity and its turn.
 */
const dustVertex = /* glsl */ `
  attribute vec2 aDust;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vFade;
  varying float vLit;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv - 0.5;
    vColor = instanceColor;
    vFade = aDust.x;
    float c = cos(aDust.y);
    float s = sin(aDust.y);
    vec2 corner = mat2(c, s, -s, c) * position.xy;
    vLit = corner.y;
    vec4 mvPosition = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
    mvPosition.xy += corner * length(instanceMatrix[0].xyz);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`
const dustFragment = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vFade;
  varying float vLit;
  #include <fog_pars_fragment>
  void main() {
    // A gently lumpy edge, so overlapping puffs build a billow, not a stack of discs
    float angle = atan(vUv.y, vUv.x);
    float lobes = 0.88 + 0.07 * sin(angle * 3.0) + 0.05 * sin(angle * 5.0 + 1.3);
    float r = length(vUv) * 2.0 / lobes;
    float alpha = exp(-3.0 * r * r) * (1.0 - smoothstep(0.75, 1.0, r));
    gl_FragColor = vec4(vColor * (0.82 + 0.36 * vLit), alpha * vFade * 0.85);
    #include <fog_fragment>
    #include <colorspace_fragment>
  }
`

function createDustMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: dustVertex,
    fragmentShader: dustFragment,
    uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    transparent: true,
    depthWrite: false,
    fog: true,
  })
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
  /** The dust set's per-puff opacity and turn (`aDust`); null for the box and chunk sets. */
  dust: THREE.InstancedBufferAttribute | null
}

interface Slot extends SlotState {
  age: number
  style: DeathStyle
  origin: THREE.Vector3
  counts: Record<ParticleSetName, number>
}

function createSet(name: string, perSlot: number, geometry: THREE.BufferGeometry, material: THREE.Material): ParticleSet {
  const cap = perSlot * DEATH_SLOTS
  const mesh = new THREE.InstancedMesh(geometry, material, cap)
  mesh.name = name
  mesh.count = perSlot // `setDrawn` widens it as slots go live
  // Created up front: an instanceColor added later would compile a second program mid-run.
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
  mesh.frustumCulled = false
  // Debris hides nothing a player could shoot, and it ages on the frame's time: the smoke's line of sight skips it (#1107).
  mesh.userData.seeThrough = true
  const zero = new THREE.Matrix4().makeScale(0, 0, 0)
  for (let i = 0; i < cap; i++) mesh.setMatrixAt(i, zero)
  const dust = name === 'death-dust' ? new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2) : null
  if (dust) {
    dust.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('aDust', dust)
  }
  return {
    perSlot,
    mesh,
    vel: new Float32Array(cap * 3),
    axis: new Float32Array(cap * 3),
    phase: new Float32Array(cap),
    spin: new Float32Array(cap),
    size: new Float32Array(cap),
    layer: new Uint8Array(cap),
    dust,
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

function launch(set: ParticleSet, s: number, style: DeathStyle, which: ParticleSetName): number {
  const base = s * set.perSlot
  let n = 0
  for (let li = 0; li < style.layers.length; li++) {
    const l = style.layers[li]
    if (particleSet(l) !== which) continue
    for (let p = 0; p < l.count && n < set.perSlot; p++, n++) {
      const i = base + n
      const z = Math.random() * 2 - 1
      const a = Math.random() * Math.PI * 2
      const r = Math.sqrt(1 - z * z)
      const speed = (l.speed[0] + Math.random() * (l.speed[1] - l.speed[0])) * style.scale
      set.vel[i * 3] = r * Math.cos(a) * speed
      set.vel[i * 3 + 1] = r * Math.sin(a) * speed + l.up * style.scale
      set.vel[i * 3 + 2] = z * speed
      const az = Math.random() * 2 - 1
      const aa = Math.random() * Math.PI * 2
      const ar = Math.sqrt(1 - az * az)
      set.axis[i * 3] = ar * Math.cos(aa)
      set.axis[i * 3 + 1] = ar * Math.sin(aa)
      set.axis[i * 3 + 2] = az
      set.phase[i] = Math.random() * Math.PI * 2
      set.spin[i] = (Math.random() * 2 - 1) * l.spin
      set.size[i] = l.size * style.scale * (0.7 + Math.random() * 0.6)
      set.layer[i] = li
      _color.copy(colorOf(l.colors[Math.floor(Math.random() * l.colors.length)]))
      if (which !== 'chunks') _color.multiplyScalar(l.glow)
      set.mesh.setColorAt(i, _color)
    }
  }
  if (set.mesh.instanceColor) set.mesh.instanceColor.needsUpdate = true
  return n
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _axis = new THREE.Vector3()
const _pos = new THREE.Vector3()
const _scale = new THREE.Vector3()
const _off = { x: 0, y: 0, z: 0 }
const ZERO_MATRIX = new THREE.Matrix4().makeScale(0, 0, 0)
const IDENTITY = new THREE.Quaternion()

function place(set: ParticleSet, s: number, count: number, slot: Slot, life: number): void {
  const base = s * set.perSlot
  const { style, age, origin } = slot
  for (let n = 0; n < count; n++) {
    const i = base + n
    const l = style.layers[set.layer[i]]
    _axis.set(set.vel[i * 3], set.vel[i * 3 + 1], set.vel[i * 3 + 2])
    particleOffset(_off, _axis, l.drag, l.gravity * style.scale, age)
    _pos.set(origin.x + _off.x, origin.y + _off.y, origin.z + _off.z)
    if (set.dust) {
      const { grow, fade } = dustAt(life, l.hold)
      _scale.setScalar(set.size[i] * grow)
      set.mesh.setMatrixAt(i, _m.compose(_pos, IDENTITY, _scale))
      set.dust.setXY(i, fade, set.phase[i] + set.spin[i] * age)
      continue
    }
    _axis.set(set.axis[i * 3], set.axis[i * 3 + 1], set.axis[i * 3 + 2])
    _q.setFromAxisAngle(_axis, set.phase[i] + set.spin[i] * age)
    const k = set.size[i] * sizeAt(life, l.hold)
    const st = SHAPE_STRETCH[l.shape]
    _scale.set(st[0] * k, st[1] * k, st[2] * k)
    _m.compose(_pos, _q, _scale)
    set.mesh.setMatrixAt(i, _m)
  }
}

/** Draws only the slots up to the highest live one (`drawnSlots`); the dust only while a live slot has some. */
function setDrawn(sets: Record<ParticleSetName, ParticleSet>, slots: readonly Slot[]): void {
  const n = drawnSlots(slots)
  sets.glow.mesh.count = n * sets.glow.perSlot
  sets.chunks.mesh.count = n * sets.chunks.perSlot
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

function styleName(scaled: DeathStyle): string {
  const style = unscaledDeathStyle(scaled)
  for (const [type, s] of Object.entries(DEATH_STYLES)) if (s === style) return type
  if (style === GOLDEN_BALLOON_DEATH_STYLE) return 'goldenBalloon'
  if (style === GOLDEN_TARGET_DEATH_STYLE) return 'goldenTarget'
  if (style === JELLY_CHARGED_DEATH_STYLE) return 'jellyCharged'
  if (style.name) return style.name
  if (style === BOSS_DEFEAT_DEATH_STYLE) return 'bossDefeat'
  // Flash Freeze (#1381): a kill's frost puff (its type's style, frost layers) and a statue's shatter.
  if (style.layers === FREEZE_DEATH_LAYERS) return 'frost'
  if (style === ICE_SHATTER_DEATH_STYLE) return 'iceShatter'
  return style === BOSS_PART_DEATH_STYLE || style === KRAKEN_SPLASH_DEATH_STYLE ? 'bossPart' : 'custom'
}

/** Every death effect: three InstancedMeshes shared by all slots (unlit glow shapes, lit chunks, soft dust puffs), ageing on the frame's time scaled by the slow-mo, so they play out on the results screen too. */
export default function ParticleExplosionPool() {
  const pool = useMemo(() => {
    const glowMat = new THREE.MeshBasicMaterial({ toneMapped: false })
    const chunkMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, flatShading: true })
    const dustMat = createDustMaterial()
    const dustGeo = new THREE.PlaneGeometry(1, 1)
    const slots: Slot[] = Array.from({ length: DEATH_SLOTS }, () => ({
      active: false, needsZero: false, age: 0, serial: 0,
      style: BOSS_PART_DEATH_STYLE, origin: new THREE.Vector3(), counts: { glow: 0, chunks: 0, dust: 0 },
    }))
    const dust = createSet('death-dust', DUST_PER_SLOT, dustGeo, dustMat)
    dust.mesh.count = 0
    dust.mesh.visible = false
    return {
      materials: [glowMat, chunkMat, dustMat],
      dustGeo,
      sets: {
        glow: createSet('death-glow', GLOW_PER_SLOT, GLOW_GEO, glowMat),
        chunks: createSet('death-chunks', CHUNKS_PER_SLOT, CHUNK_GEO, chunkMat),
        dust,
      } satisfies Record<ParticleSetName, ParticleSet>,
      slots,
      serial: 0,
    }
  }, [])
  const lightRef = useRef<THREE.PointLight>(null)

  useEffect(() => {
    const { slots, sets } = pool
    const explode = (position: THREE.Vector3, style: DeathStyle, kill = false) => {
      const { index: s, clear } = pickDeathSlot(slots)
      if (clear) zeroSlot(sets, s)
      const slot = slots[s]
      slot.active = true
      slot.needsZero = false
      slot.age = 0
      slot.serial = ++pool.serial
      slot.style = style
      slot.origin.set(position.x, position.y + style.lift, position.z)
      slot.counts.glow = launch(sets.glow, s, style, 'glow')
      slot.counts.chunks = launch(sets.chunks, s, style, 'chunks')
      slot.counts.dust = launch(sets.dust, s, style, 'dust')
      setDrawn(sets, slots)
      if (isE2E) {
        e2eDeaths.spawned += 1
        e2eDeaths.lastStyle = styleName(style)
        if (kill) e2eDeaths.killStyle = e2eDeaths.lastStyle
        e2eDeaths.hasLast = true
        e2eDeaths.last.copy(slot.origin)
      }
    }
    setExplosionPool({ explode })
    if (isE2E) Object.assign(e2eDeaths, { mounted: true, spawned: 0, live: 0, lastStyle: '', killStyle: '', hasLast: false })
    return () => {
      setExplosionPool(null)
      if (isE2E) e2eDeaths.mounted = false
      for (const set of Object.values(sets)) set.mesh.dispose()
      for (const material of pool.materials) material.dispose()
      pool.dustGeo.dispose()
    }
  }, [pool])

  useFrame((_, delta) => {
    const { phase, timeScale } = useGameStore.getState()
    const dt = phase === 'paused' ? 0 : delta * timeScale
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
      live++
      const life = slot.age / slot.style.lifetime
      place(sets.glow, s, slot.counts.glow, slot, life)
      place(sets.chunks, s, slot.counts.chunks, slot, life)
      place(sets.dust, s, slot.counts.dust, slot, life)
      dirty = true
      if (slot.style.flash > 0 && (!flash || slot.serial > flash.serial)) flash = slot
    }

    if (dirty) {
      sets.glow.mesh.instanceMatrix.needsUpdate = true
      sets.chunks.mesh.instanceMatrix.needsUpdate = true
      sets.dust.mesh.instanceMatrix.needsUpdate = true
      if (sets.dust.dust) sets.dust.dust.needsUpdate = true
      setDrawn(sets, slots)
    }
    if (isE2E) e2eDeaths.live = live

    const light = lightRef.current
    if (light) {
      if (flash) {
        const t = flash.age
        const peak = flash.style.flash
        light.position.copy(flash.origin)
        light.color.copy(colorOf(flash.style.flashColor))
        light.intensity = t < 0.04 ? peak * (t / 0.04) : t < 0.15 ? peak * (1 - (t - 0.04) / 0.11) : 0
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
