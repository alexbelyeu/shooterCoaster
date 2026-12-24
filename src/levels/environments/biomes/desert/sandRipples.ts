import * as THREE from 'three'
import { HARD, SOFT } from './mesaRock'

/** Wind blows along this angle in XZ (radians); ripple crests run across it. */
const WIND_ANGLE = 0.6
const RIPPLE_STRENGTH = 0.08
/** Steep ground is the mesas' sandstone, in level strata this many units deep (#2209). */
const STRATUM = 14
/** The pale sand the buried city stands in (#2509), world XZ: its glare sets the Giant Scorpion's dark shell off, and changes the picture as the ride crosses its edge. */
const PAN = { x: -130, z: 400, radius: 620, edge: 130, glare: 3 } as const

/**
 * The sand's bounce on shaded stone, or the cutting's walls and the Pyramid's west face read as a night sky: a share of the
 * stone's own colour, off the sky's light so a dark section and a Night Ride dim it.
 */
export const BOUNCE = 'totalEmissiveRadiance += diffuseColor.rgb * hemisphereLights[0].skyColor.g * 0.55;'

const glsl = (c: THREE.Color) => `vec3(${c.toArray().map((v) => v.toFixed(4)).join(', ')})`

const vertexHead = /* glsl */ `
varying vec3 vSandPos;
`

const vertexBody = /* glsl */ `
vSandPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
`

const fragmentHead = /* glsl */ `
varying vec3 vSandPos;
uniform vec3 uSinkhole;

float sandHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float sandNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(sandHash(i), sandHash(i + vec2(1.0, 0.0)), u.x),
    mix(sandHash(i + vec2(0.0, 1.0)), sandHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

// Gentle windward rise, bright crest, steep dark lee face; fades out once a ripple is a few px wide.
float rippleTrain(float phase) {
  float f = fract(phase);
  float crest = smoothstep(0.5, 0.72, f) * (1.0 - smoothstep(0.72, 0.78, f));
  float lee = smoothstep(0.74, 0.8, f) * (1.0 - smoothstep(0.94, 1.0, f));
  float aa = 1.0 - smoothstep(0.12, 0.3, fwidth(phase));
  return (crest * 0.7 - lee) * aa;
}

float sandRipples(vec2 p) {
  const mat2 wind = mat2(${Math.cos(WIND_ANGLE).toFixed(4)}, ${(-Math.sin(WIND_ANGLE)).toFixed(4)},
                         ${Math.sin(WIND_ANGLE).toFixed(4)}, ${Math.cos(WIND_ANGLE).toFixed(4)});
  vec2 q = wind * p; // x: along the wind, y: along the crests
  // Two-layer domain warp, rotated between layers, bends the crests.
  vec2 w1 = vec2(sandNoise(q * 0.006), sandNoise(q * 0.006 + 17.3));
  vec2 r = mat2(0.8, 0.6, -0.6, 0.8) * (q * 0.018 + w1 * 2.5);
  float w2 = sandNoise(r) + 0.5 * sandNoise(r * 2.1 + 5.1);
  float along = q.x + w2 * 22.0 + w1.x * 60.0;
  float fine = rippleTrain(along / 9.0 + sandNoise(vec2(q.y * 0.02, q.x * 0.004)) * 1.5);
  float coarse = rippleTrain(along / 47.0 + w1.y * 0.8);
  float breakup = 0.55 + 0.45 * sandNoise(vec2(q.x * 0.01, q.y * 0.035));
  return clamp((fine * 0.65 + coarse * 0.45) * breakup, -1.0, 1.0);
}
`

const fragmentBody = /* glsl */ `
{
  vec3 upView = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float flatness = smoothstep(0.8, 0.95, dot(normal, upView));
  // Linear-space vertex colours: sand g/r is 0.57-0.69, red rock and cliffs 0.21-0.31.
  float sandiness = smoothstep(0.38, 0.52, vColor.g / max(vColor.r, 0.001));
  // No branch on the per-pixel mask: sandRipples() takes fwidth(), which is
  // undefined where a 2x2 pixel quad straddles a non-uniform branch.
  diffuseColor.rgb *= 1.0 + ${RIPPLE_STRENGTH.toFixed(3)} * flatness * sandiness * sandRipples(vSandPos.xz);
  // Dunes cut to a bank show the rock under them; the strata blend to one tone once a few px deep.
  float layer = vSandPos.y / ${STRATUM.toFixed(1)} + 0.5 * sandNoise(vSandPos.xz * 0.012);
  float grain = mix(sandHash(vec2(floor(layer), 3.0)), sandHash(vec2(floor(layer) + 1.0, 3.0)), smoothstep(0.85, 1.0, fract(layer)));
  float hard = mix(grain, 0.5, smoothstep(0.15, 0.5, fwidth(layer)));
  float bank = 1.0 - smoothstep(0.76, 0.9, dot(normal, upView));
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(${glsl(SOFT)}, ${glsl(HARD)}, hard), 0.9 * bank);
  diffuseColor.rgb *= ${(1 + PAN.glare).toFixed(1)} - ${PAN.glare.toFixed(1)} * smoothstep(${(PAN.radius - PAN.edge).toFixed(1)}, ${PAN.radius.toFixed(1)}, distance(vSandPos.xz, vec2(${PAN.x.toFixed(1)}, ${PAN.z.toFixed(1)})) + 200.0 * sandNoise(vSandPos.xz * 0.012));
  ${BOUNCE.replace('0.55', '0.4 * bank')}
}
`

/** The Giant Scorpion's sinkhole (#1365) cuts the ground away inside xz radius z (0: none); its funnel mesh fills the hole. */
const holeBody = /* glsl */ `
if (distance(vSandPos.xz, uSinkhole.xy) < uSinkhole.z) discard;
`

/** Where the sinkhole's hole is: x, z and radius (`GiantScorpion.tsx` sets it while the funnel shows). */
export const SINKHOLE_HOLE = { value: new THREE.Vector3() }

const inject = (source: string, chunk: string, extra: string) => source.replace(chunk, `${chunk}\n${extra}`)

export function patchSandShader(shader: { vertexShader: string; fragmentShader: string; uniforms?: Record<string, THREE.IUniform> }): void {
  if (shader.uniforms) shader.uniforms.uSinkhole = SINKHOLE_HOLE
  shader.vertexShader = inject(shader.vertexShader, '#include <common>', vertexHead)
  shader.vertexShader = inject(shader.vertexShader, '#include <begin_vertex>', vertexBody)
  shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', fragmentHead)
  shader.fragmentShader = inject(shader.fragmentShader, '#include <clipping_planes_fragment>', holeBody)
  shader.fragmentShader = inject(shader.fragmentShader, '#include <normal_fragment_maps>', fragmentBody)
}

/** Flat-shaded vertex-coloured Phong plus wind-blown ripples (±8% luminance) on flat sand and sandstone strata on steep banks. */
export function createSandTerrainMaterial(): THREE.MeshPhongMaterial {
  const material = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true })
  material.onBeforeCompile = patchSandShader
  material.customProgramCacheKey = () => 'desert-sand-ripples'
  return material
}
