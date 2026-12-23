import { Vector3 } from 'three'

/**
 * The Kite Fortress's fight raiders (#1796, #2460) are `releasedBy` these events, sent every `everyS` s while it fights: `event`
 * from its `hangar`, and once a wing's lantern is broken that wing's crew from where the lantern hung. `LevelRegistry` (startup
 * JS) names the events as strings; a test pins them.
 */
export const ROC_LAUNCH = {
  event: 'fortress:launch', hangar: [0, -30, 130] /* front of its central cell's open middle, under the core */, everyS: 0.25,
  crews: [['wing-gem-r', 'fortress:right', 1], ['wing-gem-l', 'fortress:left', -1]] /* lantern, event, which side */,
} as const

/**
 * The Kite Fortress's slipstream (#2460): where it flew, trailing it by `tau` s, while it fights (`live`). A kite raider
 * it lets go keeps its place in it (`KiteRaider`), so it swings after the fortress till it is shot or the fortress falls.
 */
export const SLIPSTREAM = { at: new Vector3(), live: false, tau: 1.2 }
