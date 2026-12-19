/**
 * The Kite Fortress's fight raiders (#1796) are `releasedBy` `event`, sent from its `ROC_LAYOUT.hangar` every `everyS` s while
 * it fights. `flyOutS` is half as long again as a formation's entry so the rider sees them leave it, short enough to keep the
 * fight's pacing gap near 1 s. Not in `bossSpecs.ts`: the startup `LevelRegistry` reads it.
 */
export const ROC_LAUNCH = { event: 'fortress:launch', everyS: 0.25, flyOutS: 1.8 } as const
