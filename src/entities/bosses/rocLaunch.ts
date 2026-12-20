/**
 * The Kite Fortress's fight raiders (#1796) are `releasedBy` `event`, sent from its `hangar` every `everyS` s while
 * it fights. `extra` seconds on a formation's entry (half as long again) so the rider sees them leave it, short enough to keep the
 * fight's pacing gap near 1 s. `LevelRegistry` (startup JS) names the event as a string; a test pins it to `event`.
 */
export const ROC_LAUNCH = { event: 'fortress:launch', hangar: [0, -30, 130] /* front of its central cell's open middle, under the core */, everyS: 0.25, extra: 0.6 } as const
