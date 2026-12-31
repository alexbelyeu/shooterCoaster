import { ADDITIVE } from '@/levels/environments/shared/lampGlow'
import * as THREE from 'three'
import { GHOST_GLOW } from '@/entities/enemies/enemyPalette'
import { CART_LOOP, FLOOR_Y, LAKE, LAKE_SURFACE, ORE_STAMP, STATION_Z, STOPE } from './config'
import { FLOOR_MAP_SIZE, HEART_LIGHT, WAKER_LIGHT } from './caveShell'
import { GEODE_SONG } from './singingGeode'
import { valueNoiseGlsl } from '@/levels/environments/shared/noiseGlsl'
import type { ChainLight } from '../../shared/chainLight.hot'
import { patchShader } from '../../shared/patchShader'

/** A number as GLSL writes a float. */
const f = (n: number) => n.toFixed(2)

// The Haunted Mine's patched materials (#1340): the lake's mirror, its misty surface, and the points that glow and drip.
//
// The mirror is no reflection pass. The crystals and the lanterns' glow have mirrored copies under the water (y flipped
// about its surface); each copy's fragment finds where the ray from the camera through it meets the surface, is dropped
// when that is off the lake, and takes the surface's depth there, so whatever stands between the rider and the water
// still hides it, and the lake bed under the water never does.

/** The floor's middling slab, world units across: a heavy one grows to twice it, its light neighbours to chips. */
const SLAB = '36.0'

/** A long chain turns the cave to crystal: a slab of the floor and a seam in the rock in four with each milestone, the crystals brighter. */
export const chainLight: ChainLight = { lit: { value: 0 }, at: [0, 1, 2, 3, 4] }
/** The floor's own glow (linear), so the rock keeps its form in the drift and the cavern, which ride dark (`darkSections`, #2030). */
const FLOOR_GLOW = '.1,.065,.09'

/** The floor's rock fades out down a slope from this height, black by the other: the lake bed, or slabs paved the water; the stope has a light of its own. */
const SUNK = { from: FLOOR_Y - 4, black: FLOOR_Y - 28 } as const

/** How far in from the shore (in `lakeDepthShare`) the mirror fades up to full. */
const SHORE_FADE = '0.08'
/** The mirrored crystals' share of their own colour: the black water keeps most of it. */
const CRYSTAL_MIRROR = 0.55
/** The mirrored timbers' share: more, as they are duller to start with. */
const TIMBER_MIRROR = 0.8

/** `uLake`: the lake's ellipse (centre x, z, radii); `uLakeSurface`: the water's height and its shore's share. */
function lakeUniforms() {
  return {
    uLake: { value: new THREE.Vector4(LAKE.x, LAKE.z, LAKE.rx, LAKE.rz) },
    uLakeSurface: { value: new THREE.Vector2(LAKE_SURFACE.y, LAKE_SURFACE.shore) },
  }
}

// `lakeMirror(world)`: where the camera's ray through mirrored point `world` meets the water (xyz), and how much of the
// mirror shows there (w: 1 well inside the shore, 0 off the lake, from under it, or for a sunk part, which mirrors to above
// the water). `surfaceDepth` is that point's NDC depth.
const MIRROR_GLSL = /* glsl */ `
uniform vec4 uLake;
uniform vec2 uLakeSurface;
vec4 lakeMirror(vec3 world) {
  vec3 ray = world - cameraPosition;
  if (cameraPosition.y <= uLakeSurface.x || world.y >= uLakeSurface.x) return vec4(0.0);
  vec3 surface = cameraPosition + ray * ((uLakeSurface.x - cameraPosition.y) / ray.y);
  float share = 1.0 - length((surface.xz - uLake.xy) / uLake.zw);
  return vec4(surface, smoothstep(uLakeSurface.y, uLakeSurface.y + ${SHORE_FADE}, share));
}
float surfaceDepth(vec3 surface) {
  vec4 clip = projectionMatrix * viewMatrix * vec4(surface, 1.0);
  return clip.z / clip.w;
}
`

// Instances with a mirrored copy under the lake (`aMirror` 1): the copy shows only where the water is, `mirrorShow` of it
// (1 for the real ones), at the surface's depth.
const MIRRORED_VERTEX = {
  common: /* glsl */ `attribute float aMirror;
varying float vMirror;
varying vec3 vMirrorWorld;`,
  project_vertex: /* glsl */ `vMirror = aMirror;
vec4 mirrorWorld = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
mirrorWorld = instanceMatrix * mirrorWorld;
#endif
vMirrorWorld = (modelMatrix * mirrorWorld).xyz;`,
}
const MIRRORED_FRAGMENT = {
  common: /* glsl */ `uniform mat4 projectionMatrix;\nvarying float vMirror;\nvarying vec3 vMirrorWorld;\n${MIRROR_GLSL}`,
  clipping_planes_fragment: (share: number) => /* glsl */ `float mirrorShow = 1.0;
gl_FragDepth = gl_FragCoord.z;
if (vMirror > 0.5) {
  vec4 lake = lakeMirror(vMirrorWorld);
  if (lake.w <= 0.0) discard;
  mirrorShow = lake.w * ${share};
  gl_FragDepth = 0.5 * surfaceDepth(lake.xyz) + 0.5;
}`,
}

// `shiftGlow(aCatch)`: how lit a lantern is by the Ghost Shift (#1411) with the rider `uShift` along the track: -1 a lantern
// that was never out (`aCatch` < 0), 0 still cold, a 2.5x flare as the shift's front reaches it settling over 120 units, then 1.
const SHIFT_GLSL = /* glsl */ `
uniform float uShift;
float shiftGlow(float c) {
  if (c < 0.0) return -1.0;
  if (uShift < c) return 0.0;
  return 1.0 + 1.5 * max(0.0, 1.0 - (uShift - c) / 120.0);
}
`

/**
 * A timber's top drops into shadow as the car reaches it: its full colour from 170 away, 0.3 of it within 50, coming
 * on from 8 to 24 above the rider's eye. In full lamplight the caps and the heads of the posts flashed bright against the black
 * roof as each went over (#2921). Lower down it keeps its light: a dark post flashes just as hard against the lit floor.
 * Then it glows 0.65 of that colour. At half, the drift's posts the car brushes past at the frame's edge read the navy of
 * the cave behind them and flickered as they passed (#2195).
 */
const TIMBER_COLOR = /* glsl */ `vec3 ray = vMirrorWorld - cameraPosition;
diffuseColor.rgb *= mirrorShow * (1.0 - 0.7 * smoothstep(8.0, 24.0, ray.y) * smoothstep(-170.0, -50.0, -length(ray)));
totalEmissiveRadiance += diffuseColor.rgb * 0.65;`

/**
 * The timbers, rails and ore (#2173): lit like any prop, and glowing (`TIMBER_COLOR`) in their own instance colour too, which
 * carries the lanterns' baked light (`timberLight`), so a post by a lantern reads warm in the dark and none goes black
 * against the rock. What stands in the lake has its mirror in it (#2776).
 */
export function timberMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true })
  patchShader(material, 'mine-timber', lakeUniforms(), MIRRORED_VERTEX, {
    common: MIRRORED_FRAGMENT.common,
    clipping_planes_fragment: MIRRORED_FRAGMENT.clipping_planes_fragment(TIMBER_MIRROR),
    color_fragment: TIMBER_COLOR,
  })
  return material
}

/** The lanterns' bodies: a cold one (`aCatch` ≥ 0) is dead iron and dark glass until the Ghost Shift reaches it, then burns the ghost lanterns' green. */
export function lanternMaterial(uShift: { value: number }): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.6, 1.6, 1.6) })
  const flame = new THREE.Color(GHOST_GLOW)
  patchShader(material, 'mine-lantern', { uShift, uFlame: { value: flame } }, {
    common: /* glsl */ `attribute float aCatch;\nvarying float vShift;\n${SHIFT_GLSL}`,
    begin_vertex: /* glsl */ `vShift = shiftGlow(aCatch);`,
  }, {
    common: /* glsl */ `uniform vec3 uFlame;
varying float vShift;`,
    color_fragment: /* glsl */ `if (vShift >= 0.0) {
  float glass = smoothstep(0.25, 0.6, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)));
  diffuseColor.rgb = mix(diffuseColor.rgb * 0.1, uFlame * vShift * 1.4, glass * min(vShift, 1.0));
}`,
  })
  return material
}

/**
 * The cave shell's rock (its mesh sits at the origin, so `transformed` is the world position): far rock sinks into a cold
 * haze, paler low down than under the roof, so it never reads as near, and broken crystal seams ~180 units apart (`s`)
 * glint, gold in the workings and blue past them, until a long chain lights them (#2731).
 * The Mine Wyrm's bare heart lights it violet (`HEART_LIGHT`), a waking crystal ice blue about itself (`WAKER_LIGHT`). `day`: the haze is pale dust in the lamps.
 */
export function rockMaterial(day: boolean): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })
  patchShader(material, day ? 'mine-rock-day' : 'mine-rock', { uGem: chainLight.lit, uHeart: HEART_LIGHT, uWaker: WAKER_LIGHT }, {
    common: 'varying vec3 vRock;',
    begin_vertex: 'vRock = transformed;',
  }, {
    common: `uniform float uGem;\nuniform float uHeart;\nuniform vec4 uWaker;\nvarying vec3 vRock;\n${valueNoiseGlsl}`,
    color_fragment: /* glsl */ `{
vec2 q = vRock.xz + vRock.y * vec2(0.7, -0.6);
diffuseColor.rgb *= 0.75 + 0.3 * (vnoise(q * 0.05) + 0.6 * vnoise(q.yx * 0.17));
vec3 rock = diffuseColor.rgb;
vec3 heart = uHeart * (diffuseColor.rgb * vec3(2.5, 1.2, 3.0) + vec3(0.13, 0.025, 0.2));
float away = smoothstep(700.0, 3000.0, distance(vRock, cameraPosition));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${day ? '0.07, 0.075, 0.1' : '0.02, 0.05, 0.13'}) * (1.0 - ${day ? '0.4' : '0.9'} * smoothstep(0.0, 650.0, vRock.y)), 0.7 * away);
diffuseColor.rgb += heart * (1.0 - 0.4 * away);
diffuseColor.rgb += uWaker.w * (1.0 - smoothstep(300.0, 1900.0, distance(vRock, uWaker.xyz))) * (rock * vec3(1.0, 4.0, 5.0) + vec3(0.01, 0.12, 0.16));
float s = dot(q, vec2(0.003, 0.0045)) + 1.2 * vnoise(q * 0.004) + 0.1 * vnoise(q * 0.02);
float seam = floor(s);
float off = abs(s - seam - 0.5);
float run = smoothstep(0.45, 0.7, vnoise(q.yx * 0.005 + seam * 7.0));
float px = fwidth(s);
float core = clamp((0.05 * run - off) / px + 0.5, 0.0, 1.0) * min(1.0, 0.1 * run / px);
float lit = clamp(uGem - 4.0 * hash(vec2(seam, 3.0)), 0.0, 1.0);
diffuseColor.rgb += mix(vec3(1, 0.5, 0.12), vec3(0.12, 0.6, 0.8), smoothstep(-900.0, -300.0, vRock.x)) * (1.0 - 0.5 * away)
  * (core * (0.5 + hash(floor(q * 0.04))) * (0.06 + 0.5 * lit) + 0.12 * lit * run * exp(-12.0 * off));
}`,
  })
  return material
}

/** The floor's baked light (`buildFloorLight`): the floor's material reads it, the Features that place the lights write it. */
export const FLOOR_LIGHT: { value: THREE.Texture | null } = { value: null }

/**
 * The cave's floor (#2257, #2863): split rock in slabs of every size, bent out of any grid, each tilted its own way so it catches
 * the light on its own (the muzzle flash too). The joins between them close up, crack or gape full of rubble, and long
 * fissures run across them; ochre and slate stain it, and wet patches catch the lanterns. South of the headframe it is worked
 * dirt with old sleepers sunk in it, under the ride; east of the drift crystal grows up through it.
 * Lit by `FLOOR_LIGHT` over `FLOOR_GLOW`, black down in the lake's bed (`SUNK`, #2776). The stope's walls are
 * courses of hewn blocks, warm under the rim and a steady cold blue at the bottom (#3179). What is narrower than a pixel fades out rather than shimmer.
 */
export function floorMaterial(): THREE.MeshPhongMaterial {
  const material = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, specular: 0x666666 })
  patchShader(material, 'mine-floor', { uFloorLight: FLOOR_LIGHT, uGem: chainLight.lit }, {
    common: 'varying vec2 vFloor;\nvarying float vFloorY;',
    begin_vertex: `vFloor = transformed.xz;\nvFloorY = transformed.y;`,
  }, {
    common: `uniform float uGem;\nuniform sampler2D uFloorLight;\nvarying vec2 vFloor;\nvarying float vFloorY;\n${valueNoiseGlsl}`,
    color_fragment: /* glsl */ `float dry = smoothstep(${f(SUNK.black)}, ${f(SUNK.from)}, vFloorY);
float stain = vnoise(vFloor * 0.007);
float dirt = smoothstep(800.0, 1000.0, vFloor.y + 200.0 * stain);
vec2 warp = vec2(vnoise(vFloor * 0.03), vnoise(vFloor.yx * 0.03));
vec2 cell = (vFloor + 45.0 * warp) / ${SLAB};
float blur = length(fwidth(cell));
vec2 lean, within, nearest = vec2(9.0);
float size;
for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
  vec2 id = floor(cell) + vec2(float(i), float(j));
  vec2 at = vec2(hash(id), hash(id + 31.7));
  vec2 off = cell - id - at;
  float h = fract(at.x * 9.0);
  float d = dot(off, off) - 0.8 * h * h;
  if (d < nearest.x) { nearest = vec2(d, nearest.x); lean = at; within = off; size = h; }
  else nearest.y = min(nearest.y, d);
}
float sharp = max(0.0, 1.0 - blur);
float bare = sharp * (1.0 - dirt);
vec2 tilt = (lean - 0.5) * bare;
float grain = vnoise(vFloor.yx * 0.5);
float close = max(0.0, 1.0 - 5.0 * blur);
float gape = smoothstep(0.3, 0.8, warp.y);
float crack = max(0.0, 1.0 - (nearest.y - nearest.x) / (0.06 + 0.4 * gape * gape + blur));
crack *= min(1.0, 3.0 * gape) - smoothstep(0.5, 0.6, grain) * gape * close;
crack = max(crack, 0.8 - abs(vnoise(cell.yx * 1.7) - 0.5) / (0.03 + 0.5 * blur)) * bare;
float wet = smoothstep(0.5, 0.75, vnoise(vFloor.yx * 0.011 + 40.0));
vec3 rock = mix(vec3(0.62, 0.6, 0.8), vec3(1.35, 0.95, 0.62), max(stain, dirt)) * max(0.3, 0.9 + dot(within + 0.4, tilt) + 0.5 * close * (vnoise(vFloor * 0.17) + grain - 1.0)) * (1.0 - 0.6 * crack) * dry;
rock *= 1.0 - 0.75 * dirt * close * step(abs(fract(vFloor.x * 0.04) - 0.5), 0.22) * step(abs(vFloor.y - ${STATION_Z}.0), 18.0);
diffuseColor.rgb *= rock;`,
    specularmap_fragment: 'specularStrength = (0.15 + wet * (1.0 - crack)) * dry;',
    normal_fragment_begin: /* glsl */ `normal = normalize(normal + (viewMatrix * vec4(tilt.x, 0.0, tilt.y, 0.0)).xyz * 0.8);`,
    emissivemap_fragment: /* glsl */ `vec3 pool = texture2D(uFloorLight, vFloor / ${FLOOR_MAP_SIZE}.0 + 0.5).rgb;
pool *= 0.1 + max(pool.r, pool.b);
float graze = 1.0 - abs(dot(normal, normalize(vViewPosition)));
totalEmissiveRadiance += rock * (vec3(${FLOOR_GLOW}) + pool * (0.18 + 0.4 * wet * graze));
float gem = mix(0.25 * uGem, clamp(uGem + bare * smoothstep(-700.0, -100.0, vFloor.x) - 4.0 * size, 0.0, 1.0), sharp);
float down = clamp((${FLOOR_Y}.0 - vFloorY) / ${STOPE.depth}.0, 0.0, 1.0);
float along = vFloor.x + vFloor.y;
float bed = vFloorY * 0.055 + 1.3 * vnoise(vec2(along * 0.018, 3.0));
float course = floor(bed);
float block = vnoise(vec2(along * 0.045 + 17.0 * course, course));
float ledge = min(1.0, 5.0 * (bed - course) * (1.0 - bed + course));
float hewn = (0.25 + 0.75 * ledge) * (0.45 + 0.6 * smoothstep(0.35, 0.6, block) + 0.35 * hash(vec2(course, 7.0)) + 0.4 * (grain - 0.5) * close);
totalEmissiveRadiance += (1.0 - dry) * step(vFloor.x, ${STOPE.x + STOPE.rx + 60}.0) * hewn * mix(vec3(0.095, 0.05, 0.06), vec3(0.01, 0.13, 0.17), down * down);
totalEmissiveRadiance += gem * dry * (1.0 - crack) * mix(vec3(0.35, 0.05, 0.9), vec3(0.05, 0.5, 0.7), lean.y) * (0.15 + 0.6 * abs(fract(3.0 * dot(within, normalize(tilt + 0.01))) - 0.5));`,
  })
  return material
}

/**
 * The Singing Geode's light on the crystals (#1413, `SingingGeode.tsx` writes it): `uSing` its centre and the wave's
 * front radius (w, -1 unsung), `uSingGlow` the cavern's glow behind the front, `uHum` the singing crystal's pulse (its
 * instances' `aSing`).
 */
export interface GeodeGlow {
  uSing: { value: THREE.Vector4 }
  uSingGlow: { value: number }
  uHum: { value: number }
}

/** The one glow the crystals' material reads and `SingingGeode` writes: a mechanic gets no props from the Features that build the crystals. */
export const GEODE_GLOW: GeodeGlow = { uSing: { value: new THREE.Vector4(0, 0, 0, -1) }, uSingGlow: { value: 0 }, uHum: { value: 0 } }

/** The crystals brighten as the wave's front passes, glow behind it, and the singing crystal pulses as it hums and blazes as it sings. */
const SING_GLSL = /* glsl */ `
if (uSing.w >= 0.0) {
  float singD = distance(vMirrorWorld, uSing.xyz);
  float singFront = (singD - uSing.w) / ${f(GEODE_SONG.waveWidth)};
  diffuseColor.rgb *= 1.0 + 2.4 * exp(-singFront * singFront) + 1.1 * uSingGlow * step(singD, uSing.w);
}
diffuseColor.rgb *= 1.0 + vSing * (1.8 * uHum + 2.5 * uSingGlow);`

/** The real crystals and (`aMirror` = 1) their mirrored copies: over white, so the bloom takes them. */
export function crystalMaterial(glow: GeodeGlow): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.5, 1.5, 1.5) })
  patchShader(material, 'mine-crystal', { ...lakeUniforms(), ...glow, uGem: chainLight.lit, uWaker: WAKER_LIGHT }, {
    common: `${MIRRORED_VERTEX.common}\nattribute float aSing;\nvarying float vSing;`,
    project_vertex: `${MIRRORED_VERTEX.project_vertex}\nvSing = aSing;`,
  }, {
    common: /* glsl */ `${MIRRORED_FRAGMENT.common}\nuniform float uGem;\nuniform vec4 uSing;\nuniform float uSingGlow;\nuniform float uHum;\nuniform vec4 uWaker;\nvarying float vSing;`,
    clipping_planes_fragment: MIRRORED_FRAGMENT.clipping_planes_fragment(CRYSTAL_MIRROR),
    color_fragment: /* glsl */ `${SING_GLSL}\ndiffuseColor.rgb *= mirrorShow * (1.0 + 0.2 * uGem + 1.2 * uWaker.w * step(distance(vMirrorWorld, uWaker.xyz), 250.0));`,
  })
  return material
}

/** What each point of `minePointsMaterial` is (its `aKind`). */
export const POINT_KIND = { glow: 0, mirroredGlow: 1, drip: 2 } as const

/** A drip hangs from its source this share of its cycle, then falls. */
const DRIP_HANG = 0.6
/**
 * A lantern's glow fades out between these distances from the eye (#1465): passed at arm's length (the lamp room's sets,
 * a lantern each side over the car), the sprite would fill the upper screen for a step and go, a strobe at each set.
 */
const GLOW_NEAR = { gone: 35, full: 100 } as const

/**
 * The cave's points, one additive draw: the lanterns' glow, its mirror in the lake, and the drips (`aDrip`: fall, cycle
 * seconds, phase), each its own colour (`color`) and size (`aSize` times `size`), the drips on `uTime`'s clock, the glow
 * faded near the eye (`GLOW_NEAR`).
 */
export function minePointsMaterial(
  map: THREE.Texture, size: number, uTime: { value: number }, uShift: { value: number },
): THREE.PointsMaterial {
  const material = new THREE.PointsMaterial({
    map,
    size,
    vertexColors: true,
    sizeAttenuation: true,
    ...ADDITIVE,
  })
  patchShader(material, 'mine-points', { ...lakeUniforms(), uTime, uShift }, {
    common: /* glsl */ `attribute float aKind;\nattribute float aSize;\nattribute vec3 aDrip;\nattribute float aCatch;\nuniform float uTime;\nvarying float vShow;\n${MIRROR_GLSL}${SHIFT_GLSL}`,
    begin_vertex: /* glsl */ `vShow = 1.0;
if (aKind > 1.5) {
  float cycle = fract(uTime / aDrip.y + aDrip.z);
  float fall = max(0.0, cycle - ${f(DRIP_HANG)}) / ${f(1 - DRIP_HANG)};
  transformed.y -= aDrip.x * fall * fall;
  vShow = smoothstep(0.0, 0.25, cycle) * (1.0 - smoothstep(0.85, 1.0, fall));
}`,
    fog_vertex: /* glsl */ `if (aKind < 0.5) vShow = smoothstep(${f(GLOW_NEAR.gone)}, ${f(GLOW_NEAR.full)}, length(mvPosition.xyz));
if (aKind > 0.5 && aKind < 1.5) {
  vec4 lake = lakeMirror((modelMatrix * vec4(transformed, 1.0)).xyz);
  vShow = lake.w;
  if (lake.w <= 0.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  else gl_Position.z = surfaceDepth(lake.xyz) * gl_Position.w;
}
vShow *= abs(shiftGlow(aCatch));
gl_PointSize *= aSize;`,
  }, {
    common: /* glsl */ `varying float vShow;`,
    color_fragment: /* glsl */ `diffuseColor *= vShow;`,
  })
  return material
}

/**
 * Set each frame (`ghostShift.hot.ts`): each ghost cart's place on its loop, four floats a cart (x, z, its heading's
 * cosine and sine, `cartPlaces`), and each stamp head's lift as a share of its drop (`stampLifts`).
 */
export type MachineUniforms = { uCart: { value: Float32Array }; uLift: { value: Float32Array } }


/**
 * The Ghost Shift's carts and stamp heads in one draw (#1411), each vertex moved by its `aPiece` so the scene keeps its
 * object budget (the still ore carts, wheel and pulleys ride along unmoved, without the ghosts' glow: `vGhost`); flat shaded, so its normals come from the moved positions and need no turning.
 */
export function machinesMaterial(uniforms: MachineUniforms) {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.8,
    flatShading: true,
    // Lit by their own ghost glow, which carries them in the cavern's dark
    emissive: GHOST_GLOW,
    emissiveIntensity: 0.3,
  })
  const carts = CART_LOOP.carts
  const moving = carts + ORE_STAMP.heads
  patchShader(material, 'mine-machines', uniforms, {
    common: /* glsl */ `attribute float aPiece;\nuniform vec4 uCart[${carts}];\nuniform float uLift[${ORE_STAMP.heads}];
varying float vGhost;`,
    begin_vertex: /* glsl */ `vGhost = step(aPiece, ${f(moving - 0.5)});
if (aPiece < ${f(carts - 0.5)}) {
  vec4 p = uCart[int(aPiece + 0.5)];
  transformed = vec3(p.z * transformed.x + p.w * transformed.z, transformed.y, p.z * transformed.z - p.w * transformed.x)
    + vec3(p.x, ${f(FLOOR_Y + 2)}, p.y);
} else if (vGhost > 0.5) {
  transformed.y += ${f(ORE_STAMP.drop)} * uLift[int(aPiece - ${f(carts - 0.5)})];
}`,
  }, {
    common: /* glsl */ `varying float vGhost;`,
    metalnessmap_fragment: /* glsl */ `metalnessFactor += 0.2 * (1.0 - vGhost);`,
    emissivemap_fragment: /* glsl */ `totalEmissiveRadiance *= vGhost;`,
  })
  return material
}

/**
 * The lake's surface: near black, see-through enough for its mirror, a thin mist drifting over it; looked at low across
 * it, it takes the lit roof's violet (`sheen`, a Fresnel stand-in for the rock's reflection, #2030), so it reads as water.
 * The car, low over the water, pushes a bow wave ahead that trails back either side (`WAKE`, #2776).
 */
const LAKE_LOOK = { water: 0x03060a, mist: 0x5a6478, sheen: 0x3a3266, opacity: 0.5, mistOpacity: 0.32, glint: 0x7fb4d8 } as const
/** The wake, in world units from the car: its bow `ahead`, trailing back `slope` along for each unit across, crests `crest` apart, gone `reach` out to the side. */
const WAKE = { ahead: 105, slope: 1.7, crest: 15, reach: 70 } as const

/** `uCar`: the car's place on the water (x, z) and its heading there (x, z); `uWake`: how strong its bow wave is (`wakeStrength`). */
export function lakeSurfaceMaterial(uTime: { value: number }, uCar: { value: THREE.Vector4 }, uWake: { value: number }): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ color: LAKE_LOOK.water, transparent: true, depthWrite: false })
  patchShader(material, 'mine-lake', { uTime, uCar, uWake, uGlint: { value: new THREE.Color(LAKE_LOOK.glint) }, uMist: { value: new THREE.Color(LAKE_LOOK.mist) }, uSheen: { value: new THREE.Color(LAKE_LOOK.sheen) } }, {
    common: /* glsl */ `varying vec3 vLakeWorld;`,
    project_vertex: /* glsl */ `vLakeWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
  }, {
    common: /* glsl */ `uniform float uTime;
uniform vec3 uMist;
uniform vec3 uSheen;
uniform vec3 uGlint;
uniform vec4 uCar;
uniform float uWake;
varying vec3 vLakeWorld;
${valueNoiseGlsl}`,
    color_fragment: /* glsl */ `vec2 vLakeXZ = vLakeWorld.xz;
float mist = vnoise(vLakeXZ * 0.006 + uTime * vec2(0.03, 0.012)) * vnoise(vLakeXZ * 0.015 - uTime * vec2(0.02, 0.045));
mist = smoothstep(0.12, 0.6, mist);
float grazing = 1.0 - normalize(cameraPosition - vLakeWorld).y;
float sheen = grazing * grazing * grazing;
diffuseColor.rgb = mix(mix(diffuseColor.rgb, uSheen, sheen), uMist, mist);
diffuseColor.a = ${f(LAKE_LOOK.opacity)} + sheen * ${f(1 - LAKE_LOOK.opacity)} * 0.6 + mist * ${f(LAKE_LOOK.mistOpacity)};
vec2 off = vLakeXZ - uCar.xy;
float across = abs(dot(off, vec2(-uCar.w, uCar.z)));
float behind = ${f(WAKE.ahead)} - dot(off, uCar.zw) - across * ${f(WAKE.slope)} + 14.0 * vnoise(vLakeXZ * 0.04) - 7.0;
float glint = 0.6 * pow(0.5 + 0.5 * cos(behind * ${(2 * Math.PI / WAKE.crest).toFixed(4)}), 3.0) * smoothstep(-6.0, 3.0, behind) * exp(-max(behind, 0.0) * 0.022)
  * (1.0 - smoothstep(${f(WAKE.reach * 0.4)}, ${f(WAKE.reach)}, across)) * uWake;
diffuseColor.rgb = mix(diffuseColor.rgb, uGlint, glint);
diffuseColor.a = max(diffuseColor.a, glint);`,
  })
  return material
}
