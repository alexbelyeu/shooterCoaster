import * as THREE from 'three'
import { DARKNESS } from '@/track/darkSection.hot'
import { withPetrify } from '@/effects/petrifyShader'
import type { ChainLight } from '../../shared/chainLight.hot'
import { valueNoiseGlsl } from '../../shared/noiseGlsl'
import { FLAME, HALL, PIT } from './blockout'
import { GYM_SCALE } from './scale'
import { FIRE_LIGHT, FLOOR, GRIME, STRIP_LIGHTS, stripLightXs, stripLightY } from './config'
import { FLAME_TOP, fireLightSource } from './flameFire'
import { PATHS } from './floorPaths'

/**
 * The hall's grime and light (#593, "spectacularly Bushwick"), patched into the hall's, the floor's and the
 * holds' materials: blotchy grime, drips down the walls, dark boot grime along every wall's foot, chalk smudges
 * at hand height, the roof's half of the hall falling into shadow, and a warm pool under each strip-light
 * fixture (`STRIP_LIGHTS`), so the light falls in pools with darker corners between them rather than a flat fill;
 * and the Flame's fire (#599): its flickering light on everything round it (`FIRE_LIGHT`, the shared `FIRE_FLICKER`
 * uniform `FlameFire` sets each frame) and soot over its top. In the Training Area's dark cave (#752, `DARKNESS`) the
 * strip lights' pools go out, a faint blacklight fills the dark and the holds glow in their own colours.
 * Worked in blockout metres from world position; every term is bounded, so the output stays finite (#344).
 */

const f = (n: number) => n.toFixed(4)
/** 1 / r², to six significant figures (`f`'s four decimals would round 1 / 11² by 0.4%). */
const invSquare = (r: number) => (1 / (r * r)).toPrecision(6)
/** The strip-light rows' spacing: they are evenly spaced (`config.test.ts`), so the nearest row is a snap. */
const ROW_GAP = STRIP_LIGHTS.rows[1] - STRIP_LIGHTS.rows[0]
const glslColor = (hex: string) => {
  const c = new THREE.Color(hex)
  return `vec3(${f(c.r)}, ${f(c.g)}, ${f(c.b)})`
}

const fire = fireLightSource()
/** The Flame's foot in the hall (blockout metres): `FLAME_TOP.y` is above it, `vGrimePos.y` absolute. */
const flameBase = FLAME.piece.base
const fireCos = Math.cos((fire.rot * Math.PI) / 180)
const fireSin = Math.sin((fire.rot * Math.PI) / 180)

/** The fire light's level, 0.5..1 (`fireFlicker`): one uniform shared by every patched material, set by `FlameFire` each frame. */
export const FIRE_FLICKER = { value: 1 }

/** The strip lights' level, 1 = the house lights on; after hours (a Night Ride, `GymFeatures`) only the work lights' share is left. */
export const HOUSE_LIGHTS = { value: 1 }

/**
 * A long chain turns the hall into a finals night (#2687): the strip lights go down to blue, fittings (`GymFeatures`)
 * and pools alike, and the cave's blacklight comes up; the blue route lights, a quarter of the hall higher with each
 * milestone, and by 50 every other hold has faded to grey, so the walls behind the enemies are calmer than with no chain.
 */
export const chainLight: ChainLight = { lit: { value: 0 }, at: [0, 0.25, 0.5, 0.75, 1] }

/** The strip lights' tint: one blue all over the hall, no enemy's colour, so what is behind the enemies stays even. */
export const partyGlsl = /* glsl */ `
uniform float uParty;
vec3 party(vec3 light) {
  return mix(light, vec3(0.12, 0.6, 2.2), uParty);
}
`

/** 0..1: the Starr's end of the hall muted to a dark, even backdrop, so the Medusa stands out from it while she fights (#2326). */
export const BACKDROP = { value: 0 }

const vertexHead = /* glsl */ `
varying vec3 vGrimePos;
`

const vertexBody = /* glsl */ `
{
  vec4 grimeWorld = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  grimeWorld = instanceMatrix * grimeWorld;
  #endif
  grimeWorld = modelMatrix * grimeWorld;
  vGrimePos = vec3(grimeWorld.x / ${f(GYM_SCALE)} + ${f(HALL.w / 2)}, grimeWorld.y / ${f(GYM_SCALE)}, grimeWorld.z / ${f(GYM_SCALE)} + ${f(HALL.d / 2)});
}
`

/** The dark cave's blacklight (#752): the pools it leaves of the strip lights', its violet fill, the holds' glow. */
const BLACKLIGHT = { pools: 0.1, fill: '#5a3cff', fillStrength: 0.12, holdGlow: 1.3 } as const

const fragmentHead = /* glsl */ `
varying vec3 vGrimePos;
uniform float uFireFlicker;
uniform float uDarkness;
uniform float uHouseLights;
uniform float uBackdrop;
${partyGlsl}
${valueNoiseGlsl}
// A hall point in the Flame's own frame: along its length, up, across it
vec3 fireLocal(vec3 p) {
  vec2 d = p.xz - vec2(${f(fire.x)}, ${f(fire.z)});
  return vec3(d.x * ${f(fireCos)} - d.y * ${f(fireSin)}, p.y, d.x * ${f(fireSin)} + d.y * ${f(fireCos)});
}
// Signed distance to a rect (min x, min z, max x, max z): negative inside
float rectDistance(vec2 p, vec4 r) {
  vec2 d = abs(p - (r.xy + r.zw) * 0.5) - (r.zw - r.xy) * 0.5;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}
float grimeFbm(vec2 p) {
  return 0.55 * vnoise(p) + 0.3 * vnoise(p * 2.13 + 5.7) + 0.15 * vnoise(p * 4.37 + 11.3);
}
`

/** Height (m) above the floor under a point: the main floor at 0, the pit's below it. */
const heightAboveFloor = /* glsl */ `
  float inPit = step(${f(PIT.minX)}, vGrimePos.x) * step(vGrimePos.x, ${f(PIT.maxX)}) * step(${f(PIT.minZ)}, vGrimePos.z) * step(vGrimePos.z, ${f(PIT.maxZ)});
  float grimeH = vGrimePos.y - inPit * ${f(PIT.floorY)};
`

/**
 * The world-space normal, turned once from the view-space `normal` three has just worked out (#1156): the surfaces,
 * pools and firelight all compare it with world directions, rather than turning each direction into view space.
 */
const worldNormal = 'vec3 grimeWorldN = inverseTransformDirection(normal, viewMatrix);'

/** Faces' orientation in the world. */
const orientation = /* glsl */ `
  float upness = grimeWorldN.y;
  float facesX = abs(grimeWorldN.x);
  float vertical = 1.0 - smoothstep(0.5, 0.8, abs(upness));
  vec2 grimeUv = mix(vGrimePos.xz, facesX > 0.7 ? vGrimePos.zy : vGrimePos.xy, step(0.5, vertical));
`

const hallFragment = /* glsl */ `
{
  ${heightAboveFloor}
  ${orientation}
  // Each term's noise is read only where its mask is non-zero (#1149): the hall fills the frame, so every
  // pixel skipped is the frame's cost; the masks are the terms' own, so the output is the same.
  float blotch = smoothstep(0.42, 0.82, grimeFbm(grimeUv * 0.3));
  float drips = 0.0;
  float foot = 0.0;
  float chalk = 0.0;
  if (vertical > 0.0) {
    drips = smoothstep(0.5, 0.78, vnoise(vec2(grimeUv.x * 2.6, grimeUv.y * 0.09)) * (0.6 + 0.6 * vnoise(grimeUv * 0.4 + 3.1))) * vertical;
    foot = (1.0 - smoothstep(0.0, ${f(GRIME.footHeight)}, grimeH)) * vertical;
    chalk = smoothstep(0.8, 1.6, grimeH) * (1.0 - smoothstep(5.0, 9.0, grimeH)) * vertical;
    if (chalk > 0.0) chalk *= smoothstep(0.64, 0.82, vnoise(grimeUv * 1.4 + 7.0));
  }
  float floorStain = smoothstep(0.7, 0.95, upness);
  if (floorStain > 0.0) floorStain *= smoothstep(0.45, 0.85, grimeFbm(vGrimePos.xz * 0.5 + 21.0));
  vec3 c = diffuseColor.rgb * (1.0 - ${f(GRIME.blotch)} * blotch - ${f(GRIME.drips)} * drips - ${f(GRIME.foot)} * foot - ${f(GRIME.floorStain)} * floorStain);
  c = mix(c, ${glslColor(GRIME.chalk)}, ${f(GRIME.chalkSmudge)} * chalk);
  // Soot over the Flame's top, patchy, thickest where the fire licks over its lip
  vec3 flameLocal = fireLocal(vGrimePos);
  float onFlame = (1.0 - smoothstep(${f(FLAME_TOP.halfLength)}, ${f(FLAME_TOP.halfLength + 0.6)}, abs(flameLocal.x))) * (1.0 - smoothstep(${f(FLAME_TOP.halfWidth)}, ${f(FLAME_TOP.halfWidth + 0.6)}, abs(flameLocal.z)));
  float soot = onFlame * smoothstep(${f(flameBase + FLAME_TOP.y * 0.35)}, ${f(flameBase + FLAME_TOP.y * 0.9)}, vGrimePos.y) * (1.0 - smoothstep(${f(flameBase + FLAME_TOP.y + 0.3)}, ${f(flameBase + FLAME_TOP.y + 1)}, vGrimePos.y));
  if (soot > 0.0) soot *= 0.45 + 0.55 * grimeFbm(grimeUv * 0.9 + 13.0);
  c = mix(c, ${glslColor(FIRE_LIGHT.soot)}, ${f(FIRE_LIGHT.sootAmount)} * soot);
  c *= mix(1.0, ${f(GRIME.roofShade)}, smoothstep(${f(HALL.h * 0.4)}, ${f(HALL.h * 0.95)}, vGrimePos.y));
  diffuseColor.rgb = c;
}
`

/** Signed distance (m) from a hall point to the nearest walkway: negative on one. */
const pathDistance = PATHS.map((r) => `rectDistance(vGrimePos.xz, vec4(${f(r.minX)}, ${f(r.minZ)}, ${f(r.maxX)}, ${f(r.maxZ)}))`).reduce((a, b) => `min(${a}, ${b})`)

/**
 * The floor's padded mats (#668), before its grime: a grid of mats, each a shade off its neighbours with a soft
 * sheen, its edge rounding down into a black seam; the walkways flat black between the mats' edges. Seams and
 * bevels fade to their average where a pixel spans more than they do, so the far floor doesn't shimmer.
 */
const matFragment = /* glsl */ `
{
  vec2 floorXz = vGrimePos.xz;
  float pixel = max(max(fwidth(floorXz.x), fwidth(floorXz.y)), 1e-4);
  vec2 cell = floor(floorXz / ${f(FLOOR.tile)});
  vec2 inTile = floorXz - cell * ${f(FLOOR.tile)};
  vec2 toEdge = min(inTile, ${f(FLOOR.tile)} - inTile);
  float pathD = ${pathDistance};
  float onMainFloor = 1.0 - smoothstep(0.2, 0.4, abs(vGrimePos.y));
  float path = (1.0 - smoothstep(-pixel, pixel, pathD)) * onMainFloor;
  float edge = min(min(toEdge.x, toEdge.y), mix(1e3, max(pathD, 0.0), onMainFloor));
  float far = smoothstep(${f(FLOOR.seamWidth)}, ${f(FLOOR.bevel * 2)}, pixel);
  float seam = mix(1.0 - smoothstep(${f(FLOOR.seamWidth)} - pixel, ${f(FLOOR.seamWidth)} + pixel, edge), ${f((2 * FLOOR.seamWidth) / FLOOR.tile)}, far);
  float bevel = mix(smoothstep(${f(FLOOR.seamWidth)}, ${f(FLOOR.seamWidth + FLOOR.bevel)}, edge), ${f(1 - FLOOR.bevel / FLOOR.tile)}, far);
  float tint = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
  float sheen = 0.93 + 0.12 * vnoise(floorXz * 0.6 + cell * 3.7);
  vec3 mat = ${glslColor(FLOOR.mat)} * (1.0 - ${f(FLOOR.shade)} * tint) * sheen * mix(0.7, 1.0, bevel);
  mat = mix(mat, ${glslColor(FLOOR.seam)}, seam);
  diffuseColor.rgb = mat;
  if (path > 0.0) diffuseColor.rgb = mix(mat, ${glslColor(FLOOR.path)} * (0.85 + 0.3 * vnoise(floorXz * 1.7 + 4.2)), path);
}
`

/**
 * The nearest strip-light fixture's warm pool, lit like a downlight with some spill up onto the roof: falls off with distance, only on faces turned to it.
 * A fixture is a strip along x, so a face turned along x under it (Alaska-S's flank, #2094) sees the strip's end on its side: the
 * nearest point alone sits straight above such a face and left it unlit, black against the lit walls round it.
 */
const poolFragment = /* glsl */ `
{
  float lampMid = clamp(vGrimePos.x, ${f(stripLightXs[0])}, ${f(stripLightXs[stripLightXs.length - 1])});
  lampMid = floor(lampMid / ${f(STRIP_LIGHTS.spacing)} + 0.5) * ${f(STRIP_LIGHTS.spacing)};
  float lampX = lampMid + clamp(vGrimePos.x - lampMid, ${f(-STRIP_LIGHTS.length / 2)}, ${f(STRIP_LIGHTS.length / 2)});
  float lampZ = clamp(floor((vGrimePos.z - ${f(STRIP_LIGHTS.rows[0])}) / ${f(ROW_GAP)} + 0.5) * ${f(ROW_GAP)} + ${f(STRIP_LIGHTS.rows[0])}, ${f(STRIP_LIGHTS.rows[0])}, ${f(STRIP_LIGHTS.rows[STRIP_LIGHTS.rows.length - 1])});
  vec3 toLamp = vec3(lampX, ${f(stripLightY)}, lampZ) - vGrimePos;
  float dist2 = max(dot(toLamp, toLamp), 0.25);
  float invDist = inversesqrt(dist2);
  float dirY = toLamp.y * invDist;
  float facing = max(dot(grimeWorldN, toLamp), 0.0) * invDist;
  vec3 toEnd = vec3(lampMid + sign(grimeWorldN.x) * ${f(STRIP_LIGHTS.length / 2)} - vGrimePos.x, toLamp.yz);
  facing = max(facing, max(dot(grimeWorldN, toEnd), 0.0) * inversesqrt(max(dot(toEnd, toEnd), 0.25)));
  float cone = smoothstep(0.35, 0.85, dirY) + ${f(STRIP_LIGHTS.uplight)} * smoothstep(0.0, 0.6, -dirY);
  float pool = ${f(STRIP_LIGHTS.pool)} * facing * cone / (1.0 + dist2 * ${invSquare(STRIP_LIGHTS.reach)});
  pool *= mix(1.0, ${f(BLACKLIGHT.pools)}, uDarkness) * uHouseLights;
  reflectedLight.directDiffuse += diffuseColor.rgb * (party(${glslColor(STRIP_LIGHTS.color)}) * pool + ${glslColor(BLACKLIGHT.fill)} * ${f(BLACKLIGHT.fillStrength)} * (1.0 + 1.5 * uParty) * uDarkness);
}
`

/** The Medusa's backdrop: the walls and holds at the Starr's end (x 0) lose their colours and most of their light. */
const backdropFragment = /* glsl */ `
{
  float muted = uBackdrop * (1.0 - smoothstep(14.0, 30.0, vGrimePos.x));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.055, 0.08), muted);
  totalEmissiveRadiance *= 1.0 - muted;
}
`

/** The fire's flickering light from the nearest point of its source; within its shell the flames are on the surface, lighting it whichever way it faces. */
const fireFragment = /* glsl */ `
{
  vec3 local = fireLocal(vGrimePos);
  vec3 toFire = vec3(clamp(local.x, ${f(-fire.halfLength)}, ${f(fire.halfLength)}), clamp(local.y, ${f(fire.minY)}, ${f(fire.maxY)}), 0.0) - local;
  float dist2 = max(dot(toFire, toFire), 0.25);
  float invDist = inversesqrt(dist2);
  vec3 worldToFire = vec3(toFire.x * ${f(fireCos)} + toFire.z * ${f(fireSin)}, toFire.y, -toFire.x * ${f(fireSin)} + toFire.z * ${f(fireCos)});
  float facing = max(dot(grimeWorldN, worldToFire), 0.0) * invDist;
  facing = mix(1.0, facing, smoothstep(${f(FIRE_LIGHT.shell)}, ${f(FIRE_LIGHT.shell + 2)}, dist2 * invDist));
  float fireLight = ${f(FIRE_LIGHT.strength)} * clamp(uFireFlicker, 0.0, 1.5) * facing / (1.0 + dist2 * ${invSquare(FIRE_LIGHT.reach)});
  reflectedLight.directDiffuse += diffuseColor.rgb * ${glslColor(FIRE_LIGHT.color)} * fireLight;
}
`

/** Holds: chalk caked on their tops, where hands go, patchy; in the dark, fluorescent under the blacklight, the chalk too. */
const holdFragment = /* glsl */ `
{
  ${orientation}
  float caked = smoothstep(0.0, 0.7, upness);
  if (caked > 0.0) caked *= smoothstep(0.3, 0.7, vnoise(vGrimePos.xy * 9.0 + vGrimePos.zz * 5.0));
  // The blue holds are the chain's route: theirs is the one hold colour with no red in it and full blue
  float route = step(diffuseColor.r, 0.1) * step(0.9, diffuseColor.b);
  float faded = min(2.0 * uParty, 1.0) * (1.0 - route);
  vec3 plastic = mix(diffuseColor.rgb, vec3(0.12), faded);
  diffuseColor.rgb = mix(plastic, ${glslColor(GRIME.chalk)}, ${f(GRIME.holdChalk)} * caked);
  totalEmissiveRadiance += (plastic * plastic * 1.6 + 0.12 * caked * (1.0 - faded)) * ${f(BLACKLIGHT.holdGlow)} * uDarkness;
  totalEmissiveRadiance += vec3(0.0, 0.2, 1.2) * route * smoothstep(0.0, 1.0, uParty * ${f(HALL.h)} - vGrimePos.y);
}
`

/**
 * The hall's sky light, per vertex (#1149, #1153): at the hall's roughness (0.9) three bends the reflection 81% of the
 * way to the normal and reads the env map at its blurriest, which is the irradiance's own look-up over pi; and the
 * irradiance is a function of the normal alone. The hall is flat-shaded and its normals are its faces' (`buildHall`),
 * so each face's three vertices read the same value the face's pixels would: the env map is read per vertex, not per
 * pixel, on the surface that fills the frame. The vertex stage gets the cube-UV atlas' defines three gives only the
 * fragment stage (`cubeUvDefines`, three's own `generateCubeUVSize`).
 */
const hallEnvVertexHead = /* glsl */ `
varying vec3 vHallIrradiance;
#ifdef HALL_ENV_CUBE_UV
#define ENVMAP_TYPE_CUBE_UV
uniform sampler2D envMap;
uniform float envMapIntensity;
uniform mat3 envMapRotation;
#include <cube_uv_reflection_fragment>
#endif
`

const hallEnvVertex = /* glsl */ `
#ifdef HALL_ENV_CUBE_UV
vHallIrradiance = PI * textureCubeUV( envMap, envMapRotation * inverseTransformDirection( transformedNormal, viewMatrix ), 1.0 ).rgb * envMapIntensity;
#else
vHallIrradiance = vec3( 0.0 );
#endif
`

const hallEnvFragment = /* glsl */ `
#if defined( RE_IndirectDiffuse ) && defined( USE_ENVMAP ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV )
  iblIrradiance += vHallIrradiance;
  #if defined( RE_IndirectSpecular )
  radiance += vHallIrradiance * RECIPROCAL_PI;
  #endif
#endif
`

/** Three's `CUBEUV_*` defines for an env atlas `height` texels tall (`WebGLProgram` `generateCubeUVSize`). */
function cubeUvDefines(height: number): string {
  const maxMip = Math.log2(height) - 2
  const texelWidth = 1 / (3 * Math.max(2 ** maxMip, 7 * 16))
  return `#define HALL_ENV_CUBE_UV\n#define CUBEUV_TEXEL_WIDTH ${texelWidth}\n#define CUBEUV_TEXEL_HEIGHT ${1 / height}\n#define CUBEUV_MAX_MIP ${maxMip}.0\n`
}

const inject = (source: string, chunk: string, extra: string) => source.replace(chunk, `${chunk}\n${extra}`)

function patch(material: THREE.Material, key: string, surface: string, pool: boolean, cheapEnv = false): void {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = inject(shader.vertexShader, '#include <common>', vertexHead)
    shader.vertexShader = inject(shader.vertexShader, '#include <begin_vertex>', vertexBody)
    shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', fragmentHead)
    shader.fragmentShader = inject(shader.fragmentShader, '#include <normal_fragment_maps>', `${worldNormal}\n${surface}\n${backdropFragment}`)
    if (cheapEnv) {
      const atlas = shader.envMap && shader.envMapCubeUVHeight !== null ? cubeUvDefines(shader.envMapCubeUVHeight) : ''
      shader.vertexShader = inject(shader.vertexShader, '#include <common>', atlas + hallEnvVertexHead)
      shader.vertexShader = inject(shader.vertexShader, '#include <defaultnormal_vertex>', hallEnvVertex)
      shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', 'varying vec3 vHallIrradiance;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_maps>', hallEnvFragment)
    }
    if (pool) shader.fragmentShader = inject(shader.fragmentShader, '#include <lights_fragment_end>', `${poolFragment}\n${fireFragment}`)
    shader.uniforms.uFireFlicker = FIRE_FLICKER
    shader.uniforms.uDarkness = DARKNESS
    shader.uniforms.uHouseLights = HOUSE_LIGHTS
    shader.uniforms.uBackdrop = BACKDROP
    shader.uniforms.uParty = chainLight.lit
  }
  material.customProgramCacheKey = () => key
  // The Medusa's stare turns every patched surface of the hall to stone (#1395).
  withPetrify(material)
}

/** The hall's painted solid: grime, drips, chalk, roof shade, the strip lights' pools and the firelight, its sky reflection from its irradiance. */
export function withHallGrime<M extends THREE.Material>(material: M): M {
  patch(material, 'gym-hall-grime', hallFragment, true, true)
  return material
}

/** The hall's floor (the terrain): padded mats and black walkways under the same grime, pools and firelight, in flat-shaded Phong like every terrain. */
export function createGymFloorMaterial(): THREE.MeshPhongMaterial {
  const material = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 8 })
  patch(material, 'gym-floor-mats', `${matFragment}\n${hallFragment}`, true)
  return material
}

/** The holds: chalk on their tops, and the pools and firelight so a hold catches the light like the wall it sits on. */
export function withHoldChalk<M extends THREE.Material>(material: M): M {
  patch(material, 'gym-hold-chalk', holdFragment, true)
  return material
}
