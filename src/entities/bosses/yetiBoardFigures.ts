/**
 * The Yeti Boards (#1385): its fists broken, it bounds off its ridge across the floes and leaps onto the front car of the
 * train, then hauls itself back along the cars at the rider; a chest hit knocks it back a car, once a roar window. Pure and allocation-free per frame. Everything aboard is
 * placed by ride distance ahead of the rider's seat, so the moving car frames it with no new ride mechanic.
 *
 * Sizes are world units on level 4's track (`trackScale` 1.32: the rider's eye 7.9 over the rails, the rails 2.6 apart).
 */

/**
 * Cars drawn ahead of the rider's seat; the front car is car 0, the one ahead of the rider's is `cars - 1`. Two (#2122): on
 * the front of four, 52 ahead, it stood ~40 px tall in the 540 px review frame, smaller than the HUD's score.
 */
export const cars = 2
export const carLength = 13
export const carWidth = 4.2
/** Where the Yeti stands, over the rails. */
export const carTop = 2.25
/**
 * Its scale aboard, from 1 on its ridge: ~14 units standing, ~180 px tall on the front car and twice that on the next, where
 * it towers over the rider with its chest under the centre third's top (#2122).
 */
export const scale = 0.016
/** Its chest is hit at this many times its drawn size aboard: as wide in the world as it was at 0.007 × 3.5. */
export const hitScale = 1.6
/** The bound from its ridge to the front car: hops across the floes, landing on the car as it rolls. */
export const boundS = 1.4
export const hops = 3
export const hopHeight = 80
/** The first hop grows over this share of the bound: off the ridge at full size, a full hop put its head over the frame. */
export const hopEaseIn = 0.3
/** See `boundAt`. */
export const shrinkLinear = 0.6
/** A car's length hand over hand; a knock-back's stagger; the breath it takes before it climbs again. */
export const climbS = 0.9
export const knockS = 0.6
/** Seconds into each roar before a hit knocks it back (#3071): on a roar's first hit it left the next car as it got there. */
export const gripS = 1.1
export const restS = 0.3
/** The car it stands on sinks under its weight and rocks; the one it lands on slams down `jolt` more and eases back over `joltS`. */
export const dip = 0.45
export const rock = 0.06
export const jolt = 1.6
export const joltS = 0.5
/** Its landing throws the cars' cargo overboard over `shedS`. */
export const shedS = 0.7
