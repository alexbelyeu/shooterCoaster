import type { LevelConfig } from '@/types/level'
import { paceLevel, type PacedWave } from '../pacing'
import { STAR_SHARES, UNCORKED, CHAMPION } from '../scoring'
import { over, withWavesAt } from './shared'

/** Level 5's near ember spirals: at the default 900 ahead, the volcano's flank hid them up the lift (#937); no further to the side than an upright phone sees (#2569). */
const NEAR_EMBERS = { ahead: 300, side: 70, up: 160 }
/** Straight down the track: out of the cone the rider sees only through its exit hole, so anything off to the side is hidden. */
const EXIT_EMBERS = { ahead: 400, side: 0, up: 30 }
/** From the drop tower's top: further than the track's fall and floor turn stay in view, so the line stands across the cone's
 *  floor straight ahead of where the stopped car looks (`formationFrame`'s fallback), not under it (#2174). */
const TOWER_IMPS = { ahead: 1000, side: 0, up: 0 }
/** Level 5's embers up the turn to the turntable: on the rails, where an upright phone looks as the golems and drakes leave its frame (#2358). */
const TURN_EMBERS = { ahead: 500, side: 0, up: 30 }
/** Level 5's last embers: right of the turn to the turntable, in view until the Titan's tell holds the combo (#2258). */
const TELL_EMBERS = { ahead: 1000, side: 400, up: 60 }

/** The Magma Titan's company (#2423), thrown on `TITAN_THROWS`: near embers take hits off him, drakes circle just beyond him so shots still go to his crown. */
const TITAN_EMBERS = { type: 'emberWisp', formation: 'ring', ...over(650, 0, 130, 1.5) } as const
/** Those he throws in the fight: a ring an upright phone shows whole (#2511). */
const THROWN_EMBERS = { ...TITAN_EMBERS, formationSpread: 1, formationOrigin: { ahead: 600, side: 0, up: 130, onLook: true } } as const
const TITAN_DRAKES = { type: 'infernalDrake', count: 2, formation: 'line', formationSpread: 3, formationOrigin: { ahead: 1400, side: 0, up: 450, onLook: true }, releasedBy: 'titan:dive' } as const
/**
 * The lake heaving before he rises (#2470): embers out of its fountains, a ring behind the car, over the track it has ridden, then
 * one either side of that as the turntable turns the car to face them (#2495). Few of those, or the shots at them draw his fight out.
 */
const HEAVE_EMBERS = { ...TITAN_EMBERS, count: 4, releasedBy: 'titan:heave' } as const

export const level5: LevelConfig = {
  id: 'level5',
  name: 'Inferno',
  description: "Pop the volcano's cork, then ride backwards",
  nightDescription: 'The volcano blows rings of blue fire',
  order: 5,
  biome: 'volcanic',
  // 3660 + the Magma Titan's vents, heart and reward (bossSpecs.ts) = 4340, + "Uncorked!" (the volcano's plug, #1379) = 4460, + tricks = 5020, + the champion = 5140
  maxScore: 130 * 12 + 20 * 18 + 24 * 35 + 15 * 60 + 3 * 60 + 500 + 16 * 35 + UNCORKED.score + CHAMPION.score,
  message: 'You conquered the Inferno!',
  nextLevel: 'level6',
  // The ride kit's (#867, `infernoTrack.ts`).
  ...withWavesAt(paceLevel({
    waves: [
      // A wave to each stretch of the storyboard (weights in seconds of the 45 s wave span), so no element rides empty
      // (#937): the tube, up the lift, its top at the volcano's flank, the drop tower, out of the cone, the camelbacks,
      // then the turntable, where what is left stands along the track the car faces once it turns. Spread so no more than two sit
      // in one aim-assist circle (#1059): spirals 3x their formation's spacing (the one inside the ribs 1x), imp and golem
      // lines 4x (the last 3x), the later drakes' `v`s 3x; a column stays single file on the rails, so the exit hole's come as
      // two columns a second or so apart (the tube's is 6 long at 3.5x: closer, the first
      // two seconds are one bunch; wider, its last fly in among the next spiral). The climb's embers fly in the dead dragon's jaws and round the inside of its ribs, its bones hiding what is further out (#2519). Most waves a full
      // group (12 embers, 7 in a line, 9 in a `v`), so each lasts
      // until the next is in view: a player clears about 3 a second, and what it leaves goes (`slipAway.hot.ts`). The base score
      // sat on the challenge ceiling (80% of max on CI, #1254), so points moved from what a player always clears to what it
      // can't: the climb's spirals carry 39 and the Eruption 18 (more than a player clears before they rise),
      // while the last golem lines are 4 each (pacing step: base 70%).
      // The Eruption rises out of the cone over the drop tower, low enough to be seen through the flank's hole, as the last
      // near embers leave the top of the frame on the approach to it (a second sooner than it was, the same spot), and a column
      // runs down the rails into the entry hole between them, the one place the flank leaves in view there, 10 long so the
      // climb's end never runs dry (1.4x apart, or three sit in one aim-assist circle), and only 6 imps after it, or the rider is still shooting them when the plug's seams want shooting (#2325); the imps
      // come as the car stops on the drop tower's top, across the cone's floor straight ahead of it (`ahead` past where the track
      // leaves the view, so they stand where the rider looks, #2174: placed along the track they stood under the car, out of
      // sight, and the hold showed a bare wall for 1.4 s), shot through the hold and the fall; a spiral straight down the
      // track ahead of the exit hole, then a column through it (single file down the rails, the one
      // shape the rider sees in there), coming a second sooner so it is in view as the car turns at the floor, the eruption's embers still flying in (#2174),
      // then the imps out on the plain, a little sooner than they were, as the first golem line is shot (#2174: a second with nothing
      // on the first camelback). From the camelbacks on, each golem line or `v` of drakes is in view before the last
      // is shot, so a 5x chain holds until the Titan's tell holds it (#2258).
      // The tube's own wave is a column too: anything off the rails' line is in the rock.
      { type: 'emberWisp', count: 6, waveLabel: 'Embers Rise!', formation: 'column', formationSpread: 3.5 },
      { type: 'emberWisp', count: 8, formation: 'spiral', formationSpread: 3 },
      { type: 'emberWisp', count: 4, formation: 'column', formationSpread: 4, formationOrigin: EXIT_EMBERS, weight: 2 },
      { type: 'emberWisp', count: 13, formation: 'spiral', formationSpread: 3, weight: 3 },
      { type: 'emberWisp', count: 6, formation: 'spiral', formationOrigin: EXIT_EMBERS, weight: 3 },
      { type: 'emberWisp', count: 14, formation: 'spiral', formationSpread: 3, formationOrigin: NEAR_EMBERS, weight: 2 },
      { type: 'emberWisp', count: 10, formation: 'column', formationSpread: 1.7, weight: 2 },
      { type: 'emberWisp', count: 18, waveLabel: 'Eruption!', releasedBy: UNCORKED.event, formation: 'spiral', ...over(300, 0, 100, 4.5), weight: 3 },
      { type: 'fireImp', count: 6, waveLabel: 'Imps Attack!', formation: 'line', formationSpread: 2, formationOrigin: TOWER_IMPS, weight: 3 },
      { type: 'emberWisp', count: 10, formation: 'spiral', formationSpread: 3, formationOrigin: EXIT_EMBERS },
      { type: 'emberWisp', count: 4, formation: 'column', weight: 0.75 },
      { type: 'emberWisp', count: 4, formation: 'column', weight: 0.75 },
      { type: 'fireImp', count: 7, formation: 'line', formationSpread: 4, weight: 0.5 },
      { type: 'infernalDrake', count: 3, waveLabel: 'Drakes Descend!', formation: 'v' },
      { type: 'lavaGolem', count: 7, waveLabel: 'Golems Awaken!', formation: 'line', formationSpread: 4, weight: 1.8 },
      { type: 'fireImp', count: 7, formation: 'line', formationSpread: 4, weight: 0.8 },
      { type: 'lavaGolem', count: 5, waveLabel: 'Golems Return!', formation: 'line', formationSpread: 4 },
      { type: 'lavaGolem', count: 4, formation: 'line', formationSpread: 4 },
      { type: 'infernalDrake', count: 3, formation: 'v', formationSpread: 3, weight: 1.2 },
      { type: 'lavaGolem', count: 4, formation: 'line', formationSpread: 4, weight: 1.6 },
      { type: 'lavaGolem', count: 4, formation: 'line', formationSpread: 3, weight: 0.7 },
      { type: 'emberWisp', count: 4, formation: 'column', formationOrigin: TURN_EMBERS, weight: 0.3 },
      { type: 'infernalDrake', count: 3, formation: 'v', formationSpread: 3, weight: 0.1 },
      { type: 'emberWisp', count: 6, formation: 'ring', formationSpread: 6, formationOrigin: TELL_EMBERS, weight: 11.8 },
    ],
    boss: 'magmaTitan',
  }), [[37], { ...HEAVE_EMBERS, count: 8 }], ...[350, -350].map((side): [number[], PacedWave] => [[39], { ...HEAVE_EMBERS, count: 2, formationOrigin: { ahead: 600, side, up: 130, onLook: true } }]), [[41], { ...THROWN_EMBERS, count: 4, releasedBy: 'titan:pound' }], [[44], { ...THROWN_EMBERS, count: 5, releasedBy: 'titan:pound' }], [[41], { ...THROWN_EMBERS, count: 2, releasedBy: 'titan:dive' }], [[41], { ...TITAN_DRAKES, releasedBy: 'titan:pound' }], [[41, 48], TITAN_DRAKES]),
  // The crater's lava bombs (#1377), each into the thickest knot of enemies ahead: two up the lift among the ember spirals, six
  // over the plain's golems and drakes, the last landing as the Magma Titan arrives (each flies `LAVA_BOMB.flightS`, 4 s).
  // Two are the drakes' (#1387), the 28 and 29 s bombs (at 27 s its fling broke a phone's chain after the golem king, #2648), each flung short of the rails unless the rider shoots it first, and
  // before the Titan's banner (#2258: the 31 s one landed under it and took the chain into the fight). Not the 26 s bomb
  // (#2174): its drake carried it over the camelbacks, in view half a second behind the nearer golems, and broke every chain.
  // The plug (#1379) on the cone's wall blows to start the eruption; the Overflow (#1386): the lava rises over the plain
  // from 22 s to 40 s, round the rails, after the plug blows.
  mechanics: {
    lavaBombs: { at: [4, 11, 23, 25, 28, 29, 32, 35], caught: [28, 29] },
    volcanoPlug: true,
    champion: true,
    overflow: true,
  },
  starThresholds: STAR_SHARES,
  environment: { treeCount: 60 },
}
