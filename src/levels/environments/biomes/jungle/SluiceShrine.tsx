import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { levelSeconds } from '@/core/gameClock'
import { useGameStore } from '@/store/useGameStore'
import { placeSound, sfx } from '@/audio/sfx'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { emitKill, scoreKill } from '@/entities/enemies/killPop'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { GUARDIAN_DUST_DEATH_STYLE, GUARDIAN_PART_DEATH_STYLE } from '@/effects/deathStyles'
import { SHRINE_MASK, SLUICE_GLYPH_ID } from '@/levels/scoring'
import { rideProgress } from '@/track/rideProgress.hot'
import { e2eSluice, isE2E } from '@/testing/e2eState'
import { mergePainted, painted, paintedAt, pose } from '../../shared/paintedParts'
import { CLIFF } from './config'
import { MOSS, STONE, STONE_DARK } from './jungleProps'
import {
  DRY_S,
  GATE,
  HITS_TO_SHUT,
  MASK_COUNT,
  MASK_SIZE,
  SHRINE,
  SHRINE_FRAME,
  type SluiceState,
  dryFront,
  gateOpen,
  glyphCentre,
  hitGate,
  maskCentre,
  maskId,
  resetSluice,
  shrineLive,
  shrinePoint,
  slabDrop,
} from './sluice'

/** The fair's sign when the water stops. */
const DRY_LABEL = 'The Falls Run Dry!'
const GOLD = '#ffc21a'
/** The glyph's brightness: waiting (a glint every ~2.5 s), the kick of a hit, and dulled once the gate is shut. */
const GLYPH = { glint: 0.35, hitKick: 0.8, shut: 0.4 } as const
/** The shrine's back wall: dark stone, lit gold from behind the dry falls over `LIGHT_S` once its masks are live. */
const SHRINE_WALL = '#3b2f22'
const SHRINE_GLOW = new THREE.Color('#ffb347')
const SHRINE_GLOW_MAX = 1.1
const MASK_GLOW_MAX = 0.35
const LIGHT_S = 0.8

/** A world matrix in a frame at `origin`, turned `yaw` about +y (its +z out from the cliff, +x across). */
function frame(origin: THREE.Vector3, yaw: number): THREE.Matrix4 {
  return pose([origin.x, origin.y, origin.z], [0, yaw, 0])
}

/** The gate's posts, sill and lintel on the cliff's top, and the shrine's ledge, pillars and lintel at its foot: one mesh in world space. */
function buildStone(gateFoot: THREE.Vector3, shrineFoot: THREE.Vector3): THREE.BufferGeometry {
  const gate = frame(gateFoot, GATE.bearing)
  const shrine = frame(shrineFoot, SHRINE.bearing)
  const at = (m: THREE.Matrix4, geo: THREE.BufferGeometry, color: string, p: [number, number, number]) => paintedAt(geo, color, m.clone().multiply(pose(p)))
  const { width, postHeight } = GATE
  const { halfWidth, height } = SHRINE
  return mergePainted([
    at(gate, new THREE.BoxGeometry(width + 44, 10, 34), STONE_DARK, [0, 5, 0]),
    at(gate, new THREE.BoxGeometry(18, postHeight, 24), STONE, [-(width / 2 + 9), postHeight / 2, 0]),
    at(gate, new THREE.BoxGeometry(18, postHeight, 24), STONE, [width / 2 + 9, postHeight / 2, 0]),
    at(gate, new THREE.BoxGeometry(width + 56, 16, 30), STONE, [0, postHeight + 8, 0]),
    at(gate, new THREE.BoxGeometry(44, 14, 22), STONE_DARK, [0, postHeight + 23, 0]),
    at(gate, new THREE.BoxGeometry(width + 60, 3, 32), MOSS, [0, postHeight + 17.5, 0]),
    at(shrine, new THREE.BoxGeometry(2 * halfWidth + 30, 8, 26), STONE_DARK, [0, 4, 9]),
    at(shrine, new THREE.BoxGeometry(14, height, 12), STONE, [-(halfWidth + 7), height / 2, 6]),
    at(shrine, new THREE.BoxGeometry(14, height, 12), STONE, [halfWidth + 7, height / 2, 6]),
    at(shrine, new THREE.BoxGeometry(2 * halfWidth + 40, 14, 18), STONE, [0, height + 7, 6]),
    at(shrine, new THREE.BoxGeometry(2 * halfWidth + 16, 4, 2), '#b8892a', [0, height + 2, 15]),
  ])
}

/** The gate's sun glyph, facing +z on the slab's face: a ring, rays and a disc, painted gold (the glyph's own unlit material). */
function buildGlyph(): THREE.BufferGeometry {
  const r = GATE.glyphRadius
  const rays = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2
    return painted(new THREE.BoxGeometry(3, r * 0.42, 2), i % 2 ? '#ffb000' : GOLD, [Math.sin(a) * r * 0.62, Math.cos(a) * r * 0.62, 0], [0, 0, -a])
  })
  return mergePainted([
    painted(new THREE.TorusGeometry(r, 3, 6, 24), '#ffd23f'),
    painted(new THREE.CircleGeometry(r * 0.32, 16), GOLD, [0, 0, 0.5]),
    ...rays,
  ])
}

/** A carved mask facing +z: its face, brow, nose, eyes and mouth cut dark, and a gold crown. */
function buildMask(): THREE.BufferGeometry {
  const { width: w, height: h } = MASK_SIZE
  const crown = [-1, 0, 1].map((k) => painted(new THREE.ConeGeometry(2.5, 6, 4), GOLD, [k * 7, h / 2 + 6, 0]))
  return mergePainted([
    painted(new THREE.BoxGeometry(w, h - 4, 4), '#c9a05a'),
    painted(new THREE.BoxGeometry(w + 2, 4, 6), '#8a6a30', [0, 6, 1]),
    painted(new THREE.BoxGeometry(5, 3, 2), '#1c140c', [-5, 2.5, 2.2]),
    painted(new THREE.BoxGeometry(5, 3, 2), '#1c140c', [5, 2.5, 2.2]),
    painted(new THREE.BoxGeometry(3, 7, 4), '#a07a3a', [0, -1.5, 2]),
    painted(new THREE.BoxGeometry(9, 2.5, 2), '#1c140c', [0, -7.5, 2.2]),
    painted(new THREE.BoxGeometry(w + 6, 5, 4), GOLD, [0, h / 2, 0]),
    ...crown,
  ])
}

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0)

/**
 * Shut the falls (#1416, `sluice.ts`): the stone sluice gate on the waterfall's lip and the shrine in the cliff behind its
 * curtain. The gate's gold glyph is a target (`kind: 'prop'`, the shot sets the piece off) from the drop to the run in to
 * the falls; at `HITS_TO_SHUT` its slab grinds down, and `Features.tsx` runs the curtain dry from the lip (`dryFront`) and
 * `CurtainSplash` keeps its spray for water. Once the sheet is dry the shrine's wall lights gold and its masks are bonus
 * targets (`SHRINE_MASK`). It owns the run's `SluiceState`, which it resets on each run. Five draw calls: the stone, the
 * slab, its glyph, the shrine's wall and the masks (instanced).
 */
export default function SluiceShrine({ sluice }: { sluice: SluiceState }) {
  const run = useMemo(() => {
    const gateFoot = new THREE.Vector3(CLIFF.x + Math.sin(GATE.bearing) * GATE.radius, GATE.foot, CLIFF.z + Math.cos(GATE.bearing) * GATE.radius)
    const shrineFoot = new THREE.Vector3(SHRINE_FRAME.x, SHRINE_FRAME.y, SHRINE_FRAME.z)
    return {
      gateFoot,
      shrineFoot,
      runId: -1,
      glyphUp: false,
      flash: 0,
      /** The masks' instances need writing: at mount, a new run and each mask shot. */
      masksDirty: true,
      glyph: glyphCentre(0, new THREE.Vector3()),
      masks: Array.from({ length: MASK_COUNT }, (_, i) => ({ at: maskCentre(i, new THREE.Vector3()), shot: false, up: false })),
    }
  }, [])

  const assets = useMemo(() => {
    const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), SHRINE.bearing)
    return {
      stone: buildStone(run.gateFoot, run.shrineFoot),
      slab: painted(new THREE.BoxGeometry(GATE.width, GATE.slabHeight, 10), STONE),
      glyph: buildGlyph(),
      wall: painted(new THREE.BoxGeometry(2 * SHRINE.halfWidth, SHRINE.height, 4), SHRINE_WALL),
      mask: buildMask(),
      stoneMaterial: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }),
      glyphMaterial: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      wallMaterial: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, emissive: SHRINE_GLOW, emissiveIntensity: 0 }),
      maskMaterial: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, flatShading: true, emissive: SHRINE_GLOW, emissiveIntensity: 0 }),
      yaw,
      maskMatrices: run.masks.map((m) => new THREE.Matrix4().compose(m.at, yaw, new THREE.Vector3(1, 1, 1))),
      wallAt: shrinePoint(0, SHRINE.height / 2, -2, new THREE.Vector3()),
    }
  }, [run])
  useEffect(
    () => () => {
      for (const g of [assets.stone, assets.slab, assets.glyph, assets.wall, assets.mask]) g.dispose()
      for (const m of [assets.stoneMaterial, assets.glyphMaterial, assets.wallMaterial, assets.maskMaterial]) m.dispose()
    },
    [assets],
  )

  const slabRef = useRef<THREE.Group>(null)
  const masksRef = useRef<THREE.InstancedMesh>(null)

  const targets = useMemo(() => {
    const glyph = {
      id: SLUICE_GLYPH_ID,
      kind: 'prop' as const,
      getPosition: () => run.glyph,
      radiusSq: GATE.hitRadius ** 2,
      onHit: () => {
        const shut = hitGate(sluice, levelSeconds(), rideProgress())
        run.flash = 1
        const at = placeSound(run.glyph)
        sfx().hit(0, at)
        if (!shut) return
        unregisterCollisionTarget(SLUICE_GLYPH_ID)
        run.glyphUp = false
        sfx().trackSwitch()
        sfx().kill(1, 'crunch', at)
        getExplosionPool()?.explode(run.glyph, GUARDIAN_DUST_DEATH_STYLE)
        eventBus.emit('wave:announce', DRY_LABEL)
      },
    }
    const masks = run.masks.map((mask, i) => ({
      id: maskId(i),
      kind: 'prop' as const,
      getPosition: () => mask.at,
      radiusSq: MASK_SIZE.hitRadius ** 2,
      onHit: () => {
        if (mask.shot) return
        mask.shot = true
        mask.up = false
        run.masksDirty = true
        unregisterCollisionTarget(maskId(i))
        scoreKill(SHRINE_MASK.score)
        emitKill(mask.at, SHRINE_MASK.score, GUARDIAN_PART_DEATH_STYLE)
        if (isE2E) e2eSluice.masksShot += 1
      },
    }))
    return { glyph, masks }
  }, [run, sluice])

  useEffect(() => {
    if (isE2E) Object.assign(e2eSluice, { mounted: true, hitsToShut: HITS_TO_SHUT })
    return () => {
      unregisterCollisionTarget(SLUICE_GLYPH_ID)
      targets.masks.forEach((m) => unregisterCollisionTarget(m.id))
      if (isE2E) e2eSluice.mounted = false
    }
  }, [targets])

  useFrame((_, delta) => {
    const masks = masksRef.current
    const slab = slabRef.current
    if (!masks || !slab) return
    const { phase, runId, timeRemaining } = useGameStore.getState()
    if (runId !== run.runId) {
      run.runId = runId
      resetSluice(sluice)
      run.flash = 0
      run.masksDirty = true
      for (let i = 0; i < MASK_COUNT; i++) {
        run.masks[i].shot = run.masks[i].up = false
        unregisterCollisionTarget(targets.masks[i].id)
      }
      if (isE2E) e2eSluice.masksShot = e2eSluice.splashes = 0
    }
    const t = levelSeconds()
    const playing = phase === 'playing'

    const open = playing && gateOpen(sluice, rideProgress())
    if (open !== run.glyphUp) {
      run.glyphUp = open
      if (open) registerCollisionTarget(targets.glyph)
      else unregisterCollisionTarget(SLUICE_GLYPH_ID)
    }
    const drop = slabDrop(sluice, t)
    glyphCentre(drop, run.glyph)
    slab.position.set(run.gateFoot.x, run.gateFoot.y + GATE.slabHeight / 2 + GATE.lift * (1 - drop), run.gateFoot.z)
    run.flash = Math.max(0, run.flash - delta * 4)
    const shut = sluice.shutAt !== null
    const glint = shut ? GLYPH.shut : 1 + GLYPH.glint * Math.max(0, Math.sin(timeRemaining * 2.5)) ** 12 + GLYPH.hitKick * run.flash
    assets.glyphMaterial.color.setScalar(glint)

    const live = playing && shrineLive(sluice, t, rideProgress())
    const light = shut ? Math.min(1, Math.max(0, (t - sluice.shutAt! - DRY_S) / LIGHT_S)) : 0
    assets.wallMaterial.emissiveIntensity = SHRINE_GLOW_MAX * light
    assets.maskMaterial.emissiveIntensity = MASK_GLOW_MAX * light
    for (let i = 0; i < MASK_COUNT; i++) {
      const mask = run.masks[i]
      const up = live && !mask.shot
      if (up !== mask.up) {
        mask.up = up
        if (up) registerCollisionTarget(targets.masks[i])
        else unregisterCollisionTarget(targets.masks[i].id)
      }
    }
    if (run.masksDirty) {
      run.masksDirty = false
      for (let i = 0; i < MASK_COUNT; i++) masks.setMatrixAt(i, run.masks[i].shot ? HIDDEN : assets.maskMatrices[i])
      masks.instanceMatrix.needsUpdate = true
    }
    if (isE2E) {
      e2eSluice.hits = sluice.hits
      e2eSluice.shutAt = sluice.shutAt
      e2eSluice.dryFront = dryFront(sluice, t)
      e2eSluice.masksLive = live
    }
  })

  return (
    <>
      <mesh geometry={assets.stone} material={assets.stoneMaterial} />
      <group ref={slabRef} rotation={[0, GATE.bearing, 0]}>
        <mesh geometry={assets.slab} material={assets.stoneMaterial} />
        <mesh geometry={assets.glyph} material={assets.glyphMaterial} position={[0, 0, 7]} />
      </group>
      <mesh geometry={assets.wall} material={assets.wallMaterial} position={assets.wallAt} quaternion={assets.yaw} />
      <instancedMesh ref={masksRef} args={[assets.mask, assets.maskMaterial, MASK_COUNT]} frustumCulled={false} />
    </>
  )
}
