import * as THREE from 'three'
import { withEmissivePatch, withRim } from './enemyRim'
import { BALLOON_COLORS } from './enemyPalette'
import type { Warmable } from './warmable'

// Readability rules: every lit enemy material gets a fresnel rim via withRim() (#15), and every enemy's read
// colours keep `MIN_DELTA_E` (deuteranopia, normal vision) / `MIN_DELTA_E_PROTAN` (protanopia) from what it is seen
// against (colourVision.ts, #838). A new enemy puts its read colours in enemyPalette.ts and adds itself to
// enemyColourVision.test.ts, which fails for any enemy type it doesn't check.

// ── Balloons (#1342) ────────────────────────────────────────────────
/** [radius, height] from the knot's lip up to the crown. */
const BALLOON_PROFILE: [number, number][] = [
  [0, -39], [4.4, -36.5], [2.6, -33], [8, -29.5], [22, -16], [30, 2], [27.5, 21], [17, 33.5], [0, 39],
]
/** Body and knot as one smooth lathe: Theme Park has ~150 balloons, so draw calls add up. */
export const BALLOON_GEO = new THREE.LatheGeometry(BALLOON_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), 14)
export const BALLOON_STRING_TOP: [number, number, number] = [0, -38, 0]
/** Its top at the origin, so it swings from the knot. */
export const BALLOON_STRING_GEO = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 10 }, (_, i) => {
  const t = i / 9
  const turn = 3 * Math.PI * t
  const curl = 5.5 * Math.sin(Math.PI * Math.min(1, 1.15 * t))
  return new THREE.Vector3(curl * Math.sin(turn), -60 * t, 0.6 * curl * (Math.cos(turn) - 1))
})), 12, 0.6, 3)

// View-fixed highlight and the briefs' sun-side gradient, in the shader rather than vertex colours so the balloon
// animal's uncoloured geometry (same materials) takes it too.
const GLOSS_PARS = 'uniform float uGloss;'
const GLOSS_SHADE = /* glsl */ `
  diffuseColor.rgb *= 0.78 + 0.22 * normal.y;
  float hl = max(dot(normal, vec3(-0.46, 0.56, 0.69)), 0.0);
  float bounce = max(dot(normal, vec3(0.5, -0.56, 0.66)), 0.0);
  totalEmissiveRadiance += uGloss * (smoothstep(0.94, 0.975, hl) + 0.12 * smoothstep(0.93, 1.0, bounce));`
const GLOSS_APPLY = `{${GLOSS_SHADE}}`
const BALLOON_RIM = { intensity: 0.5, power: 1.8 }

export const BALLOON_BODY_MATS = BALLOON_COLORS.map((c) => withEmissivePatch(
  withRim(new THREE.MeshPhongMaterial({ color: c, specular: '#3a3a3a', shininess: 70 }), BALLOON_RIM),
  'balloon-gloss', { uGloss: { value: 0.9 } }, GLOSS_PARS, GLOSS_APPLY,
))

export const BALLOON_STRING_MAT = new THREE.MeshBasicMaterial({ color: '#ece7dc' })

// ── Golden balloon ──────────────────────────────────────────────────
/** Game seconds, set by `GoldenBalloon.tsx`'s flight. */
export const GOLDEN_GLINT_TIME = { value: 0 }

// Glow brighter on top, a glint sweeping across every 2 s and a four-point star in the highlight as it passes.
const GOLDEN_APPLY = /* glsl */ `{
  totalEmissiveRadiance *= 0.62 + 0.38 * normal.y;${GLOSS_SHADE}
  float sweep = fract(uGlintTime * 0.5) * 3.2 - 1.6;
  float glint = smoothstep(0.16, 0.0, abs(dot(normal.xy, vec2(0.707)) - sweep)) * step(0.0, normal.z);
  vec2 q = normal.xy - vec2(-0.46, 0.56);
  float star = max(0.0, 1.0 - abs(q.x) * 30.0) * max(0.0, 1.0 - abs(q.y) * 3.5)
    + max(0.0, 1.0 - abs(q.y) * 30.0) * max(0.0, 1.0 - abs(q.x) * 3.5);
  totalEmissiveRadiance += vec3(1.0, 0.97, 0.88) * (1.3 * glint + star * (0.5 + 1.5 * smoothstep(0.4, 0.0, abs(sweep))));
}`

export const GOLDEN_BODY_MAT = withEmissivePatch(withRim(new THREE.MeshStandardMaterial({
  color: '#f2b32a',
  emissive: '#ffc21a',
  emissiveIntensity: 1.05,
  metalness: 0.6,
  roughness: 0.4,
  toneMapped: false,
}), { color: '#fff4c8', intensity: 0.6, power: 1.8 }), 'golden-glint', {
  uGloss: { value: 0.6 },
  uGlintTime: GOLDEN_GLINT_TIME,
}, `${GLOSS_PARS}\nuniform float uGlintTime;`, GOLDEN_APPLY)

export const GOLDEN_STRING_MAT = new THREE.MeshBasicMaterial({ color: '#e0b040' })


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

// A pest in the Medusa's gaze (#1892) wears this until the stone cracks off: a darker grey than the stone she spreads over the
// hall (`petrifyShader.ts`), with a bright chalk rim, so a statue reads on the pale floor and against her. Only the
// gym warms it (`gymEnemyAssets.ts`), no other level has the gaze.
export const ENEMY_STONE_MAT = withRim(new THREE.MeshPhongMaterial({
  color: '#5e5a54',
  emissive: '#2a2825',
  emissiveIntensity: 0.6,
  // Hewn facets, and the only true normals a dust bunny has: its roll morphs positions, so smooth ones turned it half white (#2260).
  flatShading: true,
}), { color: '#f4f0e6', intensity: 1, power: 1.8 })

/** For ShaderWarmup (`warmable.ts`). */
export const SHARED_ENEMY_WARMUP: readonly Warmable[] = [
  ENEMY_ICE_MAT,
  BALLOON_BODY_MATS,
  BALLOON_STRING_MAT,
  GOLDEN_BODY_MAT,
  GOLDEN_STRING_MAT,
  ENEMY_HIT_FLASH_MAT,
]
