import * as THREE from 'three'
import { withEmissivePatch, withRim } from './enemyRim'
import { BALLOON_COLORS } from './enemyPalette'
import { GLOSS_PARS, GLOSS_SHADE } from './SharedEnemyAssets'
import type { Warmable } from './warmable'

const BALLOON_RIM = { intensity: 0.5, power: 1.8 }

export const BALLOON_BODY_MATS = BALLOON_COLORS.map((c) => withEmissivePatch(
  withRim(new THREE.MeshPhongMaterial({ color: c, specular: '#3a3a3a', shininess: 70 }), BALLOON_RIM),
  'balloon-gloss', { uGloss: { value: 0.9 } }, GLOSS_PARS, `{${GLOSS_SHADE}}`,
))

/** For ShaderWarmup: only Theme Park's levels fly them (the golden balloon has its own body). */
export const BALLOON_WARMUP: readonly Warmable[] = [BALLOON_BODY_MATS]
