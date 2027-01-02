import * as THREE from 'three'
import { flipWinding, mergePainted, painted, sunShaded } from '@/levels/environments/shared/paintedParts'
import { darkUnder } from './enemyPaint'
import { EnemyFleet, type InstanceOwn } from './enemyFleet'
import { withEmissivePatch, withRim } from './enemyRim'
import {
  SNOW_BEANIE, SNOW_CARROT, SNOW_COAL, SNOW_HAT, SNOW_HAT_BAND, SNOW_LIFT, SNOW_LIFT_INTENSITY, SNOW_SCARF, SNOW_TWIG, SNOW_WHITE,
} from './enemyPalette'
import type { Warmable } from './warmable'
import { BIRD_EYE_MAT, SKUA_GEO, createBirdFeatherMaterial, type FeatherShade } from './birdEnemyAssets'

type Vec3 = [number, number, number]

// ── The snow family (#1343, brief in docs/art/ENEMIES.md): scout, snowman and brute ─────────
// One family in three sizes: the same snowballs, coal face and buttons, carrot and navy scarf (the readability band on
// the snow), a hat per size (the scout's bobble beanie, the snowman's bowler, the brute's top hat) and twig arms about
// their shoulders. Each is one painted body and two arms in one material, every live one's drawn together (`EnemyFleet`, #2467): five draw calls for them all.

/** A ball: radius, height of its centre, and its segments round and up. */
type Ball = [r: number, y: number, round: number, up: number]

interface SnowFamily {
  /** Bottom, middle and head. The bottom is radius 20 at y 0 for all three: their scale sets their size. */
  balls: [Ball, Ball, Ball]
  /** Across the snow (x and z) over its height: the scout thin, the brute a boulder. */
  girth: number
  buttons: number
  /** Coals in its smile, two or more. */
  grin: number
  /** Its hat's crown height in head radii: 0 for the scout's beanie, the snowman's low bowler, the brute's top hat. */
  hat: number
  scarfTails: number
}

const ball = ([r, y, round, up]: Ball) => painted(new THREE.SphereGeometry(r, round, up), SNOW_WHITE, [0, y, 0])
const coal = (r: number, at: Vec3) => painted(new THREE.OctahedronGeometry(r), SNOW_COAL, at)
/** A point on a unit ball's front at height `dy` over its centre and `dx` across, `out` beyond its surface. */
const onFront = (dx: number, dy: number, out: number): Vec3 => [dx, dy, Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy)) + out]
/** Parts built about a unit ball, sized and lifted onto `ball`. */
const onBall = ([r, y]: Ball, parts: THREE.BufferGeometry[]) => parts.map((g) => g.scale(r, r, r).translate(0, y, 0))

/** Its hat about a unit head. */
function hat(tall: number): THREE.BufferGeometry[] {
  if (!tall) {
    return [
      painted(new THREE.SphereGeometry(1.04, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), SNOW_BEANIE, [0, 0.48, 0], [-0.15, 0, 0], [1, 1.05, 1]),
      painted(new THREE.IcosahedronGeometry(0.32, 0), SNOW_WHITE, [0, 1.58, -0.16]),
    ]
  }
  // A low bowler or a tall top hat: brim, crown and band (the bowler's in the scarf's navy).
  return [
    painted(new THREE.CylinderGeometry(0.92, 0.92, 0.12, 8), SNOW_HAT, [0, 0.75, 0]),
    painted(new THREE.CylinderGeometry(0.6, 0.64, tall, 8), SNOW_HAT, [0, 0.75 + 0.5 * tall, 0]),
    painted(new THREE.CylinderGeometry(0.66, 0.66, 0.2, 8, 1, true), tall > 1 ? SNOW_HAT_BAND : SNOW_SCARF, [0, 0.93, 0]),
  ]
}

/** A family member's body: snow, face, buttons, scarf and hat, darker underneath and lit from above. */
function snowFamily(f: SnowFamily): THREE.BufferGeometry {
  const [, mid, head] = f.balls
  const [hr, hy] = head
  // The scarf sits where the head meets the middle ball (0.72 head radii down), round the middle ball (the wider of the
  // two there in all three); `neck` is its radius there in head radii.
  const neck = Math.sqrt(mid[0] ** 2 - (hy - 0.72 * hr - mid[1]) ** 2) / hr
  const parts = [
    ...f.balls.map(ball),
    ...onBall(head, [
      ...[-1, 1].map((s) => coal(0.15, onFront(s * 0.36, 0.2, 0.05))),
      ...Array.from({ length: f.grin }, (_, i) => {
        const k = (2 * i) / (f.grin - 1) - 1
        return coal(0.09, onFront(k * 0.42, 0.13 * k * k - 0.36, 0))
      }),
      painted(new THREE.ConeGeometry(0.13, 0.7, 5), SNOW_CARROT, onFront(0, -0.02, 0.3), [Math.PI / 2, 0, 0]),
      ...hat(f.hat),
      painted(new THREE.TorusGeometry(neck + 0.072, 0.24, 3, 9), SNOW_SCARF, [0, -0.72, 0], [Math.PI / 2, 0, 0]),
      ...Array.from({ length: f.scarfTails }, (_, i) =>
        painted(new THREE.BoxGeometry(0.5, 1.3 - 0.35 * i, 0.16), SNOW_SCARF,
          [0.38 * neck + 0.42 * i, 0.15 * i - 1.42, 0.88 * neck], [0.35, 0.25, 0.12 + 0.25 * i])),
    ]),
    ...onBall(mid, Array.from({ length: f.buttons }, (_, i) => coal(0.11, onFront(0, 0.3 - 0.32 * i, 0)))),
  ]
  const g = mergePainted(parts)
  g.scale(f.girth, 1, f.girth)
  return darkUnder(sunShaded(g), -20, 10, 0.72)
}

/** The classic snowman's snowballs alone (the Ice Cave's frozen ones, #1382). */
const SNOWMAN_BALLS: [Ball, Ball, Ball] = [[20, 0, 9, 6], [14, 25, 9, 6], [10, 42, 9, 6]]
export const SNOWMAN_BODY_GEO = mergePainted(SNOWMAN_BALLS.map(ball))

export const SNOWMAN_GEO = snowFamily({ balls: SNOWMAN_BALLS, girth: 1, buttons: 3, grin: 5, hat: 0.6, scarfTails: 2 })
/** Thin and quick: a taller, narrower stack under a bobble beanie. */
export const SNOWMAN_SCOUT_GEO = snowFamily({
  balls: [[20, 0, 8, 6], [13.5, 25, 8, 5], [10.5, 42, 8, 5]], girth: 0.8, buttons: 2, grin: 3, hat: 0, scarfTails: 1,
})
/** A boulder with arms: a broad base, a small head down in its shoulders and a top hat. */
export const SNOWMAN_BRUTE_GEO = snowFamily({
  balls: [[20, 0, 12, 8], [15.5, 24, 10, 7], [8.5, 39, 9, 6]], girth: 1.15, buttons: 4, grin: 5, hat: 1.15, scarfTails: 2,
})

/** Each member's shoulders, where `SNOWMAN_ARM_GEO`'s origin goes, in the body's frame (before the group's scale). */
export const SNOWMAN_SHOULDER: Vec3 = [12.5, 28, 0]
export const SNOWMAN_SCOUT_SHOULDER: Vec3 = [9.5, 28, 0]
export const SNOWMAN_BRUTE_SHOULDER: Vec3 = [16, 27, 0]

/** A right twig arm reaching out along +x from its shoulder (the origin), forked at the hand. */
export const SNOWMAN_ARM_GEO = sunShaded(mergePainted([
  painted(new THREE.CylinderGeometry(0.42, 0.7, 15, 5, 1, true), SNOW_TWIG, [7.5, 0, 0], [0, 0, -Math.PI / 2]),
  ...([[0.55, 0.3], [-0.5, 0.2], [0.05, -0.45]] as const).map(([up, back]) =>
    painted(new THREE.CylinderGeometry(0.1, 0.3, 5, 3, 1, true), SNOW_TWIG,
      [15 + 2.3 * Math.cos(up), 2.3 * Math.sin(up), back * 2], [back, 0, up - Math.PI / 2])),
]))

// Snow-white by design, so the family reads by luminance: a blue emissive lift on the snow (pale, unsaturated vertex
// colours; never the coal, scarf, carrot, hats or twigs) keeps it brighter than the shaded snow it stands on.
// A thin rim: a broad one washed the hats and scarf (small, so mostly edge) out to grey.
const SNOW_RIM = { color: '#dceaff', intensity: 0.35, power: 3.5 }
const SNOW_LIFT_APPLY = /* glsl */ `{vec3 c=vColor;float h=max(c.r,max(c.g,c.b));totalEmissiveRadiance+=uSnowLift*h*step(.2,h)*step(.6*h,min(c.r,min(c.g,c.b)));}`
export const SNOWMAN_MAT = withEmissivePatch(withRim(new THREE.MeshPhongMaterial({
  vertexColors: true,
  specular: '#a0a8b8',
  shininess: 40,
  flatShading: true,
}), SNOW_RIM), 'snow-lift', {
  uSnowLift: { value: new THREE.Color(SNOW_LIFT).multiplyScalar(SNOW_LIFT_INTENSITY) },
}, 'uniform vec3 uSnowLift;', SNOW_LIFT_APPLY)

/** Mirrored in its geometry, not by its mesh's scale: three flips the winding for a mesh, never for one instance. */
const SNOWMAN_LEFT_ARM_GEO = flipWinding(SNOWMAN_ARM_GEO.clone().scale(-1, 1, 1))

/** Every live one of a part in one draw call (#2467); culled, or those behind the car would still be drawn. */
const arcticFleet = (geometry: THREE.BufferGeometry, material: THREE.Material, own?: InstanceOwn) => new EnemyFleet(geometry, material, 64, own, true)

export const SNOWMAN_FLEET = arcticFleet(SNOWMAN_GEO, SNOWMAN_MAT)
export const SNOWMAN_SCOUT_FLEET = arcticFleet(SNOWMAN_SCOUT_GEO, SNOWMAN_MAT)
export const SNOWMAN_BRUTE_FLEET = arcticFleet(SNOWMAN_BRUTE_GEO, SNOWMAN_MAT)
export const SNOWMAN_LEFT_ARM_FLEET = arcticFleet(SNOWMAN_LEFT_ARM_GEO, SNOWMAN_MAT)
export const SNOWMAN_RIGHT_ARM_FLEET = arcticFleet(SNOWMAN_ARM_GEO, SNOWMAN_MAT)

// The skua's eyes: a pale ring round a dark pupil, so they read on the brown; unlit, like the crow's.
const SKUA_EYES_GEO = mergePainted([1, -1].flatMap((side) => {
  const eye = new THREE.Vector3(side * 1.25, 0.45, 4.6)
  const on = (dir: Vec3, r: number): Vec3 =>
    eye.clone().addScaledVector(new THREE.Vector3(side * dir[0], dir[1], dir[2]).normalize(), r).toArray()
  return [
    painted(new THREE.SphereGeometry(0.4, 6, 4), new THREE.Color('#d9c7a2').multiplyScalar(1.2), eye.toArray(), [0, 0, 0], [0.6, 1, 1]),
    painted(new THREE.SphereGeometry(0.24, 5, 3), '#050406', on([1, 0.1, 0.3], 0.2)),
    painted(new THREE.SphereGeometry(0.08, 4, 2), new THREE.Color(3, 3, 3), on([0.8, 0.6, 0.4], 0.32)),
  ]
}))

/** Brown under level 4's blue light, which leaves a brown feather black. */
export const SKUA_SHADE: FeatherShade = new THREE.Vector4(...new THREE.Color('#1c120b'), 1.7)
/** The skuas' feathers, each flapping by its mesh's `userData.flap` (`Skua.tsx`), and their eyes. */
export const SKUA_FLEET = arcticFleet(SKUA_GEO, createBirdFeatherMaterial({ value: new THREE.Vector2() }, SKUA_SHADE), {
  name: 'instanceFlap', itemSize: 2, write: (flap, i, { userData }) => flap.setXY(i, userData.flap.x, userData.flap.y),
})
export const SKUA_EYES_FLEET = arcticFleet(SKUA_EYES_GEO, BIRD_EYE_MAT)

/** For ShaderWarmup (`warmable.ts`). */
export const ARCTIC_ENEMY_WARMUP: readonly Warmable[] = [
  SNOWMAN_MAT, SNOWMAN_FLEET, SNOWMAN_SCOUT_FLEET, SNOWMAN_BRUTE_FLEET, SNOWMAN_LEFT_ARM_FLEET, SNOWMAN_RIGHT_ARM_FLEET, SKUA_FLEET, SKUA_EYES_FLEET,
]
