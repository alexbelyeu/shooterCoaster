/**
 * Stone pests (#1892, level 6's brief (d)): what the Medusa's gaze touches turns to stone, the pests included. A pest inside
 * the stone (`effects/petrify.ts`: out from her hub to its reach, past where it has cracked off) holds still in grey, and
 * one hit shatters it whatever its armour, for `STONE_GAZE.shatterBonus` on top of its kill, scored like a Flash Freeze
 * statue's (`iceStatue.ts` `scoreShatter`). Pure: `EnemyBase` asks `inStone` each frame while her stare holds.
 */

export const STONE_GAZE = {
  /** Bus event as the stone leaves her eyes (a `WaveRelease` from her hub): level 6's stare rats are let loose by it. */
  event: 'medusa:stare',
  /**
   * A shatter's base points, before the combo: bonus score outside `maxScore` like Flash Freeze's, so the `challenge` gate's
   * base share keeps clear of it. Not the brief's double score (#1746's score band): a rat's 18 and a lanternfly's 15 again
   * would be most of a wave's worth again; this is a dust bunny's worth less a little.
   */
  shatterBonus: 10,
} as const

/** Whether a point `distance` from her hub is stone: inside the gaze's `reach`, and out past where it has cracked off (`broken`). */
export function inStone(distance: number, reach: number, broken: number): boolean {
  return distance < reach && distance >= broken
}
