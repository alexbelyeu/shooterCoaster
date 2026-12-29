import { clamp01 } from '@/utils/ease'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { levelSeconds } from '@/core/gameClock'
import { useGameStore } from '@/store/useGameStore'
import { placeSound, sfx } from '@/audio/sfx'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { GUARDIAN_DUST_DEATH_STYLE, RUBBLE_DEATH_STYLE } from '@/effects/worldDeathStyles/jungle'
import { SHRINE_MASK, SLUICE_GLYPH_ID } from '@/levels/scoring'
import { rideProgress } from '@/track/rideProgress.hot'
import { e2eSluice, feedbackSeconds, isE2E } from '@/testing/e2eState'
import { mergePainted, painted, paintedBox } from '../../shared/paintedParts'
import { prizeTarget } from '../../shared/prizeTarget'
import { STONE, sluiceGateFoot } from './jungleProps'
import {
  DRY_S,
  GATE,
  HITS_TO_SHUT,
  MASK_COUNT,
  MASK_SIZE,
  SHRINE,
  createSluice,
  dryFront,
  gateOpen,
  glyphCentre,
  GLYPH_GLOW,
  glyphGlow,
  glyphHalo,
  hitGate,
  maskCentre,
  maskId,
  mountedSluice,
  resetSluice,
  shrineLive,
  shrinePoint,
  slabDrop,
} from './sluice'
import { useDispose } from '../../shared/useDispose'

/** The fair's sign when the water stops. */
const DRY_LABEL = 'The Falls Run Dry!'
const GOLD = '#ffc21a'
/** The shrine's back wall: dark stone, lit gold from behind the dry falls over `LIGHT_S` once its masks are live. */
const SHRINE_WALL = '#3b2f22'
const SHRINE_GLOW = new THREE.Color('#ffb347')
const SHRINE_GLOW_MAX = 1.1
const MASK_GLOW_MAX = 0.35
const LIGHT_S = 0.8

/** The gate's sun glyph, facing +z on the slab's face: a ring, rays and a disc, painted gold (the glyph's own unlit material). */
function buildGlyph(): THREE.BufferGeometry {
  const r = GATE.glyphRadius
  const rays = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2
    return painted(new THREE.BoxGeometry(3, r * 0.42, 2), GOLD, [Math.sin(a) * r * 0.62, Math.cos(a) * r * 0.62, 0], [0, 0, -a])
  })
  return mergePainted([
    painted(new THREE.TorusGeometry(r, 3, 6, 24), GOLD),
    painted(new THREE.CircleGeometry(r * 0.32, 16), GOLD, [0, 0, 0.5]),
    ...rays,
  ])
}

/** A carved mask facing +z: its face, brow, nose, eyes and mouth cut dark, and a gold crown. */
function buildMask(): THREE.BufferGeometry {
  const crown = [-1, 0, 1].map((k) => painted(new THREE.ConeGeometry(2.5, 6, 4), GOLD, [k * 7, MASK_SIZE.height / 2 + 6, 0]))
  return mergePainted([
    paintedBox('#c9a05a', [0, 0, 0], [MASK_SIZE.width, MASK_SIZE.height - 4, 4]),
    paintedBox('#8a6a30', [0, 6, 1], [MASK_SIZE.width + 2, 4, 6]),
    paintedBox('#1c140c', [-5, 2.5, 2.2], [5, 3, 2]),
    paintedBox('#1c140c', [5, 2.5, 2.2], [5, 3, 2]),
    paintedBox('#8a6a30', [0, -1.5, 2], [3, 7, 4]),
    paintedBox('#1c140c', [0, -7.5, 2.2], [9, 2.5, 2]),
    paintedBox(GOLD, [0, MASK_SIZE.height / 2, 0], [MASK_SIZE.width + 6, 5, 4]),
    ...crown,
  ])
}

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0)

const glowing = (roughness: number, flatShading: boolean) =>
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness, flatShading, emissive: SHRINE_GLOW, emissiveIntensity: 0 })

function createAssets() {
  return {
    slab: paintedBox(STONE, [0, 0, 0], [GATE.width, GATE.slabHeight, 10]),
    glyph: buildGlyph(),
    halo: new THREE.RingGeometry(GATE.glyphRadius + 2, GLYPH_GLOW.haloRadius, 40),
    wall: paintedBox(SHRINE_WALL, [0, 0, 0], [2 * SHRINE.halfWidth, SHRINE.height, 4]),
    mask: buildMask(),
    stoneMaterial: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }),
    glyphMaterial: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false }),
    haloMaterial: new THREE.MeshBasicMaterial({
      color: GOLD,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    }),
    wallMaterial: glowing(0.9, false),
    maskMaterial: glowing(0.7, true),
    wallAt: shrinePoint(0, SHRINE.height / 2, -2, new THREE.Vector3()),
  }
}

/** The run's state, held in locals so a build can shorten their names: its targets, and `frame`, which moves everything. */
function createRun(assets: ReturnType<typeof createAssets>, glyphMesh: () => THREE.Object3D | null, masksMesh: () => THREE.Object3D | null) {
  const sluice = createSluice()
  const gateFoot = sluiceGateFoot()
  let run = -1
  let glyphUp = false
  let flash = 0
  /** The masks shot when their instances were last written; -1 writes them again. */
  let written = -1
  const at = glyphCentre(0, new THREE.Vector3())
  const glyph = {
    id: SLUICE_GLYPH_ID,
    kind: 'bonus' as const,
    drawnBy: glyphMesh,
    getPosition: () => at,
    radiusSq: GATE.hitRadius ** 2,
    onHit: () => {
      const shut = hitGate(sluice, levelSeconds(), rideProgress())
      flash = 1
      if (!shut) return
      unregisterCollisionTarget(SLUICE_GLYPH_ID)
      glyphUp = false
      sfx().trackSwitch()
      sfx().kill(1, 'crunch', placeSound(at))
      getExplosionPool()?.explode(at, GUARDIAN_DUST_DEATH_STYLE)
      eventBus.emit('wave:announce', DRY_LABEL)
    },
  }
  const masks = Array.from({ length: MASK_COUNT }, (_, i) => {
    const mask = prizeTarget(maskId(i), MASK_SIZE.hitRadius, SHRINE_MASK.score, RUBBLE_DEATH_STYLE, masksMesh)
    maskCentre(i, mask.at)
    return mask
  })
  const matrices = masks.map((m) => new THREE.Matrix4().makeRotationY(SHRINE.bearing).setPosition(m.at))
  const up = masks.map(() => false)

  const frame = (slab: THREE.Object3D, halo: THREE.Object3D, mesh: THREE.InstancedMesh, delta: number) => {
    const { phase, runId } = useGameStore.getState()
    if (runId !== run) {
      run = runId
      resetSluice(sluice)
      flash = 0
      written = -1
      up.fill(false)
      for (const mask of masks) {
        mask.leftAt = 0
        unregisterCollisionTarget(mask.id)
      }
      if (isE2E) e2eSluice.splashes = 0
    }
    const t = levelSeconds()
    const playing = phase === 'playing'

    const open = playing && gateOpen(sluice, rideProgress())
    if (open !== glyphUp) {
      glyphUp = open
      if (open) registerCollisionTarget(glyph)
      else unregisterCollisionTarget(SLUICE_GLYPH_ID)
    }
    const drop = slabDrop(sluice, t)
    glyphCentre(drop, at)
    slab.position.copy(gateFoot).y += GATE.slabHeight / 2 + GATE.lift * (1 - drop)
    flash = Math.max(0, flash - feedbackSeconds(delta) * 4)
    assets.glyphMaterial.color.setScalar(glyphGlow(sluice, t, flash))
    const glow = glyphHalo(sluice, t)
    assets.haloMaterial.opacity = glow
    halo.visible = glow > 0

    const live = playing && shrineLive(sluice, t, rideProgress())
    const dryAt = sluice.shutAt === null ? null : sluice.shutAt + DRY_S
    const light = dryAt === null ? 0 : clamp01((t - dryAt) / LIGHT_S)
    assets.wallMaterial.emissiveIntensity = SHRINE_GLOW_MAX * light
    assets.maskMaterial.emissiveIntensity = MASK_GLOW_MAX * light
    let shot = 0
    for (let i = 0; i < MASK_COUNT; i++) {
      const whole = masks[i].leftAt >= 0
      if (!whole) shot++
      const shown = live && whole
      if (shown !== up[i]) {
        up[i] = shown
        if (shown) registerCollisionTarget(masks[i])
        else unregisterCollisionTarget(masks[i].id)
      }
    }
    if (shot !== written) {
      written = shot
      for (let i = 0; i < MASK_COUNT; i++) mesh.setMatrixAt(i, masks[i].leftAt < 0 ? HIDDEN : matrices[i])
      mesh.instanceMatrix.needsUpdate = true
    }
    // eslint-disable-next-line sc/no-hot-path-alloc -- only under `?e2e=1`
    if (isE2E) Object.assign(e2eSluice, sluice, { dryFront: dryFront(sluice, t), dryAt, masksLive: live, masksShot: shot })
  }
  return { sluice, at, targets: [glyph, ...masks], frame }
}

/**
 * Shut the falls (#1416, `sluice.ts`): the gate's glyph is a bonus target; once it is shot shut and the sheet has run dry, the shrine's masks are too.
 * It owns the run's `SluiceState` and publishes it as `mountedSluice` for the curtain and its splash; the static stone is `sluiceStoneGeometry`.
 */
export default function SluiceShrine() {
  const slabRef = useRef<THREE.Group>(null)
  const glyphRef = useRef<THREE.Mesh>(null)
  const masksRef = useRef<THREE.InstancedMesh>(null)
  const haloRef = useRef<THREE.Mesh>(null)
  const assets = useMemo(createAssets, [])
  useDispose(assets)
  const run = useMemo(() => createRun(assets, () => glyphRef.current, () => masksRef.current), [assets])

  useEffect(() => {
    mountedSluice.state = run.sluice
    if (isE2E) Object.assign(e2eSluice, { mounted: true, hitsToShut: HITS_TO_SHUT, glyph: run.at })
    return () => {
      mountedSluice.state = null
      run.targets.forEach((t) => unregisterCollisionTarget(t.id))
      if (isE2E) e2eSluice.mounted = false
    }
  }, [run])

  useFrame((_, delta) => {
    if (slabRef.current && haloRef.current && masksRef.current) run.frame(slabRef.current, haloRef.current, masksRef.current, delta)
  })

  return (
    <>
      <group ref={slabRef} rotation-y={GATE.bearing}>
        <mesh geometry={assets.slab} material={assets.stoneMaterial} />
        <mesh ref={glyphRef} geometry={assets.glyph} material={assets.glyphMaterial} position={[0, 0, 7]} />
        <mesh ref={haloRef} geometry={assets.halo} material={assets.haloMaterial} position={[0, 0, 6]} />
      </group>
      <mesh geometry={assets.wall} material={assets.wallMaterial} position={assets.wallAt} rotation-y={SHRINE.bearing} />
      <instancedMesh ref={masksRef} args={[assets.mask, assets.maskMaterial, MASK_COUNT]} frustumCulled={false} />
    </>
  )
}
