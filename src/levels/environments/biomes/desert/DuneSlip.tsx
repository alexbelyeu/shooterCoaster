import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { getCollisionTargets, isEnemyTarget, processHit, registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { placeSound, sfx } from '@/audio/sfx'
import { gameTime } from '@/core/gameClock'
import { SAND_BURST_DEATH_STYLE } from '@/effects/worldDeathStyles/desert'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import type { KillBonus } from '@/entities/enemies/killPop'
import { BURIED, DUNE_SLIP_CRACK_ID } from '@/levels/scoring'
import { useGameStore } from '@/store/useGameStore'
import type { HeightFunction } from '@/utils/terrainNoise'
import { DUNE_SLIP, RUN, duneRise, slideHalfWidth, slipToWorld } from './duneSlip'
import type { SlipSite } from '@/entities/spawning/slipSpec'
import { DESERT_SLIP, slideBuries, slideFront, slipOpen } from './duneSlip.hot'
import type { MechanicProps } from '@/levels/levelMechanics'
import { SLIP_BURIAL } from '@/entities/spawning/slipSpec'

/** The dune's sand (the terrain's golden dunes), the fresh slide's, paler, and the crack's shadow. */
const DUNE_SAND = 0xd4b36a
const FRESH_SAND = 0xe9cf98
const CRACK = 0x4a2e18
/** The dune's grid (u by v), the slide's, and the cornice's samples along the crest. */
const DUNE_GRID = { u: 44, v: 26 } as const
const SHEET_GRID = { u: 56, v: 14 } as const
const LIP_SAMPLES = 24
/** The dune's skirt sinks under the terrain where its rise runs out, so its edge never fights the ground's. */
const SKIRT = 4
/** The slide's sheet over the ground or the face, its settled depth (thickest at the toe), and the wave of sand at its front. */
const SHEET = { lift: 3, toeDepth: 24, faceDepth: 4, bulge: 26, bulgeLength: 45 } as const
/** Game seconds between dust bursts along the running front. */
const DUST_EVERY = 0.22
const BURIED_BONUS: KillBonus = { points: BURIED.score, label: 'Buried Alive!' }
/** The sand burst blown up big: the dust the slide's front throws up as it pours down the dune. */
const DUST_STYLE = { ...SAND_BURST_DEATH_STYLE, lifetime: 2.6, scale: 11 }

/** The world height of the dune's surface at (u, v) in its frame: the ground plus its rise. */
function surfaceY(site: SlipSite, groundFn: HeightFunction, u: number, v: number): number {
  const p = slipToWorld(site, u, v)
  return groundFn(p.x, p.z) + duneRise(u, v)
}

/** The dune in its own frame (x = u, z = v, y the world's height), its skirt sunk where the rise runs out. */
function buildDune(site: SlipSite, groundFn: HeightFunction): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1, 1, DUNE_GRID.u, DUNE_GRID.v).rotateX(-Math.PI / 2)
  const pos = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const u = -DUNE_SLIP.back + (pos.getX(i) + 0.5) * (DUNE_SLIP.back + DUNE_SLIP.face)
    const v = pos.getZ(i) * 2 * DUNE_SLIP.halfWidth
    const rise = duneRise(u, v)
    pos.setXYZ(i, u, surfaceY(site, groundFn, u, v) - (rise > SKIRT ? 0 : SKIRT - rise), v)
  }
  geo.computeVertexNormals()
  return geo
}

/** The cornice: a lip of sand over the face along the crest's middle, and under it the dark crack where it will break. */
function buildCornice(site: SlipSite, groundFn: HeightFunction): { lip: THREE.BufferGeometry; crack: THREE.BufferGeometry } {
  const half = slideHalfWidth(0)
  const lip: number[] = []
  const crack: number[] = []
  const { lip: out, lipThick } = DUNE_SLIP
  for (let k = 0; k <= LIP_SAMPLES; k++) {
    const v = (k / LIP_SAMPLES - 0.5) * 2 * half
    const crest = surfaceY(site, groundFn, 0, v)
    const thick = lipThick * (0.55 + 0.45 * Math.cos((Math.PI / 2) * (2 * k / LIP_SAMPLES - 1)))
    lip.push(-14, crest + 2, v, out, crest - 3, v, out - 6, crest - 0.7 * thick, v, 3, surfaceY(site, groundFn, 3, v) + 1, v)
    const jag = k % 2 === 0 ? 0 : 7
    const top = 6 + jag
    const bottom = out + 4 + jag
    crack.push(top, surfaceY(site, groundFn, top, v) + 1.5, v, bottom, surfaceY(site, groundFn, bottom, v) + 1.5, v)
  }
  const strip = (positions: number[], across: number) => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    const index: number[] = []
    for (let k = 0; k < LIP_SAMPLES; k++) {
      for (let j = 0; j < across - 1; j++) {
        const a = k * across + j
        const b = a + across
        index.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
    geo.setIndex(index)
    geo.computeVertexNormals()
    return geo
  }
  return { lip: strip(lip, 4).translate(0, -surfaceY(site, groundFn, 0, 0), 0), crack: strip(crack, 2) }
}

/** The slide's sheet: rows down the run from the crest to the fan's end (index ordered by row, so a draw range reveals it from the crest). */
function buildSheet(site: SlipSite, groundFn: HeightFunction): { geo: THREE.BufferGeometry; base: Float32Array; depth: Float32Array; u: Float32Array } {
  const cols = SHEET_GRID.v + 1
  const rows = SHEET_GRID.u + 1
  const positions = new Float32Array(rows * cols * 3)
  const base = new Float32Array(rows * cols)
  const depth = new Float32Array(rows * cols)
  const us = new Float32Array(rows)
  for (let r = 0; r < rows; r++) {
    const u = (r / SHEET_GRID.u) * RUN
    us[r] = u
    const half = slideHalfWidth(u)
    const out = Math.max(0, (u - DUNE_SLIP.face) / DUNE_SLIP.runout)
    const settled = u <= DUNE_SLIP.face ? SHEET.faceDepth : SHEET.faceDepth + (SHEET.toeDepth - SHEET.faceDepth) * (1 - out) ** 1.5
    for (let c = 0; c < cols; c++) {
      const across = (c / SHEET_GRID.v) * 2 - 1
      const v = across * half
      const i = r * cols + c
      base[i] = surfaceY(site, groundFn, u, v) + SHEET.lift
      depth[i] = settled * (1 - across * across)
      positions.set([u, base[i], v], i * 3)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const index: number[] = []
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c
      index.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols)
    }
  }
  geo.setIndex(index)
  geo.setDrawRange(0, 0)
  geo.computeVertexNormals()
  return { geo, base, depth, u: us }
}

/**
 * Level 2's dune slip (#1364, its `mechanics.duneSlip`; rules in `duneSlip.ts` / `duneSlip.hot.ts`): the dune its `slip`
 * wave crosses the foot of, placed as the spawner places that wave (`BiomeDefinition.slip`, `LevelScene`).
 */
export default function DuneSlip({ track, speeds, waves, groundFn }: Pick<MechanicProps<true>, 'track' | 'speeds' | 'waves' | 'groundFn'>) {
  const site = useMemo(() => DESERT_SLIP.site(track, speeds, waves, groundFn), [track, speeds, waves, groundFn])
  return site ? <Slip site={site} groundFn={groundFn} /> : null
}

/** Shoot the cornice's crack and the slide buries the pack at the dune's foot. */
function Slip({ site, groundFn }: { site: SlipSite; groundFn: HeightFunction }) {
  const runId = useGameStore((s) => s.runId)
  const cornice = useRef<THREE.Group>(null)
  /** Game seconds since the hit; -1 until it. */
  const age = useRef(-1)
  const state = useRef({ armed: false, registered: false, settled: false, dustIn: 0, dustSide: 0 })

  const assets = useMemo(() => {
    const { lip, crack } = buildCornice(site, groundFn)
    return {
      dune: buildDune(site, groundFn),
      lip,
      crack,
      sheet: buildSheet(site, groundFn),
      sand: new THREE.MeshStandardMaterial({ color: DUNE_SAND, roughness: 1 }),
      fresh: new THREE.MeshStandardMaterial({ color: FRESH_SAND, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      crackMaterial: new THREE.MeshStandardMaterial({ color: CRACK, roughness: 1 }),
    }
  }, [site, groundFn])
  useEffect(
    () => () => {
      assets.dune.dispose()
      assets.lip.dispose()
      assets.crack.dispose()
      assets.sheet.geo.dispose()
      assets.sand.dispose()
      assets.fresh.dispose()
      assets.crackMaterial.dispose()
    },
    [assets],
  )

  const yaw = Math.atan2(-site.fz, site.fx)
  const crestY = useMemo(() => surfaceY(site, groundFn, 0, 0), [site, groundFn])
  const dust = useRef(new THREE.Vector3()).current
  const crack = useMemo(() => {
    const p = slipToWorld(site, 0.6 * DUNE_SLIP.lip, 0)
    const at = new THREE.Vector3(p.x, crestY - 0.5 * DUNE_SLIP.lipThick, p.z)
    return {
      id: DUNE_SLIP_CRACK_ID,
      kind: 'prop' as const,
      getPosition: () => at,
      radiusSq: DUNE_SLIP.hitRadius ** 2,
      onHit: () => {
        const s = state.current
        if (!s.armed) return
        s.armed = false
        s.registered = false
        age.current = 0
        unregisterCollisionTarget(DUNE_SLIP_CRACK_ID)
        sfx().duneSlip(placeSound(at))
      },
    }
  }, [site, crestY])

  useEffect(() => {
    age.current = -1
    Object.assign(state.current, { armed: true, registered: false, settled: false, dustIn: 0, dustSide: 0 })
    const { geo, base } = assets.sheet
    const pos = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < base.length; i++) pos.setY(i, base[i])
    pos.needsUpdate = true
    geo.setDrawRange(0, 0)
    const c = cornice.current
    if (c) {
      c.visible = true
      c.position.set(0, crestY, 0)
      c.rotation.set(0, 0, 0)
      c.scale.setScalar(1)
    }
    return () => unregisterCollisionTarget(DUNE_SLIP_CRACK_ID)
  }, [assets, crestY, runId])

  useFrame((_, delta) => {
    const s = state.current
    const { phase, timeScale, runStartAt } = useGameStore.getState()
    if (s.armed) {
      const open = slipOpen(gameTime() + runStartAt, site)
      if (open !== s.registered) {
        s.registered = open
        if (open) registerCollisionTarget(crack)
        else unregisterCollisionTarget(DUNE_SLIP_CRACK_ID)
      }
    }
    // Paused (or any phase but play), the slide and its dust hold still.
    if (age.current < 0 || s.settled || phase !== 'playing') return
    const dt = delta * timeScale
    age.current += dt
    const front = slideFront(age.current)
    const { geo, base, depth, u: rowU } = assets.sheet
    const cols = SHEET_GRID.v + 1
    const mid = SHEET_GRID.v / 2
    const c = cornice.current
    if (c) {
      if (front < 0) {
        c.rotation.z = -0.45 * Math.min(1, age.current / DUNE_SLIP.breakS) ** 2
      } else {
        const row = Math.min(SHEET_GRID.u, Math.round((front / RUN) * SHEET_GRID.u))
        const left = 1 - front / DUNE_SLIP.face
        c.visible = left > 0
        c.position.set(front, base[row * cols + mid] - SHEET.lift, 0)
        c.scale.setScalar(Math.max(left, 1e-3))
      }
    }
    if (front < 0) return

    // The wave of sand at the front dies out by the time the front stops.
    const rows = Math.min(SHEET_GRID.u, Math.floor((front / RUN) * SHEET_GRID.u) + 1)
    const wave = SHEET.bulge * Math.sqrt(1 - front / RUN)
    const pos = geo.attributes.position as THREE.BufferAttribute
    for (let r = 0; r <= rows; r++) {
      const ahead = (rowU[r] - front) / SHEET.bulgeLength
      const lift = wave * Math.exp(-ahead * ahead)
      for (let k = 0; k < cols; k++) {
        const i = r * cols + k
        const across = (k / SHEET_GRID.v) * 2 - 1
        pos.setY(i, base[i] + depth[i] + lift * (1 - across * across))
      }
    }
    pos.needsUpdate = true
    geo.setDrawRange(0, rows * SHEET_GRID.v * 6)

    // Backwards: a kill unregisters its target.
    const targets = getCollisionTargets()
    for (let t = targets.length - 1; t >= 0; t--) {
      const target = targets[t]
      if (target === undefined || !isEnemyTarget(target)) continue
      const p = target.getPosition()
      if (!slideBuries(site, front, target.id, p.x, p.y, p.z, groundFn(p.x, p.z))) continue
      SLIP_BURIAL.bonus = BURIED_BONUS
      try {
        processHit(target, false)
      } finally {
        SLIP_BURIAL.bonus = null
      }
    }

    s.dustIn -= dt
    if (s.dustIn <= 0 && front < RUN) {
      s.dustIn = DUST_EVERY
      s.dustSide = (s.dustSide + 1) % 3
      const v = (s.dustSide - 1) * 0.6 * slideHalfWidth(front)
      const row = Math.min(SHEET_GRID.u, Math.round((front / RUN) * SHEET_GRID.u))
      dust.set(site.x + site.fx * front - site.fz * v, base[row * cols + mid] + SHEET.bulge, site.z + site.fz * front + site.fx * v)
      getExplosionPool()?.explode(dust, DUST_STYLE)
    }
    if (front >= RUN) {
      s.settled = true
      geo.computeVertexNormals()
    }
  })

  return (
    <group position={[site.x, 0, site.z]} rotation-y={yaw}>
      <mesh name="dune-slip" geometry={assets.dune} material={assets.sand} />
      <mesh geometry={assets.crack} material={assets.crackMaterial} />
      <group ref={cornice} position={[0, crestY, 0]}>
        <mesh geometry={assets.lip} material={assets.sand} />
      </group>
      <mesh geometry={assets.sheet.geo} material={assets.fresh} />
    </group>
  )
}

