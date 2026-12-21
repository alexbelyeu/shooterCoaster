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
import { GUARDIAN_DUST_DEATH_STYLE, RUBBLE_DEATH_STYLE } from '@/effects/worldDeathStyles/jungle'
import { SHRINE_MASK, SLUICE_GLYPH_ID } from '@/levels/scoring'
import { rideProgress } from '@/track/rideProgress.hot'
import { e2eSluice, feedbackSeconds, isE2E } from '@/testing/e2eState'
import { mergePainted, painted } from '../../shared/paintedParts'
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
 * curtain. The gate's gold glyph is a bonus target (`kind: 'bonus'`, like Ring the Bell's pad) from the drop to the run in to
 * the falls; at `HITS_TO_SHUT` its slab grinds down, and `Features.tsx` runs the curtain dry from the lip (`dryFront`) and
 * `CurtainSplash` keeps its spray for water. Once the sheet is dry the shrine's wall lights gold and its masks are bonus
 * targets (`SHRINE_MASK`). It owns the run's `SluiceState`, which it resets on each run and publishes as `mountedSluice`.
 * Five draw calls: the slab, its glyph, the glyph's halo while it waits (`glyphHalo`, #2080), the shrine's wall and the
 * masks (instanced); the static stone is in `Features.tsx`'s stone mesh (`sluiceStoneGeometry`). The `sluice` mechanic
 * (`mechanics/sluice.ts`): the day ride only, not in Boss Rush.
 */
export default function SluiceShrine() {
  const sluice = useMemo(createSluice, [])
  useEffect(() => {
    mountedSluice.state = sluice
    return () => {
      mountedSluice.state = null
    }
  }, [sluice])
  const run = useMemo(() => {
    return {
      gateFoot: sluiceGateFoot(),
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
      slab: painted(new THREE.BoxGeometry(GATE.width, GATE.slabHeight, 10), STONE),
      glyph: buildGlyph(),
      halo: new THREE.RingGeometry(GATE.glyphRadius + 2, GLYPH_GLOW.haloRadius, 40),
      wall: painted(new THREE.BoxGeometry(2 * SHRINE.halfWidth, SHRINE.height, 4), SHRINE_WALL),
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
      wallMaterial: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, emissive: SHRINE_GLOW, emissiveIntensity: 0 }),
      maskMaterial: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, flatShading: true, emissive: SHRINE_GLOW, emissiveIntensity: 0 }),
      yaw,
      maskMatrices: run.masks.map((m) => new THREE.Matrix4().compose(m.at, yaw, new THREE.Vector3(1, 1, 1))),
      wallAt: shrinePoint(0, SHRINE.height / 2, -2, new THREE.Vector3()),
    }
  }, [run])
  useEffect(
    () => () => {
      for (const g of [assets.slab, assets.glyph, assets.halo, assets.wall, assets.mask]) g.dispose()
      for (const m of [assets.stoneMaterial, assets.glyphMaterial, assets.haloMaterial, assets.wallMaterial, assets.maskMaterial]) m.dispose()
    },
    [assets],
  )

  const slabRef = useRef<THREE.Group>(null)
  const masksRef = useRef<THREE.InstancedMesh>(null)
  const haloRef = useRef<THREE.Mesh>(null)

  const targets = useMemo(() => {
    const glyph = {
      id: SLUICE_GLYPH_ID,
      kind: 'bonus' as const,
      getPosition: () => run.glyph,
      radiusSq: GATE.hitRadius ** 2,
      onHit: () => {
        const shut = hitGate(sluice, levelSeconds(), rideProgress())
        run.flash = 1
        if (!shut) return
        unregisterCollisionTarget(SLUICE_GLYPH_ID)
        run.glyphUp = false
        sfx().trackSwitch()
        sfx().kill(1, 'crunch', placeSound(run.glyph))
        getExplosionPool()?.explode(run.glyph, GUARDIAN_DUST_DEATH_STYLE)
        eventBus.emit('wave:announce', DRY_LABEL)
      },
    }
    const masks = run.masks.map((mask, i) => ({
      id: maskId(i),
      kind: 'bonus' as const,
      getPosition: () => mask.at,
      radiusSq: MASK_SIZE.hitRadius ** 2,
      onHit: () => {
        if (mask.shot) return
        mask.shot = true
        mask.up = false
        run.masksDirty = true
        unregisterCollisionTarget(maskId(i))
        scoreKill(SHRINE_MASK.score)
        emitKill(mask.at, SHRINE_MASK.score, RUBBLE_DEATH_STYLE)
        if (isE2E) e2eSluice.masksShot += 1
      },
    }))
    return { glyph, masks }
  }, [run, sluice])

  useEffect(() => {
    if (isE2E) Object.assign(e2eSluice, { mounted: true, hitsToShut: HITS_TO_SHUT, glyph: run.glyph })
    return () => {
      unregisterCollisionTarget(SLUICE_GLYPH_ID)
      targets.masks.forEach((m) => unregisterCollisionTarget(m.id))
      if (isE2E) e2eSluice.mounted = false
    }
  }, [run, targets])

  useFrame((_, delta) => {
    const masks = masksRef.current
    const slab = slabRef.current
    if (!masks || !slab) return
    const { phase, runId } = useGameStore.getState()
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
    run.flash = Math.max(0, run.flash - feedbackSeconds(delta) * 4)
    const shut = sluice.shutAt !== null
    assets.glyphMaterial.color.setScalar(glyphGlow(sluice, t, run.flash))
    const halo = glyphHalo(sluice, t)
    assets.haloMaterial.opacity = halo
    if (haloRef.current) haloRef.current.visible = halo > 0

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
      e2eSluice.dryAt = shut ? sluice.shutAt! + DRY_S : null
      e2eSluice.masksLive = live
    }
  })

  return (
    <>
      <group ref={slabRef} rotation={[0, GATE.bearing, 0]}>
        <mesh geometry={assets.slab} material={assets.stoneMaterial} />
        <mesh geometry={assets.glyph} material={assets.glyphMaterial} position={[0, 0, 7]} />
        <mesh ref={haloRef} geometry={assets.halo} material={assets.haloMaterial} position={[0, 0, 6]} />
      </group>
      <mesh geometry={assets.wall} material={assets.wallMaterial} position={assets.wallAt} quaternion={assets.yaw} />
      <instancedMesh ref={masksRef} args={[assets.mask, assets.maskMaterial, MASK_COUNT]} frustumCulled={false} />
    </>
  )
}
