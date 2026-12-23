/** Death styles only the theme park world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { BOSS_DEFEAT_DEATH_STYLE, figure, type DeathLayer } from '@/effects/deathStyles'

/** The park's Showstopper: a firework, gilt streaks flung out round coloured stars. */
export const showstopper: DeathLayer[] = [
  figure('feather', ['#ffcc55', '#ffaa00', '#ff7a2e'], 11, () => {}, { gravity: 12 }),
  figure('confetti', BOSS_DEFEAT_DEATH_STYLE.layers[0].colors, 5.5, undefined, { speed: [90, 300], spin: 9, gravity: 24 }),
]
