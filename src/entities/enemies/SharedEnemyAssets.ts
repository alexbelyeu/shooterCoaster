import * as THREE from 'three'
import { placedParts } from '@/levels/environments/shared/paintedParts'
import { withRim } from './enemyRim'
import { BALLOON_COLORS } from './enemyPalette'
import type { Warmable } from './warmable'

// Readability rules: every lit enemy material gets a fresnel rim via withRim() (#15), and every enemy's read
// colours keep `MIN_DELTA_E` (deuteranopia, normal vision) / `MIN_DELTA_E_PROTAN` (protanopia) from what it is seen
// against (colourVision.ts, #838). A new enemy puts its read colours in enemyPalette.ts and adds itself to
// enemyColourVision.test.ts, which fails for any enemy type it doesn't check.

// ── Balloon geometries (shared by Balloon + GoldenBalloon) ──────────
export const BALLOON_BODY_GEO = new THREE.SphereGeometry(30, 16, 16)
export const BALLOON_KNOT_GEO = new THREE.SphereGeometry(4, 8, 8)
export const BALLOON_STRING_GEO = new THREE.CylinderGeometry(0.5, 0.5, 55, 4)
/** Teardrop body + knot as one geometry: Theme Park has ~150 balloons, so draw calls add up. */
export const BALLOON_GEO = placedParts([
  [new THREE.SphereGeometry(30, 16, 12), [0, 0, 0], [0, 0, 0], [1, 1.3, 1]],
  [new THREE.SphereGeometry(4, 6, 4), [0, -35, 0]],
])

// ── Balloon materials (10 color variants) ───────────────────────────

export const BALLOON_BODY_MATS = BALLOON_COLORS.map(
  (c) => withRim(new THREE.MeshPhongMaterial({ color: c, specular: '#ffffff', shininess: 60 })),
)

export const BALLOON_STRING_MAT = new THREE.MeshBasicMaterial({ color: '#888888' })

// ── Golden balloon materials ────────────────────────────────────────
export const GOLDEN_BODY_MAT = new THREE.MeshStandardMaterial({
  color: '#ffd700',
  emissive: '#ffd700',
  emissiveIntensity: 1.5,
  metalness: 0.6,
  roughness: 0.2,
  toneMapped: false,
})

export const GOLDEN_KNOT_MAT = withRim(new THREE.MeshStandardMaterial({
  color: '#cc9900',
  metalness: 0.5,
  roughness: 0.3,
}))

export const GOLDEN_STRING_MAT = new THREE.MeshBasicMaterial({ color: '#cc9900' })


// ── Hit flash (shared by every enemy) ───────────────────────────────
// On hit, EnemyBase swaps each mesh's material to this one for the kill-pop
// window instead of cloning materials per enemy. Colour > 1 so it blooms.
export const ENEMY_HIT_FLASH_MAT = new THREE.MeshBasicMaterial({
  color: new THREE.Color(2.2, 2.2, 2.2),
  toneMapped: false,
  fog: false,
})

// ── Ice statue (Flash Freeze, #1381) ────────────────────────────────
// A frozen kill's every mesh wears this one material: pale clear blue with a white frost rim. Lit like the balloons
// (Phong + rim, smooth), so it shares their program and warms nothing new.
export const ENEMY_ICE_MAT = withRim(new THREE.MeshPhongMaterial({
  color: '#9fd6f5',
  emissive: '#2f6f9e',
  emissiveIntensity: 0.8,
  specular: '#ffffff',
  shininess: 90,
}), { color: '#f2fbff', intensity: 0.9, power: 1.8 })

/** For ShaderWarmup (`warmable.ts`). */
export const SHARED_ENEMY_WARMUP: readonly Warmable[] = [
  ENEMY_ICE_MAT,
  BALLOON_BODY_MATS,
  BALLOON_STRING_MAT,
  GOLDEN_BODY_MAT,
  GOLDEN_KNOT_MAT,
  GOLDEN_STRING_MAT,
  ENEMY_HIT_FLASH_MAT,
]
