import { SCORE_VALUES } from '@/levels/scoring'
import type { BossType } from '@/types/level'
import type { BossSpec, WeakPointSpec } from './bossModel'
import { GUARDIAN_BODY, KRAKEN_HEAD, KRAKEN_TENTACLE, MEDUSA_SIZE, SCORPION_TAIL, SNAKE_SLOTS, TITAN_BODY, YETI_BODY } from './bossBodies'

/** A weak point its boss places every frame, so it needs no offset. */
const ON_ITS_PART: WeakPointSpec['offset'] = [0, 0, 0]

/** Local frame: +x = nose; the root sits near the middle of hull + tow chain. */
export const BLIMP_LAYOUT = {
  hullX: 250,
  hullRx: 220,
  hullR: 68,
  gondolaY: -96,
  balloonScale: 1.8,
  /** [x, y] of each towed balloon. */
  balloons: [
    [-60, -20],
    [-195, -50],
    [-330, -80],
    [-465, -110],
    [-600, -140],
  ] as const,
  /** [x, y] of each gas cell bulging under the hull (#1426), either side of the gondola. */
  cells: [
    [140, -60],
    [360, -60],
  ] as const,
} as const

/**
 * The envelope's radius at local x: a blunt nose and a long taper to a pointed tail, never wider than `hullR`.
 * 0 off the ends.
 */
export function blimpHullRadius(x: number): number {
  const { hullX, hullRx, hullR } = BLIMP_LAYOUT
  const u = (x - hullX) / hullRx
  return hullR * Math.max(0, 1 - u * u) ** (u >= 0 ? 0.5 : 0.75)
}

/** 5× a balloon, like EnemySpawner's bonus golden balloons. */
const GOLDEN_BALLOON_SCORE = SCORE_VALUES.balloon * 5

/**
 * The Golden Blimp wears out part by part (#3358), so a hit a second brings him down at ~57 s, his fall still under the boss bar:
 * his balloons first, then a hit breaks his gondola or tail cell, and last his nose cell, the one three hits a second
 * are still on at 54 s. They are done with each part before its seconds come.
 */
const BALLOON_WORN = { lastS: 9, harm: 2 } as const
const HULL_WORN = { lastS: 6, harm: 8 } as const
export const LAST_CELL_WORN = { lastS: 5, harm: 8 } as const

const blimpBalloons: WeakPointSpec[] = BLIMP_LAYOUT.balloons.map(([x, y], i) => ({
  id: `balloon-${i}`,
  radius: 62,
  offset: [x, y, 0],
  hp: 3,
  score: GOLDEN_BALLOON_SCORE,
  phase: 0,
  worn: BALLOON_WORN,
}))

/** Phase 1 with the gondola: shown only once the blimp has the car on its cable, over the tow (`GoldenBlimp.tsx`). */
const blimpCells: WeakPointSpec[] = BLIMP_LAYOUT.cells.map(([x, y], i) => ({
  id: `cell-${i}`,
  radius: 45,
  offset: [x, y, 0],
  // The tail's holds longer: it hangs in the view through the set-down's swing (#2359). With the gondola's 3 and the balloons its
  // crew lob, the default player beats it as the tow ends, and the run ends within its budget of the kill.
  hp: i ? 5 : 8,
  // Like the gondola: the fight's points are its balloons and reward, so `maxScore` stays as it was.
  score: 0,
  phase: 1,
  worn: i ? LAST_CELL_WORN : HULL_WORN,
}))

export const GOLDEN_BLIMP: BossSpec = {
  name: 'The Golden Blimp',
  tell: { seconds: 2, label: 'The Golden Blimp!' },
  reward: 400,
  weakPoints: [
    ...blimpBalloons,
    ...blimpCells,
    { id: 'gondola', radius: 60, offset: [BLIMP_LAYOUT.hullX, BLIMP_LAYOUT.gondolaY, 0], hp: 3, score: 0, phase: 1, glances: true, worn: HULL_WORN },
  ],
}

const krakenPads: WeakPointSpec[] = Array.from({ length: KRAKEN_TENTACLE.count }, (_, i) => ({
  id: `pad-${i}`,
  radius: 40,
  offset: ON_ITS_PART,
  hp: 4,
  score: 60,
  phase: 0,
}))

/**
 * The pads first (each shut while its arm slams, `padShut`, #1059), then the eye. Hp for a fight of 12 s or more at the pacing
 * step's `PLAYER_HITS_PER_SECOND`, and an eye that falls before it leaves the view, ~54 s and ~51 s on a phone (#2442), with the jellies in his grip taking a share of the shots (#2514). Its fall ends the run (#2073): waiting for the last sea creatures left the run ending 4 s
 * after it, over level3's `afterBossSecondsMax`.
 */
export const KRAKEN: BossSpec = {
  name: 'The Kraken',
  tell: { seconds: 2, label: 'The Kraken Rises!' },
  reward: 400,
  weakPoints: [...krakenPads, { id: 'eye', radius: KRAKEN_HEAD.eyeRadius, offset: ON_ITS_PART, hp: 5, score: 0, phase: 1 }],
  endsRun: true,
}

/** Placed every frame on its arm or along the tail (GiantScorpion.tsx), so no offset. */
const scorpionTail: WeakPointSpec[] = Array.from({ length: SCORPION_TAIL.segments }, (_, i) => ({
  id: `tail-${i}`,
  radius: 58,
  offset: ON_ITS_PART,
  hp: 1,
  score: 40,
  phase: 0,
}))

/** Claws 7 (#2354) and the stinger 9 (#1365, #2335), each open only in its moment of the strike (`scorpionShut`): the claws and tail hold the slalom, the stinger only the sinkhole beside the final lift (#2322), or its second opening (#2335). The run ends on its fall (#2012). */
const scorpionClaw = (id: string): WeakPointSpec => ({ id, radius: 80, offset: ON_ITS_PART, hp: 7, score: 60, phase: 0 })

export const GIANT_SCORPION: BossSpec = {
  name: 'The Giant Scorpion',
  // Boosts the desert dust (`particlePresets.ts`).
  tell: { seconds: 2.5, label: 'Something Stirs Beneath!', event: 'scorpion:burrow' },
  reward: 400,
  weakPoints: [
    scorpionClaw('claw-l'),
    scorpionClaw('claw-r'),
    ...scorpionTail,
    { id: 'stinger', radius: 62, offset: ON_ITS_PART, hp: 9, score: 0, phase: 1, glances: true },
  ],
  endsRun: true,
}

/** Placed every frame at the ends of its arms (Yeti.tsx); the chest on its body. Fists 8 and chest 13 (#2414): most of the fight's hits land aboard the train, so its stand there reads (2.5 s and more to the default player's 3 a second), and all 29 stay inside the boss step's 20 s at 2 a second. A hit point is 0.5 s to one and 0.3 s to the other. */
const yetiFist = (id: string): WeakPointSpec => ({ id, radius: 85, offset: ON_ITS_PART, hp: 8, score: 60, phase: 0 })

/**
 * Snowballs: a 20-point kill each; ~11 fit in its 20 s fight, the cap is what the server allows. Shot down it is "Dodged!";
 * unshot it splats over the view and, from the second one let by, breaks the combo (`yetiSnowball.ts`, #2261; not while his slab is up, #3084), as a brute's thrown snowman does (#1746).
 */
export const YETI_SNOWBALL = { score: 20, max: 16 } as const

export const YETI: BossSpec = {
  name: 'The Yeti',
  /** The aurora flares to 2.2x (its roar is 2.6x, Yeti.tsx). The event is arctic/aurora.ts `AURORA_INTENSITY_EVENT`, spelled out so this pure module doesn't pull in the aurora's shaders (yetiMotion.test.ts pins it). */
  tell: { seconds: 2.5, label: 'A Roar From The Ridge!', event: 'aurora:intensity', eventArg: 2.2 },
  reward: 400,
  weakPoints: [
    yetiFist('fist-l'),
    yetiFist('fist-r'),
    { id: 'chest', radius: 95, offset: [...YETI_BODY.chest], hp: 11, score: 0, phase: 1 },
  ],
  projectiles: { score: YETI_SNOWBALL.score, max: YETI_SNOWBALL.max },
  arriveOnRide: true,
}

/**
 * The Magma Titan and the Helicopter wear out too (#3365), so a hit a second beats each at ~57 s: what is left of the first
 * phase from 51 s, the crown or the hub from 55 s. The ride review's three hits a second have beaten both by 54 s; the pacing step's slower player meets the Titan's.
 */
const FIRST_PHASE_WORN = { lastS: 9, harm: 4 } as const
const LAST_PHASE_WORN = { lastS: 5, harm: 6 } as const

const titanVent = (id: string, side: 1 | -1): WeakPointSpec => {
  const [x, y, z] = TITAN_BODY.vent
  return { id, radius: 105, offset: [side * x, y, z], hp: 4, score: 60, phase: 0, worn: FIRST_PHASE_WORN }
}

/**
 * The vents and the heart first, then the crown: the heart open only on the beat and the vents shut while it is (`titanShut`,
 * #1059); one vent outlasts the first beat, so something is open from the first beat on; the plunge between beats (#2511) costs a player at 2 hits a second about the hits a fifth hit on each vent would.
 * Then the surge (#1389, `titanSurge.hot.ts`): it rides a wall of lava after the backwards car with the crown always open,
 * and the run ends on its fall. The crown's hp holds the fight to about 13 s at the pacing step's
 * `PLAYER_HITS_PER_SECOND` (the ride review wants 12 or more) with some hits spent on his embers (#2423), so it falls at ~53 s, before the backwards stretch ends, and
 * the boss step's slower player (2 hits a second, 3 s to settle, 2 for the dive and the crest) clears it inside its 20 s (#1781).
 */
export const MAGMA_TITAN: BossSpec = {
  name: 'The Magma Titan',
  // The volcano is already erupting (#1379): the tell is the lake heaving where it climbs out (`MagmaTitan.tsx`).
  tell: { seconds: 3, label: 'The Lake Heaves!' },
  reward: 500,
  weakPoints: [
    titanVent('vent-l', 1),
    titanVent('vent-r', -1),
    { id: 'heart', radius: 115, offset: [...TITAN_BODY.heart], hp: 4, score: 60, phase: 0, worn: FIRST_PHASE_WORN },
    { id: 'crown', radius: 120, offset: [...TITAN_BODY.crown], hp: 10, score: 0, phase: 1, worn: LAST_PHASE_WORN },
  ],
  endsRun: true,
}

/** The Medusa wears out stage by stage (#3366), each from a second by which three hits a second are done with it; a slower rider has `MEDUSA_TIRES` too. */
const SIDE_SNAKE_WORN = { lastS: 9, harm: 2 } as const
const STARE_SNAKE_WORN = { lastS: 5, harm: 3 } as const
const CROWN_SNAKE_WORN = { lastS: 4, harm: 4 } as const

/**
 * One weak point per `SNAKE_SLOTS` slot, in its order (Medusa.tsx lays them by index and places each at its snake's
 * head): only snakes are ever targets, never her face (#1752). Hp for a fight the smoke's boss step clears inside its
 * 20 s at 2 hits a second (#452); the stare's and crown's few hits because a player lands one per target per shot (#2046).
 * Her fall ends the run (#2032).
 */
export const MEDUSA: BossSpec = {
  name: 'Medusa',
  tell: { seconds: 2.5, label: 'The Starr Awakens!' },
  reward: 500,
  weakPoints: SNAKE_SLOTS.map((s, i): WeakPointSpec =>
    s.phase === 3
      ? { id: 'crown', radius: 58 * MEDUSA_SIZE, offset: ON_ITS_PART, hp: 4, score: 0, phase: 3, worn: CROWN_SNAKE_WORN }
      : s.phase === 2
        ? { id: `stare-${s.root[0] > 0 ? 'l' : 'r'}`, radius: 46 * MEDUSA_SIZE, offset: ON_ITS_PART, hp: 3, score: 0, phase: 2, worn: STARE_SNAKE_WORN }
        : { id: `snake-${i}`, radius: 42 * MEDUSA_SIZE, offset: ON_ITS_PART, hp: 2, score: 50, phase: s.phase, worn: SIDE_SNAKE_WORN },
  ),
  endsRun: true,
}

/** Local frame: +z = nose, +y up; the root is the cabin's centre. */
export const HELI_LAYOUT = {
  searchlight: [0, -40, 72],
  tailRotor: [18, 22, -238],
  hub: [0, 62, 0],
  rotorRadius: 150,
  rotorY: 70,
} as const

/**
 * The searchlight and the tail rotor first, in the canyon; then the main rotor's hub brings it down, fought up the climb
 * and round the rooftop circuit (#1408): its hp and its hub's lunges (`HUB_LUNGE`) keep it up into the circuit at the pacing
 * step's hit rate, and its fall ends the run (#1720), whatever escorts are still up. The searchlight's 9 hp (#2900) keep
 * its beam over the blacked-out street until the hub's hits bring the lights back. The hub's 12: the pacing step
 * lands one hit a 0.5 s step on it, open 2.5 s of each 3.1, so by that arithmetic it falls at ~52 s of the 60 (the ride review at `--hits 2` measures 56 s, with the escorts in the way); at 30 the timer ended the run first.
 */
export const HELICOPTER: BossSpec = {
  name: 'The Helicopter',
  tell: { seconds: 2.5, label: 'Searchlight Incoming!' },
  reward: 400,
  weakPoints: [
    { id: 'searchlight', radius: 36, offset: [...HELI_LAYOUT.searchlight], hp: 9, score: 60, phase: 0, worn: FIRST_PHASE_WORN },
    { id: 'tail-rotor', radius: 42, offset: [...HELI_LAYOUT.tailRotor], hp: 3, score: 60, phase: 0, worn: FIRST_PHASE_WORN },
    { id: 'hub', radius: 40, offset: [...HELI_LAYOUT.hub], hp: 12, score: 0, phase: 1, worn: LAST_PHASE_WORN },
  ],
  endsRun: true,
}

/**
 * The Kite Fortress's layout (#1755; it keeps the Storm Roc's `ROC_` names). Local frame: +z faces the rider, +y up; the
 * root is the middle of its central cell, a wing sail hinged at each side of it.
 */
export const ROC_LAYOUT = {
  /** The right wing sail's hinge; the left mirrors it. */
  shoulder: [130, 0, 0],
  /** The top of the right wing's outer cell, in the wing's own frame from the hinge: where its arcs strike from. */
  wingTip: [500, 130, 0],
  /** A storm lantern, hung in front of the gap between its wing sail's two tiers. */
  wingGem: [236, 0, 34],
  /** The storm core, caged in the open middle of its central cell. */
  chestGem: [0, 0, 40],
} as const

/** Ball lightning: a 20-point kill each, one every `ROC_THROW.every` s and three as its lanterns shut; `max` is what the server allows. */
export const ROC_BOLT = { score: 20, max: 14, radius: 60 } as const

/**
 * Sky Harbour's finale (#1174, the Kite Fortress since #1755): the two storm lanterns on its wing sails, then its storm
 * core. The lanterns are lit one at a time, shut in the gusts that throw it wide (`flyManoeuvre`, #2361). Hp for a fight of
 * ~12 s at the pacing step's `PLAYER_HITS_PER_SECOND`, done before the run's 60 s at 2 hits a second (#2105): a lantern
 * lasts long enough to see the swoop that brings it, and the core the climb, the stall and the hang.
 */
export const STORM_ROC: BossSpec = {
  name: 'The Kite Fortress',
  tell: { seconds: 2.5, label: 'Thunder Below!' },
  reward: 400,
  weakPoints: [
    { id: 'wing-gem-r', radius: 55, offset: [...ROC_LAYOUT.wingGem], hp: 4, score: 60, phase: 0 },
    { id: 'wing-gem-l', radius: 55, offset: [-ROC_LAYOUT.wingGem[0], ROC_LAYOUT.wingGem[1], ROC_LAYOUT.wingGem[2]], hp: 4, score: 60, phase: 0 },
    { id: 'chest-gem', radius: 65, offset: [...ROC_LAYOUT.chestGem], hp: 11, score: 0, phase: 1 },
  ],
  projectiles: { score: ROC_BOLT.score, max: ROC_BOLT.max },
  endsRun: true,
}

const guardianGlyph = (id: string, at: readonly [number, number, number], side: 1 | -1, radius: number, hp: number, phase: number, score = 60): WeakPointSpec => ({
  id, radius, offset: [side * at[0], at[1], at[2]], hp, score, phase,
})

/** Rubble it hurls at each slam and stride and sheds head down: a 20-point kill each, like the Yeti's snowballs; the cap is what the server allows. */
export const GUARDIAN_RUBBLE = { score: 20, max: 24, radius: 70 } as const

/**
 * The chest glyphs, then the eyes, each shut while it slams (`guardianShut`, #1059), then the heart in its throat once its head
 * is down across the rails (#1419). The chest falls to four hits, so it wades across the rails (#2507, `GUARDIAN_BANKS`) early in
 * the straight, and the heart to five, for his spiders take the rest (#2728); the 17 in all are a fight of ~11 to 12 s at the pacing step's `PLAYER_HITS_PER_SECOND`, and a 2 hits/s player's
 * eyes break in time for the throat and its heart before it looms.
 * The run ends on its fall (#2004).
 */
export const TEMPLE_GUARDIAN: BossSpec = {
  name: 'The Temple Guardian',
  tell: { seconds: 2.5, label: 'The Temple Wakes!' },
  reward: 500,
  weakPoints: [
    guardianGlyph('chest-l', GUARDIAN_BODY.chestGlyph, 1, 88, 2, 0),
    guardianGlyph('chest-r', GUARDIAN_BODY.chestGlyph, -1, 88, 2, 0),
    guardianGlyph('eye-l', GUARDIAN_BODY.eye, 1, 62, 4, 1),
    guardianGlyph('eye-r', GUARDIAN_BODY.eye, -1, 62, 4, 1),
    guardianGlyph('heart', GUARDIAN_BODY.heart, 1, 30, 5, 2, 0),
  ],
  projectiles: { score: GUARDIAN_RUBBLE.score, max: GUARDIAN_RUBBLE.max },
  endsRun: true,
}

/** Rocks its strikes shake off the cavern roof: a 20-point kill each; the cap is what the server allows. */
export const WYRM_ROCK = { score: 20, max: 16, radius: 60 } as const

const wyrmPart = (id: string, phase: number, hp: number, score = 0): WeakPointSpec => ({ id, radius: id.startsWith('heart') ? 75 : 70, offset: ON_ITS_PART, hp, score, phase })

/**
 * The Mine Wyrm (level 10, #1337): its four back crystals, sunk and shut through each dive (`wyrmMotion.hot.ts`
 * `crystalsShut`, #1059), then the Coil's five beats, a phase each (#2331, `wyrmCoil.hot.ts` `COIL_BEATS`): the heart in its
 * jaws, two back crystals as it lunges across the view, the heart from the other side, two more, the heart from above.
 * The colony's leftovers fill the helix from ~44 s to ~52 s and take every shot of a player who shoots the nearest, so the
 * first crystals break at one hit each, before they come (#2038: at 3 each a 2 hits/s player broke two by 60 s), and the
 * Coil holds the fight's length: 9.5-15 s at the pacing step's `PLAYER_HITS_PER_SECOND` with each beat shut
 * `COIL_LUNGE.openS`, done before the run's 60 s at 2 hits a second too. Its fall ends the run. Its parts are placed every
 * frame along its body (`offset` unused).
 */
export const MINE_WYRM: BossSpec = {
  name: 'The Mine Wyrm',
  tell: { seconds: 2.5, label: 'Something Hears You!' },
  reward: 500,
  weakPoints: [
    ...[0, 1, 2, 3].map((i) => wyrmPart(`crystal-${i}`, 0, 1, 60)),
    wyrmPart('heart-0', 1, 5), wyrmPart('back-0', 2, 2), wyrmPart('back-1', 2, 1),
    wyrmPart('heart-1', 3, 4), wyrmPart('back-2', 4, 2), wyrmPart('back-3', 4, 1),
    wyrmPart('heart', 5, 4),
  ],
  projectiles: { score: WYRM_ROCK.score, max: WYRM_ROCK.max },
  endsRun: true,
}

export const BOSS_SPECS: Record<BossType, BossSpec> = {
  goldenBlimp: GOLDEN_BLIMP,
  kraken: KRAKEN,
  giantScorpion: GIANT_SCORPION,
  yeti: YETI,
  magmaTitan: MAGMA_TITAN,
  medusa: MEDUSA,
  helicopter: HELICOPTER,
  stormRoc: STORM_ROC,
  templeGuardian: TEMPLE_GUARDIAN,
  mineWyrm: MINE_WYRM,
}
