import * as THREE from 'three'
import { mergePainted, paintedAt, pose, sunShaded } from '@/levels/environments/shared/paintedParts'
import { darkUnder } from './enemyPaint'
import { withEmissivePatch, withRim } from './enemyRim'
import {
  SNOW_BEANIE, SNOW_CARROT, SNOW_COAL, SNOW_HAT, SNOW_HAT_BAND, SNOW_LIFT, SNOW_LIFT_INTENSITY, SNOW_SCARF, SNOW_TWIG, SNOW_WHITE,
} from './enemyPalette'
import type { Warmable } from './warmable'

type Vec3 = [number, number, number]

// ── The snow family (#1343, brief in docs/art/ENEMIES.md): scout, snowman and brute ─────────
// One family in three sizes: the same snowballs, coal face and buttons, carrot and navy scarf (the readability band on
// the snow), a hat per size (the scout's bobble beanie, the snowman's bowler, the brute's top hat) and twig arms about
// their shoulders. Each is one painted body and two arms in one material: three draw calls.

/** A ball: radius, height of its centre, and its segments round and up. */
type Ball = [r: number, y: number, round: number, up: number]

interface SnowFamily {
  /** Bottom, middle and head. The bottom is radius 20 at y 0 for all three: their scale sets their size. */
  balls: [Ball, Ball, Ball]
  /** Across the snow (x and z) over its height: the scout thin, the brute a boulder. */
  girth: number
  buttons: number
  grin: number
  hat: 'beanie' | 'bowler' | 'topHat'
  brows?: boolean
  scarfTails: number
}

const ball = ([r, y, round, up]: Ball) => paintedAt(new THREE.SphereGeometry(r, round, up), SNOW_WHITE, pose([0, y, 0]))
const coal = (r: number, at: Vec3) => paintedAt(new THREE.OctahedronGeometry(r), SNOW_COAL, pose(at))
/** A point on a ball's front at height `dy` over its centre and `dx` across, `out` beyond its surface. */
const onFront = ([r, y]: Ball, dx: number, dy: number, out: number): Vec3 =>
  [dx, y + dy, Math.sqrt(Math.max(0, r * r - dx * dx - dy * dy)) + out]

function hat(kind: SnowFamily['hat'], [r, y]: Ball): THREE.BufferGeometry[] {
  if (kind === 'beanie') {
    const top = y + 0.48 * r
    return [
      paintedAt(new THREE.SphereGeometry(1.04 * r, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), SNOW_BEANIE, pose([0, top, 0], [-0.15, 0, 0], [1, 1.05, 1])),
      paintedAt(new THREE.CylinderGeometry(1.07 * r, 1.07 * r, 0.32 * r, 8, 1, true), SNOW_BEANIE, pose([0, top, 0], [-0.15, 0, 0])),
      paintedAt(new THREE.IcosahedronGeometry(0.32 * r, 0), SNOW_WHITE, pose([0, top + 1.1 * r, -0.16 * r])),
    ]
  }
  if (kind === 'bowler') {
    const brim = y + 0.7 * r
    const tilt: Vec3 = [-0.08, 0, 0.14]
    return [
      paintedAt(new THREE.SphereGeometry(0.74 * r, 8, 2, 0, Math.PI * 2, 0, Math.PI / 2), SNOW_HAT, pose([0, brim, 0], tilt, [1, 0.95, 1])),
      paintedAt(new THREE.CylinderGeometry(1.02 * r, 1.02 * r, 0.08 * r, 8), SNOW_HAT, pose([0, brim, 0], tilt)),
      paintedAt(new THREE.CylinderGeometry(0.76 * r, 0.76 * r, 0.18 * r, 8, 1, true), SNOW_SCARF, pose([0, brim + 0.12 * r, 0], tilt)),
    ]
  }
  const brim = y + 0.78 * r
  return [
    paintedAt(new THREE.CylinderGeometry(0.92 * r, 0.92 * r, 0.12 * r, 8), SNOW_HAT, pose([0, brim, 0])),
    paintedAt(new THREE.CylinderGeometry(0.6 * r, 0.64 * r, 1.15 * r, 8), SNOW_HAT, pose([0, brim + 0.6 * r, 0])),
    paintedAt(new THREE.CylinderGeometry(0.66 * r, 0.66 * r, 0.22 * r, 8, 1, true), SNOW_HAT_BAND, pose([0, brim + 0.2 * r, 0])),
  ]
}

/** A family member's body: snow, face, buttons, scarf and hat, darker underneath and lit from above. */
function snowFamily(f: SnowFamily): THREE.BufferGeometry {
  const [, mid, head] = f.balls
  const [hr, hy] = head
  // The scarf sits where the head meets the middle ball, round the wider of the two there.
  const neckY = hy - 0.72 * hr
  const neck = Math.max(Math.sqrt(Math.max(0, mid[0] ** 2 - (neckY - mid[1]) ** 2)), Math.sqrt(Math.max(0, hr ** 2 - (neckY - hy) ** 2)))
  const tube = 0.24 * hr
  const parts = [
    ...f.balls.map(ball),
    ...[-1, 1].map((s) => coal(0.15 * hr, onFront(head, s * 0.36 * hr, 0.2 * hr, 0.05 * hr))),
    ...Array.from({ length: f.grin }, (_, i) => {
      const k = f.grin === 1 ? 0 : (2 * i) / (f.grin - 1) - 1
      return coal(0.09 * hr, onFront(head, k * 0.42 * hr, -0.36 * hr + 0.13 * hr * k * k, 0))
    }),
    paintedAt(new THREE.ConeGeometry(0.13 * hr, 0.7 * hr, 5), SNOW_CARROT, pose(onFront(head, 0, -0.02 * hr, 0.3 * hr), [Math.PI / 2, 0, 0])),
    ...Array.from({ length: f.buttons }, (_, i) => coal(0.11 * mid[0], onFront(mid, 0, (0.3 - 0.32 * i) * mid[0], 0))),
    paintedAt(new THREE.TorusGeometry(neck + 0.3 * tube, tube, 3 + (f.scarfTails > 1 ? 1 : 0), f.hat === 'beanie' ? 8 : 9), SNOW_SCARF, pose([0, neckY, 0], [Math.PI / 2, 0, 0])),
    ...Array.from({ length: f.scarfTails }, (_, i) =>
      paintedAt(new THREE.BoxGeometry(0.5 * hr, 1.3 * hr - 0.35 * hr * i, 0.16 * hr), SNOW_SCARF,
        pose([0.38 * neck + 0.42 * hr * i, neckY - 0.7 * hr + 0.15 * hr * i, 0.88 * neck], [0.35, 0.25, 0.12 + 0.25 * i]))),
    ...hat(f.hat, head),
  ]
  if (f.brows) {
    parts.push(...[-1, 1].map((s) => paintedAt(new THREE.BoxGeometry(0.42 * hr, 0.1 * hr, 0.12 * hr), SNOW_COAL,
      pose(onFront(head, s * 0.36 * hr, 0.42 * hr, 0.02 * hr), [0, 0, s * 0.35]))))
  }
  const g = mergePainted(parts)
  g.scale(f.girth, 1, f.girth)
  return darkUnder(sunShaded(g), -20, 10, 0.72)
}

/** The classic snowman's snowballs alone (the Ice Cave's frozen ones, #1382). */
const SNOWMAN_BALLS: [Ball, Ball, Ball] = [[20, 0, 9, 6], [14, 25, 9, 6], [10, 42, 9, 6]]
export const SNOWMAN_BODY_GEO = mergePainted(SNOWMAN_BALLS.map(ball))

export const SNOWMAN_GEO = snowFamily({ balls: SNOWMAN_BALLS, girth: 1, buttons: 3, grin: 5, hat: 'bowler', scarfTails: 2 })
/** Thin and quick: a taller, narrower stack under a bobble beanie. */
export const SNOWMAN_SCOUT_GEO = snowFamily({
  balls: [[20, 0, 8, 6], [13.5, 25, 8, 5], [10.5, 42, 8, 5]], girth: 0.8, buttons: 2, grin: 3, hat: 'beanie', scarfTails: 1,
})
/** A boulder with arms: a broad base, a small head down in its shoulders, a top hat and a scowl. */
export const SNOWMAN_BRUTE_GEO = snowFamily({
  balls: [[20, 0, 12, 8], [15.5, 24, 10, 7], [8.5, 39, 9, 6]], girth: 1.15, buttons: 4, grin: 5, hat: 'topHat', brows: true, scarfTails: 2,
})

/** Each member's shoulders, where `SNOWMAN_*_ARM_GEO`'s origin goes, in the body's frame (before the group's scale). */
export const SNOWMAN_SHOULDER: Vec3 = [12.5, 28, 0]
export const SNOWMAN_SCOUT_SHOULDER: Vec3 = [9.5, 28, 0]
export const SNOWMAN_BRUTE_SHOULDER: Vec3 = [16, 27, 0]

/** A twig arm reaching out along `side` x from its shoulder (the origin), forked at the hand. */
const snowmanArm = (side: -1 | 1) => sunShaded(mergePainted([
  paintedAt(new THREE.CylinderGeometry(0.42, 0.7, 15, 5, 1, true), SNOW_TWIG, pose([side * 7.5, 0, 0], [0, 0, -side * Math.PI / 2])),
  ...([[0.55, 0.3], [-0.5, 0.2], [0.05, -0.45]] as const).map(([up, back]) =>
    paintedAt(new THREE.CylinderGeometry(0.1, 0.3, 5, 3, 1, true), SNOW_TWIG,
      pose([side * (15 + 2.3 * Math.cos(up)), 2.3 * Math.sin(up), back * 2], [back, 0, -side * (Math.PI / 2 - up)]))),
  // A side shoot off the elbow.
  paintedAt(new THREE.CylinderGeometry(0.08, 0.22, 3.5, 3, 1, true), SNOW_TWIG, pose([side * 9.8, 1.4, 0], [0, 0, -side * (Math.PI / 2 - 0.6)])),
]))
export const SNOWMAN_LEFT_ARM_GEO = snowmanArm(-1)
export const SNOWMAN_RIGHT_ARM_GEO = snowmanArm(1)

// Snow-white by design, so the family reads by luminance: a blue emissive lift on the snow (pale, unsaturated vertex
// colours; never the coal, scarf, carrot, hats or twigs) keeps it brighter than the shaded snow it stands on.
// A thin rim: a broad one washed the hats and scarf (small, so mostly edge) out to grey.
const SNOW_RIM = { color: '#dceaff', intensity: 0.35, power: 3.5 }
const SNOW_LIFT_APPLY = /* glsl */ `{
  float hi = max(vColor.r, max(vColor.g, vColor.b));
  float lo = min(vColor.r, min(vColor.g, vColor.b));
  totalEmissiveRadiance += uSnowLift * hi * step(0.2, hi) * step(0.6, lo / max(hi, 1e-3));
}`
export const SNOWMAN_MAT = withEmissivePatch(withRim(new THREE.MeshPhongMaterial({
  vertexColors: true,
  specular: '#a0a8b8',
  shininess: 40,
  flatShading: true,
}), SNOW_RIM), 'snow-lift', {
  uSnowLift: { value: new THREE.Color(SNOW_LIFT).multiplyScalar(SNOW_LIFT_INTENSITY) },
}, 'uniform vec3 uSnowLift;', SNOW_LIFT_APPLY)

/** For ShaderWarmup (`warmable.ts`). */
export const ARCTIC_ENEMY_WARMUP: readonly Warmable[] = [SNOWMAN_MAT]
