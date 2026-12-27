import { BIOME_TYPES, type BiomeType, type BossType, type EnemyType } from '@/types/level'
import { CLIMB } from '@/entities/enemies/climbMotion'
import { WADDLE_RATE } from '@/entities/enemies/billboardBotMotion'
import { RAT_CYCLE } from '@/entities/enemies/ratMotion.hot'
import { DUST_BUNNY_BOUNCE } from '@/entities/enemies/dustBunnyMotion.hot'
import { SNAPJAW } from '@/entities/enemies/snapjawMotion.hot'
import { WYRM_HUNT } from '@/entities/bosses/wyrmMotion.hot'
import { CRAWL, crawlRoute } from '@/entities/enemies/templeSpiderMotion'
import { HOP } from '@/entities/enemies/hopGlideMotion'
import { hopRoute } from '@/entities/enemies/hopRoute'
import { FLASH } from '@/entities/enemies/stormPuffMotion.hot'
import { TELL } from '@/entities/enemies/mantaGlide.hot'
import { LUNGE } from '@/entities/enemies/ghostLanternMotion.hot'
import { PICK } from '@/entities/enemies/minerRace.hot'
import { freeWallSlot } from '@/entities/spawning/enemyPlacement'
import { hashString } from '@/utils/rng'
import { GUST, HANG } from '@/entities/bosses/stormRocMotion.hot'

/**
 * What the enemy turntable (`turntable.html`, `npm run turntable`) shows and how. Pure, so its test runs in Node; the
 * specs are keyed by `EnemyType` and `BossType`, so an enemy or boss with no subject fails `tsc -b`.
 */
/** The worlds' champions (#2648), which `ChampionPose.tsx` draws. */
export type ChampionId = 'balloonGiraffe' | 'sunScarab' | 'anglerfish' | 'thinIceWalrus' | 'golemKing' | 'chalkBagRat' | 'stoneFrog' | 'streetSweeper' | 'weathercock' | 'batMatriarch'
export type SubjectId = EnemyType | ChampionId | 'goldenBalloon' | 'blenderCrow' | BossType

export interface Subject {
  id: SubjectId
  kind: 'enemy' | 'champion' | 'boss'
  /** Turntable yaw (radians) that shows its face to the camera. */
  front: number
  /**
   * Its heading is cleared every frame, so it keeps facing `front`: 'model' is the first group inside the enemy
   * (a random or orbiting heading), 'root' the boss's root (turned towards the rider).
   */
  holdHeading?: 'model' | 'root'
  /** The motion strip: four frames from `from`, `span` game seconds apart in all (one cycle of its main motion). */
  motion: { from: number; span: number }
  /** False when nothing in it moves once its travel is cancelled (the strip's frames are then identical). */
  animated: boolean
  /** Drawn on a patch of climbing wall, `wallGap` behind its origin (default `WALL_STANDOFF`). */
  stage?: 'wall'
  wallGap?: number
}

/** Game seconds of the rest pose on the sheet and the angle strips: every boss has risen, no golden balloon has expired (5 s). */
export const REST_TIME = 2

const cycle = (hz: number) => (2 * Math.PI) / hz
const at = (span: number, from = REST_TIME) => ({ from, span })

type Spec = Omit<Subject, 'id' | 'kind'>

/** The turntable lanternfly's first hop, on its free wall (`Lanternfly.tsx`), from just after take-off to just before landing. */
const FIRST_HOP = (() => {
  const slot = freeWallSlot({ x: 0, y: 0, z: 0 }, HOP.standoff)
  const route = hopRoute(slot, slot.wall, hashString('lanternfly'))
  return { from: HOP.arrive + route.sit[0] + 0.08 * route.hop[0], span: 0.84 * route.hop[0] }
})()

/** The turntable temple spider's first dash, on its free wall (`TempleSpider.tsx`), from the end of its first pause. */
const FIRST_DASH = (() => {
  const slot = freeWallSlot({ x: 0, y: 0, z: 0 }, CRAWL.standoff)
  const route = crawlRoute(slot, slot.wall, hashString('templeSpider'))
  return { from: CRAWL.drop + route.pause[0], span: route.dash[0] }
})()

const CHAMPION_SUBJECTS: Record<ChampionId, Spec> = {
  balloonGiraffe: { front: 0, motion: at(2.2), animated: true },
  sunScarab: { front: 0, motion: at(2.4), animated: true },
  anglerfish: { front: 0, motion: at(2.4), animated: true },
  chalkBagRat: { front: 0, motion: at(2.4), animated: true },
  streetSweeper: { front: 0, motion: at(2.4), animated: true },
  weathercock: { front: 0, motion: at(2.4), animated: true },
  thinIceWalrus: { front: 0, motion: at(2.4), animated: true },
  golemKing: { front: 0, motion: at(2.6), animated: true },
  stoneFrog: { front: 0, motion: at(2.4), animated: true },
  batMatriarch: { front: 0, motion: at(2.4), animated: true },
}

/** Every enemy the spawner can mount, the golden balloon and the Blender crow (#1040). A `Record`, so a missing one fails `tsc -b`. */
const ENEMY_SUBJECTS: Record<EnemyType | 'goldenBalloon' | 'blenderCrow', Spec> = {
  balloon: { front: 0, motion: at(cycle(1.3)), animated: true },
  balloonAnimal: { front: 0, holdHeading: 'model', motion: at(cycle(1.4)), animated: true },
  goldenBalloon: { front: 0, motion: at(2), animated: true },
  crow: { front: 0, holdHeading: 'model', motion: at(cycle(6.25)), animated: true },
  blenderCrow: { front: 0, holdHeading: 'model', motion: at(cycle(6.25)), animated: true },
  toucan: { front: 0, holdHeading: 'model', motion: at(cycle(6.25)), animated: true },
  snapjaw: { front: 0, holdHeading: 'model', motion: at(SNAPJAW.cycle), animated: true },
  skua: { front: 0, holdHeading: 'model', motion: at(cycle(6.25)), animated: true },
  scorpion: { front: 0, holdHeading: 'model', motion: at(cycle(2.5)), animated: true },
  shark: { front: 0, motion: at(cycle(4.5)), animated: true },
  jellyfish: { front: 0, motion: at(cycle(1.2)), animated: true },
  flyingFish: { front: 0, holdHeading: 'model', motion: at(1.5), animated: true },
  snowman: { front: 0, motion: at(cycle(3)), animated: true },
  snowmanScout: { front: 0, motion: at(cycle(3.5)), animated: true },
  snowmanBrute: { front: 0, motion: at(cycle(3)), animated: true },
  // These three turn to the rider: their heading is cleared so the angle strip goes round them.
  emberWisp: { front: 0, holdHeading: 'model', motion: at(cycle(1.3)), animated: true },
  lavaGolem: { front: 0, holdHeading: 'model', motion: at(cycle(2.2)), animated: true },
  fireImp: { front: 0, holdHeading: 'model', motion: at(1 / 1.8), animated: true },
  infernalDrake: { front: 0, holdHeading: 'model', motion: at(cycle(3)), animated: true },
  // Its face is to the wall: `front` shows what the rider sees, its back. The strip is two moves, left hand then right.
  climber: { front: 0, motion: at(2 * (CLIMB.reach + CLIMB.pull + CLIMB.rest)), animated: true, stage: 'wall' },
  // One dash and the stop after it: dart, stop dead, nose twitching.
  rat: { front: 0, holdHeading: 'model', motion: at(RAT_CYCLE), animated: true },
  dustBunny: { front: 0, holdHeading: 'model', motion: at(DUST_BUNNY_BOUNCE), animated: true },
  // Folded at rest on its wall; the strip is its first hop (after REST_TIME): wings opening red, open, folding.
  lanternfly: { front: 0, motion: at(FIRST_HOP.span, FIRST_HOP.from), animated: true, stage: 'wall', wallGap: HOP.standoff },
  // Sat on its wall at rest; the strip is its first dash, scuttling.
  templeSpider: { front: 0, motion: at(FIRST_DASH.span, FIRST_DASH.from), animated: true, stage: 'wall', wallGap: CRAWL.standoff },
  // Turns to the rider; the strip is one figure-eight (HoverDrone.tsx's FIGURE_EIGHT_RATE).
  hoverDrone: { front: 0, holdHeading: 'model', motion: at(cycle(0.9)), animated: true },
  // Turns to the rider; the strip is one waddle, a step to each foot (BillboardBot.tsx's WADDLE_RATE).
  billboardBot: { front: 0, holdHeading: 'model', motion: at(cycle(WADDLE_RATE)), animated: true },
  // Turns to the rider; the strip is one bob over its street spot.
  repairDrone: { front: 0, holdHeading: 'model', motion: at(cycle(1.8)), animated: true },
  kiteRaider: { front: 0, holdHeading: 'model', motion: at(cycle(0.8)), animated: true },
  bat: { front: 0, holdHeading: 'model', motion: at(cycle(15)), animated: true },
  // Turns to the rider; the strip is one flash period (stormPuffMotion.hot.ts FLASH), its bolt cracking out.
  stormPuff: { front: 0, holdHeading: 'model', motion: at(FLASH.period), animated: true },
  // Its heading is held; the strip is one tell period (mantaGlide.hot.ts TELL): wings beating, then rearing, belly up.
  skyManta: { front: 0, holdHeading: 'model', motion: at(TELL.period), animated: true },
  // Turns to the rider; the strip is one lunge cycle (ghostLanternMotion.hot.ts LUNGE), its flame flickering and flaring.
  ghostLantern: { front: 0, holdHeading: 'model', motion: at(LUNGE.period), animated: true },
  // Turns to the rider, its cart side-on; off a ride the strip is one raise and swing of its pick (minerRace.hot.ts PICK).
  skeletonMiner: { front: 0, holdHeading: 'model', motion: at(PICK.cycle), animated: true },
}

/** Every boss. A `Record`, so a missing one fails `tsc -b`. */
const BOSS_SUBJECTS: Record<BossType, Spec> = {
  // Its nose points along +x.
  goldenBlimp: { front: Math.PI / 2, motion: at(cycle(1.7)), animated: true },
  // From just before the first tentacle's slam (2.4 s) through its strike and hold.
  kraken: { front: 0, motion: at(1.6, 2.3), animated: true },
  // Through its first lunge (2.2 s): wound up, struck, recovering.
  giantScorpion: { front: 0, holdHeading: 'root', motion: at(2, 2.3), animated: true },
  // Its opening throw; the strip is its first leap, over the rails (2.3–3.2 s, #2414).
  yeti: { front: 0, holdHeading: 'root', motion: at(1.2, 2.8), animated: true },
  // Its first beat (2.4 s): the two pounds on its chest, then the plates parted on the heart.
  magmaTitan: { front: 0, holdHeading: 'root', motion: at(1.2, 2.4), animated: true },
  // Risen with her first four snakes out; the strip is one strike cycle of theirs, taking turns.
  medusa: { front: 0, holdHeading: 'root', motion: at(3), animated: true },
  // Nose to the camera, held from its three-quarter turn; the strip is one bob of its hover, rotors turning.
  helicopter: { front: 0, holdHeading: 'root', motion: at(cycle(1.1)), animated: true },
  // Beak to the camera, hanging (a lantern lit) after its rise; the strip is its first gust, lanterns shut.
  stormRoc: { front: 0, holdHeading: 'root', motion: at(GUST[1][0], HANG[1][0]), animated: true },
  // Risen, glyphs open; the strip is its first slam (3.6 s): fists raised, smashed down, the glyphs opening again.
  templeGuardian: { front: 0, holdHeading: 'root', motion: at(1.4, 3.4), animated: true },
  // Risen, crystals open, its body arcing in from the side; the strip is its first hunt: rearing, striking, biting, back.
  mineWyrm: { front: 0, holdHeading: 'root', motion: at(WYRM_HUNT.first + WYRM_HUNT.idleS, WYRM_HUNT.tellS + WYRM_HUNT.lungeS + WYRM_HUNT.holdS + WYRM_HUNT.backS), animated: true },
}

const subjectsOf = <K extends SubjectId>(kind: Subject['kind'], specs: Record<K, Spec>): Subject[] =>
  (Object.entries(specs) as [K, Spec][]).map(([id, spec]) => ({ id, kind, ...spec }))

export const SUBJECTS: readonly Subject[] = [...subjectsOf('enemy', ENEMY_SUBJECTS), ...subjectsOf('champion', CHAMPION_SUBJECTS), ...subjectsOf('boss', BOSS_SUBJECTS)]

export const subjectById = (id: string): Subject | undefined => SUBJECTS.find((s) => s.id === id)

/** Turned from `front`, in the order the angle strip shows them. */
export const ANGLES: readonly { label: string; yaw: number }[] = [
  { label: 'front', yaw: 0 },
  { label: 'side', yaw: Math.PI / 2 },
  { label: 'back', yaw: Math.PI },
  { label: '3/4', yaw: Math.PI / 4 },
]

const THREE_QUARTER = ANGLES[3].yaw

export type Board =
  | { kind: 'sheet'; yaw: number }
  | { kind: 'angles'; id: SubjectId }
  | { kind: 'motion'; id: SubjectId }

export interface Cell {
  subject: Subject
  /** What the cell is: its angle or game time. */
  caption: string
  /** Turntable yaw, `front` included. */
  yaw: number
  /** Game seconds; a board's cells are in non-decreasing time order. */
  time: number
}

export const MOTION_FRAMES = 4

export function boardCells(board: Board): Cell[] {
  if (board.kind === 'sheet') {
    return SUBJECTS.map((subject) => ({ subject, caption: subject.kind, yaw: subject.front + board.yaw, time: REST_TIME }))
  }
  const subject = subjectById(board.id)
  if (!subject) throw new Error(`unknown turntable subject: ${board.id}`)
  if (board.kind === 'angles') {
    return ANGLES.map((a) => ({ subject, caption: a.label, yaw: subject.front + a.yaw, time: REST_TIME }))
  }
  return Array.from({ length: MOTION_FRAMES }, (_, k) => {
    const time = subject.motion.from + (subject.motion.span * k) / MOTION_FRAMES
    return { subject, caption: `t = ${time.toFixed(2)} s`, yaw: subject.front + THREE_QUARTER, time }
  })
}

export const boardName = (board: Board): string => (board.kind === 'sheet' ? 'sheet' : `${board.id}-${board.kind}`)

/** Page layout in CSS pixels: the script sizes the browser window to `boardSize`. */
export const LAYOUT = { pad: 16, gap: 12, header: 40, label: 26 } as const

/** Cells per row and a cell's square side in CSS pixels. */
export function boardGrid(board: Board): { columns: number; cellPx: number } {
  return board.kind === 'sheet' ? { columns: 6, cellPx: 300 } : { columns: 4, cellPx: 400 }
}

export function boardSize(board: Board): { width: number; height: number } {
  const { columns, cellPx } = boardGrid(board)
  const rows = Math.ceil(boardCells(board).length / columns)
  const { pad, gap, header, label } = LAYOUT
  return {
    width: 2 * pad + columns * cellPx + (columns - 1) * gap,
    height: 2 * pad + header + rows * (label + cellPx) + (rows - 1) * gap,
  }
}

export interface TurntableQuery {
  board: Board
  /** Light it with this biome's atmosphere instead of the studio. */
  biome: BiomeType | null
}

/** `?enemy=<id>` (its angle strip; `&animate=1` its motion strip), else the sheet turned `?yaw=` radians from 3/4; `?biome=<id>`. */
export function parseQuery(search: string): TurntableQuery {
  const q = new URLSearchParams(search)
  const id = q.get('enemy')
  const biomeParam = q.get('biome')
  const biome = BIOME_TYPES.find((b) => b === biomeParam) ?? null
  const subject = id ? subjectById(id) : undefined
  if (subject) return { board: { kind: q.get('animate') === '1' ? 'motion' : 'angles', id: subject.id }, biome }
  const yaw = Number(q.get('yaw'))
  return { board: { kind: 'sheet', yaw: q.has('yaw') && Number.isFinite(yaw) ? yaw : THREE_QUARTER }, biome }
}
