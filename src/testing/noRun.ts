import type { MedalRun } from '@/levels/medals'

/** A run that did nothing, for the medal tests to build on. Only tests import it, so it stays out of the build. */
export const NO_RUN: MedalRun = {
  shotsFired: 0,
  hits: 0,
  bestCombo: 0,
  bystandersHit: 0,
  route: 'easy',
  frenzyShots: 0,
  frenzyHits: 0,
  bossSeconds: null,
  feats: [],
}
