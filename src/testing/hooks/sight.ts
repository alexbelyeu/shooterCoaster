/** Line of sight (`lineOfSight.ts`): what the rider can shoot now, and the mirror maze's reflections. */
import { ENEMY_STONE_MAT } from '@/entities/enemies/stoneAssets'
import { type CollisionTarget, getCollisionTargets, processHit } from '@/combat/CollisionManager'
import { TOUCH_ASSIST_RADIUS_PX } from '@/combat/aimAssist'
import { windNow } from '@/combat/crosswind.hot'
import { currentPhase } from '@/entities/bosses/bossModel'
import { BALLOON_COLOR_NAMES } from '@/entities/enemies/enemyPalette'
import { ENEMY_SILHOUETTE, REFERENCE_FOV_DEG, REFERENCE_VIEWPORT_H, projectedPx } from '@/entities/enemies/enemyReadability'
import { WATER_Y } from '@/entities/spawning/enemyPlacement'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { callIndexAt } from '@/levels/barkerCall'
import { CRATE_ID_PREFIX } from '@/levels/environments/biomes/sky/airshipIds'
import { RUN_SECONDS } from '@/levels/pacing'
import { BLIMP_PRIZE, ENCORE_PRIZE, SHRINE_MASK, SLUICE_GLYPH_ID } from '@/levels/scoring'
import { useGameStore } from '@/store/useGameStore'
import * as THREE from 'three'
import { e2eGolemFeeds, e2eJellies, enemyRegistry } from '../e2eDefaults'
import { type E2EBossStage, e2eBoss, e2eEncore, e2eFreeze, e2eLevelTime, e2eMirrors, isBossId } from '../e2eState'
import { type SightCounts, type SightOccluders, type SightTarget, type SightVerdict, countSight, drawnCentre, judgeTarget, largestCluster, sightOccluders } from '../lineOfSight'
import { _v, isBonus, isLive, isMounted, probe, modelPlayer } from './shared'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /**
     * What the rider can shoot right now (#925, `lineOfSight.ts`): live enemies, exposed boss weak points and props (the sun mirror, #1362) inside the view,
     * at least `MIN_ENEMY_PX` and not behind the world, plus those hidden (`occluded`) or too small (`tiny`). `bossFramed`:
     * the boss is in its fight and one of its weak points is shootable. Walks and raycasts the scene: sample it, not per frame.
     */
    sight: () => E2ESight
    /**
     * Up to `n` enemies the rider can shoot now (`sight`'s `shootable`, boss weak points left out), nearest first: each one's
     * id, screen point (CSS px, as `enemyScreenPoints`) and its hit radius there in px. A bullet through a point closer to the
     * centre than `hitPx` hits it (#1847: `enemyScreenPoints` can name a far, tiny enemy whose hit radius is under the aim's error).
     */
    shootablePoints: (n: number) => { id: string; x: number; y: number; hitPx: number }[]
    /** The Hall of Mirrors (#1369): its panels, the shattered ones and the balloons' reflections drawn this frame; all 0 on a level without one. */
    mirrors: () => { panels: number; shattered: number; reflections: number }
    /** Shoots the first reflection drawn (through processHit, as a bullet would): whether there was one. Its panel shatters. */
    shootReflection: () => boolean
  }
}

export interface E2ESight extends SightCounts {
  /** The level timer's elapsed seconds, unrounded (the store's `timeRemaining` moves in whole seconds). */
  levelTime: number
  bossStage: E2EBossStage
  bossFramed: boolean
  /** The car of the train the boss stands on (0 the front car; the Yeti Boards, #1385), null off it. */
  bossAboard: number | null
  /** How far up the frame the boss's crown stands (NDC, over 1 cut off; the Yeti, #2172), null for a boss that doesn't say. */
  bossCrown: number | null
  /** The shootable enemies by type (#928: how long a wave's own enemies last). */
  byType: Record<string, number>
  /** Each shootable enemy's `ENEMY_SILHOUETTE` on screen in CSS px, by type, smallest first (#2141: how well a wave reads, not just whether). */
  pxByType: Record<string, number[]>
  /** The most shootable enemies inside one aim-assist circle (#1058, `bunching`). */
  bunch: number
  /** The active boss's phase and each weak point of it left standing, with why it is or isn't shootable (#1273); null with no boss in play. */
  boss: E2EBossSight | null
  /** The world's hidden golden target (#1304): how the rider sees it, or null when it isn't out (none here, or hit). */
  goldenTarget: SightVerdict | null
  /** The Barker's Call paying now (#1367): its colour and how many of the shootable balloons are that colour; null when none is. */
  barker: { colour: string; called: number } | null
  /** The gust blowing now (#1398, `crosswind.ts`): the wind's signed strength across the view (+ right), 0 between gusts. */
  wind: number
  /** The player's "Read the Wind!" hits so far this page (`autoFire` with a rate leads into a gust). */
  windReads: number
  /** Charge the Jelly (#1374): how many of the shootable jellyfish are charged now. */
  chargedJellies: number
  /** Lava golems on screen that fire imps have fed (#1611). */
  fedGolems: number
  /** The encore (#2686): its prizes up now, null while none is on. */
  encore: number | null
  /** Flash Freeze this run (#1381): statues left, shattered and the player mode's shots ice stopped; all 0 on any other level. */
  /** `stone`: pests the Medusa's gaze holds now (#1892), their shatters in `shatters`. */
  freeze: { statues: number; shatters: number; blocked: number; stone: number }
}

/** A boss weak point's sight: `retracted` (shut for now, `BossFrame.retract`), `unregistered` (exposed, yet no live collision target: never registered, or its part unmounted). */
export type BossPartVerdict = SightVerdict | 'retracted' | 'unregistered'

export interface E2EBossSight {
  phase: number
  parts: { id: string; hp: number; verdict: BossPartVerdict }[]
}

const NO_SIGHT: E2ESight = { levelTime: 0, shootable: 0, occluded: 0, tiny: 0, ids: [], bossStage: 'none', bossFramed: false, bossAboard: null, bossCrown: null, byType: {}, pxByType: {}, bunch: 0, boss: null, goldenTarget: null, barker: null, wind: 0, windReads: 0, chargedJellies: 0, fedGolems: 0, encore: null, freeze: { statues: 0, shatters: 0, blocked: 0, stone: 0 } }

/** The call the game pays on (the store's level timer, as `Balloon` scores it) and its shootable balloons. */
function barkerSight(shootable: readonly string[]): E2ESight['barker'] {
  const { barkerCalls: calls, timeRemaining } = useGameStore.getState()
  const i = calls ? callIndexAt(calls, RUN_SECONDS - timeRemaining) : -1
  if (!calls || i < 0) return null
  const colour = calls[i].colour
  const called = shootable.filter((id) => { const e = enemyRegistry.get(id); return e?.type === 'balloon' && e.colour === colour }).length
  return { colour: BALLOON_COLOR_NAMES[colour], called }
}

/**
 * The sea's surface, for a rider under it (#1747: the Kraken's pads up on the surface counted shootable through it): its
 * underside is drawn near opaque, so nothing above it reads from the deep. Things just under it still read from above.
 */
const SEA_SURFACE = new THREE.Mesh(new THREE.PlaneGeometry(1e5, 1e5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
SEA_SURFACE.position.y = WATER_Y
SEA_SURFACE.updateMatrixWorld()
const _eye = new THREE.Vector3()

/** `sightOccluders`, with the sea's surface while the rider is under it on a level with a sea. */
export function occludersFor(scene: THREE.Object3D, cam: THREE.Camera): SightOccluders {
  const own = new Set<THREE.Object3D>(e2eFreeze.standing)
  for (const { object } of enemyRegistry.values()) own.add(object)
  const { handle } = e2eBoss
  const { enemy, boss, setPiece } = sightOccluders(scene, cam, own, handle ? [handle.body, ...handle.parts.values()] : [])
  const { currentLevel } = useGameStore.getState()
  const sea = currentLevel ? getLevelConfig(currentLevel)?.environment?.hasWater : false
  if (!sea || cam.getWorldPosition(_eye).y >= WATER_Y) return { enemy, boss, setPiece }
  return { enemy: [...enemy, SEA_SURFACE], boss: [...boss, SEA_SURFACE], setPiece: [...setPiece, SEA_SURFACE] }
}

/** Enemies wearing the Medusa's stone this moment (#1892). */
function stonePests(): number {
  let n = 0
  for (const { object } of enemyRegistry.values()) if (object.getObjectByProperty('material', ENEMY_STONE_MAT)) n++
  return n
}

export function readSight(): E2ESight {
  const cam = probe.camera
  const scene = probe.scene
  if (!cam || !scene) return { ...NO_SIGHT, levelTime: e2eLevelTime, bossStage: e2eBoss.stage, bossAboard: e2eBoss.aboard, bossCrown: e2eBoss.crown }
  const targets = getCollisionTargets().filter((t) => isLive(t) || isSetPieceTarget(t)).map(sightTarget)
  const golden = getCollisionTargets().find(isBonus)
  const occluders = occludersFor(scene, cam)
  const counts = countSight(targets, cam, occluders)
  const bossFramed = e2eBoss.stage === 'active' && counts.ids.some((id) => isBossId(id))
  const byType: Record<string, number> = {}
  const pxByType: Record<string, number[]> = {}
  const fov = cam instanceof THREE.PerspectiveCamera ? cam.fov : REFERENCE_FOV_DEG
  for (const t of targets) {
    const type = counts.ids.includes(t.id) ? enemyRegistry.get(t.id)?.type : undefined
    if (!type) continue
    byType[type] = (byType[type] ?? 0) + 1
    ;(pxByType[type] ??= []).push(Math.round(projectedPx(t.size, t.position.distanceTo(cam.position), window.innerHeight, fov)))
  }
  for (const px of Object.values(pxByType)) px.sort((a, b) => a - b)
  return {
    ...counts, levelTime: e2eLevelTime, bossStage: e2eBoss.stage, bossFramed, bossAboard: e2eBoss.aboard, bossCrown: e2eBoss.crown, byType, pxByType, bunch: bunching(targets, counts.ids, cam),
    boss: bossSight(targets, cam, occluders),
    goldenTarget: golden ? judgeTarget(sightTarget(golden), cam, occluders) : null,
    barker: barkerSight(counts.ids),
    wind: windNow(),
    windReads: modelPlayer.windReads,
    chargedJellies: counts.ids.filter((id) => e2eJellies.charge.has(id)).length,
    fedGolems: counts.ids.filter((id) => e2eGolemFeeds.has(id)).length,
    encore: e2eEncore.up,
    freeze: { statues: e2eFreeze.statues, shatters: e2eFreeze.shatters, blocked: e2eFreeze.blocked, stone: stonePests() },
  }
}

function sightTarget(t: CollisionTarget): SightTarget {
  const radius = Math.sqrt(t.radiusSq)
  const enemy = enemyRegistry.get(t.id)
  const type = enemy?.type
  const body = enemy ? drawnCentre(enemy.object, new THREE.Vector3()) : null
  return {
    id: t.id,
    kind: isBossId(t.id) ? 'boss' : enemy ? 'enemy' : 'setPiece',
    position: t.getPosition().clone(),
    // A drawn-small enemy (`EnemyProps.scale`, #1369; Small Game, #2566) at the size its group has now; `radius` is already its hit radius.
    size: type && type !== 'bonus' && ENEMY_SILHOUETTE[type] !== undefined ? ENEMY_SILHOUETTE[type] * (enemy.scale === 1 ? 1 : enemy.object.scale.x) : 2 * radius,
    radius,
    ...(body ? { body } : {}),
  }
}

/** The phase's weak points left standing and each one's verdict, so a fight that stalls names why (#1273). */
function bossSight(targets: readonly SightTarget[], cam: THREE.Camera, occluders: SightOccluders): E2EBossSight | null {
  const handle = e2eBoss.handle
  if (e2eBoss.stage !== 'active' || !handle) return null
  const state = handle.state()
  const phase = currentPhase(state)
  const parts: E2EBossSight['parts'] = []
  state.spec.weakPoints.forEach((w, i) => {
    const hp = state.hp[i]
    if (w.phase !== phase || hp <= 0) return
    const target = targets.find((t) => isBossId(t.id) && t.id.endsWith(`:${w.id}`))
    const verdict: BossPartVerdict = state.retracted.has(w.id) ? 'retracted' : target ? judgeTarget(target, cam, occluders) : 'unregistered'
    parts.push({ id: w.id, hp, verdict })
  })
  return { phase, parts }
}

/**
 * The most shootable enemies (boss weak points and props apart) inside one aim-assist circle (#1058): `TOUCH_ASSIST_RADIUS_PX` of a
 * `REFERENCE_VIEWPORT_H` tall view, like `MIN_ENEMY_PX`, so the review's 960×540 and the smoke's 1280×720 measure alike.
 */
function bunching(targets: readonly SightTarget[], shootable: readonly string[], cam: THREE.Camera): number {
  // It measures enemies: a prop the shot sets off (the sun mirror, a lava bomb, Free the Whale's floats, #1377, #1380) or an encore's prize (#2686) is shootable but no second enemy.
  const props = new Set(getCollisionTargets().filter((t) => t.kind === 'prop' || t.id.startsWith(ENCORE_PRIZE.idPrefix)).map((t) => t.id))
  const ids = new Set(shootable.filter((id) => !isBossId(id) && !props.has(id)))
  const half = REFERENCE_VIEWPORT_H / 2
  const aspect = probe.size.width / probe.size.height
  const points = targets
    .filter((t) => ids.has(t.id))
    .map((t) => {
      _v.copy(t.position).project(cam)
      return { x: _v.x * half * aspect, y: _v.y * half }
    })
  return largestCluster(points, TOUCH_ASSIST_RADIUS_PX)
}

/**
 * A set piece's own target the sight counts as shootable: a prop, or level 8's sluice glyph and shrine masks, level 9's cargo crates, level 1's prize balloons and the encore's prizes (bonus
 * targets, #1527, #2256, #2686). Not every bonus: level 1's High Striker pad and shells drew the model player's hits off the enemies
 * (the pacing step killed 96 of 163, not 105, and read bunching p90 3), nor the hidden golden target.
 */
function isSetPieceTarget(t: CollisionTarget) {
  return t.kind === 'prop' || t.id === SLUICE_GLYPH_ID || t.id.startsWith(SHRINE_MASK.idPrefix) || t.id.startsWith(CRATE_ID_PREFIX) || t.id.startsWith(BLIMP_PRIZE.idPrefix) || t.id.startsWith(ENCORE_PRIZE.idPrefix)
}

function shootablePoints(n: number): { id: string; x: number; y: number; hitPx: number }[] {
  const cam = probe.camera
  const scene = probe.scene
  if (!cam || !scene) return []
  const occluders = occludersFor(scene, cam)
  const fov = cam instanceof THREE.PerspectiveCamera ? cam.fov : 80
  const found: { id: string; x: number; y: number; hitPx: number; d: number }[] = []
  for (const t of getCollisionTargets()) {
    if (!isLive(t) || isBossId(t.id)) continue
    const target = sightTarget(t)
    if (judgeTarget(target, cam, occluders) !== 'shootable') continue
    const d = target.position.distanceTo(cam.position)
    _v.copy(target.position).project(cam)
    found.push({
      id: t.id,
      x: ((_v.x + 1) / 2) * window.innerWidth,
      y: ((1 - _v.y) / 2) * window.innerHeight,
      hitPx: projectedPx(target.radius, d, window.innerHeight, fov),
      d,
    })
  }
  found.sort((a, b) => a.d - b.d)
  return found.slice(0, n).map(({ id, x, y, hitPx }) => ({ id, x, y, hitPx }))
}

export default defineHook({
  install: () => ({
    sight: readSight,
    shootablePoints,
    mirrors: () => ({ panels: e2eMirrors.shattered.length, shattered: e2eMirrors.shattered.filter(Boolean).length, reflections: e2eMirrors.reflections }),
    shootReflection: () => {
      const reflection = getCollisionTargets().find((t) => t.kind === 'decoy' && isMounted(t))
      if (reflection) processHit(reflection)
      return reflection !== undefined
    },
  }),
})
