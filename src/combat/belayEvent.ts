/**
 * Belay duty's events (#1391, `belay.ts`): what `belayBoard` emits when a hunting pest is shot in time or reaches its
 * climber, and the showman's words over them. Apart from `belay.ts` because the core listens for them (`LevelScene`'s
 * popups, `LevelAudio`) while the rules ship in the gym's chunk (#1682).
 */
/** Emitted with a `BelayEvent` when a hunting pest is shot in time / reaches its climber. */
export const BELAY_SAVED_EVENT = 'belay:saved'
export const BELAY_WHIPPER_EVENT = 'belay:whipper'

export interface BelayEvent {
  /** The climber's id. */
  climber: string
  /** A copy of where the climber is: listeners may keep it. */
  position: { x: number; y: number; z: number }
  /** Points scored before the combo multiplier (0 for a whipper). */
  points: number
}

/** The showman's words over the climber. */
export const SAVED_WORD = 'Saved!'
export const WHIPPER_WORD = 'Whipper!'
