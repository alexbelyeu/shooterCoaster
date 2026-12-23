/** Death styles only the arctic world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { figure, polar, type BlastForm, type DeathLayer } from '@/effects/deathStyles'

/** Antarctica's Showstopper: a burst of ice, a six-armed snowflake; `barb` leans its needles off the arms. */
const flake = (barb: number): BlastForm => (p, _, v) => {
  const side = p % 12 < 6 ? barb : -barb
  return polar(v, 0.13 + 0.27 * barb + ((p / 6) | 0) * 0.095, (p % 6) * 1.047 + 0.52 + side * 0.15, side)
}
const ICE = ['#ffffff', '#7fd4ff']
export const showstopper: DeathLayer[] = [
  figure('feather', ICE, 11, flake(0)),
  figure('feather', ICE, 11, flake(1)),
]
