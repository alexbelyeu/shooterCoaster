import type { LevelConfig } from '@/types/level'
import { paceLevel } from '../pacing'
import { ENCORE_POINTS, STAR_SHARES, UNCORKED, CHAMPION } from '../scoring'
import { onLook, over, withWavesAt } from './shared'

/** Straight ahead of where the car looks as they land: in the cone the rider sees little off that line, an upright phone nothing (#2689). */
const coneEmbers = (ahead: number) => ({ type: 'emberWisp', count: 5, formation: 'ring', formationSpread: 0.6, formationOrigin: { ahead, side: 0, up: 30, onLook: true } }) as const
/** From the drop tower's top: further than the track's fall and floor turn stay in view, so the line stands across the cone's
 *  floor straight ahead of where the stopped car looks (`formationFrame`'s fallback), not under it (#2174). */
const TOWER_IMPS = { ahead: 1000, side: 0, up: 0 }
/** Level 5's embers up the turn to the turntable: on the rails, where an upright phone looks as the golems and drakes leave its frame (#2358). */
const TURN_EMBERS = { ahead: 500, side: 0, up: 30 }
/** Level 5's last embers: right of the turn to the turntable, in view until the Titan's tell holds the combo (#2258). */
const TELL_EMBERS = { ahead: 1000, side: 150, up: 60 }

/** The Magma Titan's company (#2423), thrown on `TITAN_THROWS`: near embers take hits off him, drakes circle beyond him so shots still go to his crown. */
const TITAN_EMBERS = { type: 'emberWisp', formation: 'ring', ...over(650, 0, 130, 1.5) } as const
/** Those he throws in the fight: a ring an upright phone shows whole (#2511). */
const THROWN_EMBERS = { ...TITAN_EMBERS, formationSpread: 1, formationOrigin: { ahead: 600, side: 0, up: 130, onLook: true } } as const
/** Lower, his own body hid them for the end of the fight (#2909). */
const TITAN_DRAKES = { type: 'infernalDrake', count: 2, formation: 'line', formationSpread: 3, formationOrigin: { ahead: 1400, side: 0, up: 850, onLook: true } } as const
/**
 * The lake heaving before he rises (#2470): embers out of its fountains, a ring behind the car, over the track it has ridden, then
 * then rings
 * round where the turntable turns the car to (#2495). Few of those, or the shots at them draw his fight out.
 */
const HEAVE_EMBERS = { ...TITAN_EMBERS, releasedBy: 'titan:heave' } as const
/** Placed from where the car faces once turned; one far to its left crosses the view mid-turn (#2909). */
const heaveRing = (count: number, ahead: number, side: number) => ({ ...HEAVE_EMBERS, count, formationOrigin: { ahead, side, up: 130, onLook: true } }) as const
const thrown = (count: number, releasedBy: 'titan:heave' | 'titan:pound' | 'titan:dive') => ({ ...THROWN_EMBERS, count, releasedBy }) as const

/** Beyond the golem king, so the rider's shots go to his bearers first (#3175). */
const PAST_THE_KING = { ahead: 1000, side: 220, up: 0 }
/** Embers over the rails, low enough to show under the dragon's ribs, and on the rider's look: the seconds an upright phone had one target or none (#3175), or a player at four hits a second had shot everything (#3367). */
const embersOver = (count: number, ahead: number, side: number, up: number) => ({ type: 'emberWisp', count, formation: 'ring', ...over(ahead, side, up, 0.6) }) as const
const embersAhead = (count: number, ahead: number, up: number) => onLook('emberWisp', 'ring', 0.6, count, ahead, 0, up)

/** The surge's last company, for a rider still fighting him (#3273): over the wave's crest beyond him, so shots go to his crown first. */
const SURGE_EMBERS = { type: 'emberWisp', count: 4, formation: 'line', formationSpread: 2.6, formationOrigin: { ahead: 900, side: 0, up: 450, onLook: true }, releasedBy: 'titan:dive' } as const

export const level5: LevelConfig = {
  id: 'level5',
  name: 'Inferno',
  description: "Pop the volcano's cork, then ride backwards",
  nightDescription: 'The volcano blows rings of blue fire',
  order: 5,
  biome: 'volcanic',
  // 3542 + the Magma Titan's vents, heart and reward (bossSpecs.ts) = 4222, + "Uncorked!" (the volcano's plug, #1379) = 4342, + tricks = 4902, + the champion = 5022, + the encore's prizes (#2695) = 5142
  maxScore: 165 * 12 + 9 * 18 + 16 * 35 + 14 * 60 + 3 * 60 + 500 + 16 * 35 + UNCORKED.score + CHAMPION.score + ENCORE_POINTS,
  message: 'You conquered the Inferno!',
  nextLevel: 'level6',
  // The ride kit's (#867, `infernoTrack.ts`).
  ...withWavesAt(paceLevel({
    waves: [
      // A wave to each stretch of the storyboard (weights in seconds of the 45 s wave span), so no element rides empty
      // (#937): the tube, up the lift, its top at the volcano's flank, the drop tower, out of the cone, the camelbacks,
      // then the turntable, where what is left stands along the track the car faces once it turns. Spread so no more than two sit
      // in one aim-assist circle (#1059): imp and golem lines 4x their formation's spacing (the last 3x), the later drakes' `v`s 3x.
      // Up the climb (#2689) small `v`s and rings a second or two apart, each hung where that second has open air on a desktop and an
      // upright phone: round the skull, over the ribs, beside the tail's spikes. Wide spirals there flew behind the bones and the
      // cone. Embers come often there, those listed after the paced waves among them.
      // The last of them wait in the cone, seen through the flank's hole from 15 s: a column down the rails and a ring straight
      // ahead, so the climb's end never runs dry, but few, or the rider is still shooting them when the plug's seams want
      // shooting (#2325). The Eruption, seven embers since an upright phone's rider left most of eighteen unshot (#3175), rises out of the cone over the drop tower, low enough to be seen through that hole.
      // The imps come as the car stops on the drop tower's top, across the cone's floor straight ahead of it (`ahead` past where the
      // track leaves the view, so they stand where the rider looks, #2174: placed along the track they stood under the car, out of
      // sight, and the hold showed a bare wall for 1.4 s), shot through the hold and the fall; then two rings a second apart as the
      // car turns at the floor, and two columns through the exit hole (single file down the rails, the one shape the rider sees in
      // there), then the imps out on the plain, as the first golem line is shot (#2174: a second with nothing on the first
      // camelback). From the camelbacks on, each golem line or `v` of drakes is in view before the last is shot, so a 5x chain
      // holds until the Titan's tell holds it (#2258).
      // The tube's own wave is a column too: anything off the rails' line is in the rock. With it a ring over the skull
      // outside, which hides the column's far end as the car leaves the tube (#2909).
      { type: 'emberWisp', count: 7, waveLabel: 'Embers Rise!', formation: 'column', formationSpread: 2, weight: 0.001 },
      { type: 'emberWisp', count: 4, formation: 'ring', formationSpread: 0.6, formationOrigin: { ahead: 830, side: 0, up: 330, onLook: true } },
      { type: 'emberWisp', count: 6, formation: 'v', ...over(700, 60, 40, 1.2), weight: 2 },
      { type: 'emberWisp', count: 5, formation: 'ring', ...over(500, -90, 140, 0.6) },
      { type: 'emberWisp', count: 5, formation: 'ring', ...over(350, 140, 100, 0.6), weight: 2 },
      { type: 'emberWisp', count: 4, formation: 'ring', ...over(400, -100, 40, 0.6) },
      { type: 'emberWisp', count: 5, formation: 'v', ...over(450, -100, 80, 0.8), weight: 2 },
      { type: 'emberWisp', count: 6, formation: 'v', ...over(400, 0, 20, 1.2), weight: 2 },
      { type: 'emberWisp', count: 5, formation: 'ring', ...over(350, 90, 140, 0.6), weight: 2 },
      { type: 'emberWisp', count: 5, formation: 'column', ...over(250, 0, 20, 1.3) },
      { ...coneEmbers(550), weight: 0.1 },
      { type: 'emberWisp', count: 7, waveLabel: 'Eruption!', releasedBy: UNCORKED.event, formation: 'spiral', ...over(300, 0, 100, 4.5), weight: 2.9 },
      { type: 'fireImp', count: 6, waveLabel: 'Imps Attack!', formation: 'line', formationSpread: 2, formationOrigin: TOWER_IMPS, weight: 2 },
      { ...coneEmbers(350), count: 4 },
      { ...coneEmbers(350), count: 3 },
      { type: 'emberWisp', count: 4, formation: 'column', weight: 0.75 },
      { type: 'emberWisp', count: 4, formation: 'column', weight: 0.75 },
      { type: 'fireImp', count: 3, formation: 'line', formationSpread: 4, weight: 0.5 },
      { type: 'infernalDrake', count: 3, waveLabel: 'Drakes Descend!', formation: 'v' },
      { type: 'lavaGolem', count: 6, waveLabel: 'Golems Awaken!', formation: 'line', formationSpread: 4, weight: 1.8 },
      { type: 'lavaGolem', count: 1, formation: 'line', formationSpread: 4, formationOrigin: PAST_THE_KING, weight: 0.8 },
      { type: 'lavaGolem', count: 3, waveLabel: 'Golems Return!', formation: 'line', formationSpread: 4, formationOrigin: PAST_THE_KING },
      { type: 'lavaGolem', count: 3, formation: 'line', formationSpread: 4 },
      { type: 'infernalDrake', count: 3, formation: 'v', formationSpread: 3, weight: 1.2 },
      { type: 'lavaGolem', count: 1, formation: 'line', formationSpread: 4, weight: 1.6 },
      { type: 'lavaGolem', count: 2, formation: 'line', formationSpread: 3, weight: 0.7 },
      { type: 'emberWisp', count: 3, formation: 'column', formationOrigin: TURN_EMBERS, weight: 0.3 },
      { type: 'infernalDrake', count: 2, formation: 'v', formationSpread: 3, weight: 0.1 },
      { type: 'emberWisp', count: 2, formation: 'ring', formationSpread: 6, formationOrigin: TELL_EMBERS, weight: 11.8 },
    ],
    boss: 'magmaTitan',
  }),
  [[2], embersAhead(2, 500, 130)],
  [[3], embersAhead(2, 500, 130)],
  [[5], embersAhead(1, 400, 130)],
  [[7], embersOver(2, 280, 0, 30)],
  [[8], embersOver(3, 280, 0, 30)],
  [[10], embersAhead(2, 250, 170)],
  [[11], embersOver(1, 500, -60, 60)],
  [[11], embersAhead(1, 250, 170)],
  [[12], embersAhead(2, 250, 170)],
  [[13], embersAhead(3, 200, 170)],
  [[16], embersAhead(2, 350, 30)],
  [[18], embersAhead(1, 250, 30)],
  [[19], embersAhead(2, 250, 30)],
  [[22], embersAhead(1, 250, 30)],
  [[26], embersAhead(2, 500, 260)],
  [[27], embersAhead(3, 500, 260)],
  [[28], embersAhead(1, 380, 230)],
  [[29], embersAhead(2, 500, 260)],
  [[30], embersAhead(1, 500, 260)],
  [[31], embersAhead(2, 500, 260)],
  [[32], embersAhead(2, 500, 200)],
  [[34], embersAhead(2, 800, 160)],
  [[35], embersAhead(2, 800, 60)],
  [[36], embersAhead(1, 600, 60)],
  [[37], { ...HEAVE_EMBERS, count: 6 }],
  [[38], heaveRing(3, 100, -600)],
  [[39], heaveRing(2, 600, 350)],
  [[39], heaveRing(2, 900, 50)],
  [[41], thrown(2, 'titan:heave')],
  [[41], thrown(3, 'titan:pound')],
  [[44], thrown(4, 'titan:pound')],
  [[47], thrown(2, 'titan:pound')],
  [[41], thrown(2, 'titan:dive')],
  [[41], { ...TITAN_DRAKES, releasedBy: 'titan:pound' }],
  [[41, 48], { ...TITAN_DRAKES, releasedBy: 'titan:dive' }],
  [[55, 57, 58], SURGE_EMBERS]),
  // The crater's lava bombs (#1377), each into the thickest knot of enemies ahead: two up the lift among the ember spirals, six
  // over the plain's golems and drakes, the last landing as the Magma Titan arrives (each flies `LAVA_BOMB.flightS`, 4 s).
  // One is the drakes' (#1387), the 28 s bomb, flung short of the rails unless the rider shoots it first, and before the Titan's
  // banner (#2258: a 31 s one landed under it and took the chain into the fight). Not the 26 s bomb (#2174: its drake carried it
  // half a second behind the nearer golems and broke every chain), nor 27 and 29 s (with the golem king to shoot, #2648, a
  // phone's rider met a fling with nothing else in view).
  // The plug (#1379) on the cone's wall blows to start the eruption; the Overflow (#1386): the lava rises over the plain
  // from 22 s to 40 s, round the rails, after the plug blows.
  champion: true,
  mechanics: {
    lavaBombs: { at: [4, 11, 23, 25, 28, 30, 32, 35], caught: [28] },
    volcanoPlug: true,
    overflow: true,
    encore: true,
  },
  starThresholds: STAR_SHARES,
  environment: { treeCount: 60 },
}
