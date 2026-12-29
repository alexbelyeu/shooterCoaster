import * as THREE from 'three'
import { withEmissivePatch, withRim } from './enemyRim'
import { BALLOON_COLORS } from './enemyPalette'
import { GLOSS_PARS, GLOSS_SHADE } from './SharedEnemyAssets'
import type { Warmable } from './warmable'

const BALLOON_RIM = { intensity: 0.5, power: 1.8, lifted: false }

/** How much of its own colour a balloon gives off per unit of the atmosphere's `lampGlow`: a paper lantern after dark (#3014). */
export const LANTERN_GLOW = 0.55
/** Shared by every balloon body, 0 by day; `ThemeParkFeatures` sets it. */
export const BALLOON_LANTERN = { value: 0 }

export const BALLOON_BODY_MATS = BALLOON_COLORS.map((c) => withEmissivePatch(
  withRim(new THREE.MeshPhongMaterial({ color: c, specular: '#3a3a3a', shininess: 70 }), BALLOON_RIM),
  'balloon-gloss', { uGloss: { value: 0.9 }, uLantern: BALLOON_LANTERN }, `${GLOSS_PARS}\nuniform float uLantern;`,
  `{${GLOSS_SHADE}\n  totalEmissiveRadiance += diffuseColor.rgb * uLantern;}`,
))

/** For ShaderWarmup: only Theme Park's levels fly them (the golden balloon has its own body). */
export const BALLOON_WARMUP: readonly Warmable[] = [BALLOON_BODY_MATS]
