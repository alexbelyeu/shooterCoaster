import * as THREE from 'three'
import { GHOST_GLOW } from '@/entities/enemies/enemyPalette'
import { CART_LOOP, FLOOR_Y, LAKE, LAKE_SURFACE, ORE_STAMP } from './config'
import { GEODE_SONG } from './singingGeode'
import { valueNoiseGlsl } from '@/levels/environments/shared/noiseGlsl'

// The Haunted Mine's patched materials (#1340): the lake's mirror, its misty surface, and the points that glow and drip.
//
// The mirror is no reflection pass. The crystals and the lanterns' glow have mirrored copies under the water (y flipped
// about its surface); each copy's fragment finds where the ray from the camera through it meets the surface, is dropped
// when that is off the lake, and takes the surface's depth there, so whatever stands between the rider and the water
// still hides it, and the lake bed under the water never does.

/** How far in from the shore (in `lakeDepthShare`) the mirror fades up to full. */
const SHORE_FADE = 0.08
/** The mirrored crystals' share of their own colour: the black water keeps most of it. */
const CRYSTAL_MIRROR = 0.55

/** `uLake`: the lake's ellipse (centre x, z, radii); `uLakeSurface`: the water's height and its shore's share. */
function lakeUniforms() {
  return {
    uLake: { value: new THREE.Vector4(LAKE.x, LAKE.z, LAKE.rx, LAKE.rz) },
    uLakeSurface: { value: new THREE.Vector2(LAKE_SURFACE.y, LAKE_SURFACE.shore) },
  }
}

// `lakeMirror(world)`: where the camera's ray through mirrored point `world` meets the water (xyz), and how much of the
// mirror shows there (w: 0 off the lake or with the camera under it, 1 well inside the shore). `surfaceDepth` is that
// point's NDC depth.
const MIRROR_GLSL = /* glsl */ `
uniform vec4 uLake;
uniform vec2 uLakeSurface;
vec4 lakeMirror(vec3 world) {
  vec3 ray = world - cameraPosition;
  if (cameraPosition.y <= uLakeSurface.x || ray.y >= 0.0) return vec4(0.0);
  vec3 surface = cameraPosition + ray * ((uLakeSurface.x - cameraPosition.y) / ray.y);
  float share = 1.0 - length((surface.xz - uLake.xy) / uLake.zw);
  return vec4(surface, smoothstep(uLakeSurface.y, uLakeSurface.y + ${SHORE_FADE.toFixed(2)}, share));
}
float surfaceDepth(vec3 surface) {
  vec4 clip = projectionMatrix * viewMatrix * vec4(surface, 1.0);
  return clip.z / clip.w;
}
`

const after = (source: string, chunk: string, extra: string) => source.replace(chunk, `${chunk}\n${extra}`)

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
 * How much of its own colour a timber glows. At half, the drift's posts the car brushes past at the frame's edge read the
 * navy of the cave behind them, so a post every other flicker step lit the band and went (level 10's pacing step, #2195);
 * at this they stand clear of it.
 */
const TIMBER_GLOW = 0.65

/**
 * The timbers, rails and ore (#2173): lit like any prop, and glowing `TIMBER_GLOW` of their own instance colour too, which
 * carries the lanterns' baked light (`timberLight`), so a post by a lantern reads warm in the dark and none goes black
 * against the rock.
 */
export function timberMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, flatShading: true })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = after(shader.fragmentShader, '#include <emissivemap_fragment>', /* glsl */ `#ifdef USE_COLOR
totalEmissiveRadiance += vColor.rgb * ${TIMBER_GLOW.toFixed(2)};
#endif`)
  }
  material.customProgramCacheKey = () => 'mine-timber'
  return material
}

/** The lanterns' bodies: a cold one (`aCatch` ≥ 0) is dead iron and dark glass until the Ghost Shift reaches it, then burns the ghost lanterns' green. */
export function lanternMaterial(uShift: { value: number }): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.6, 1.6, 1.6) })
  const flame = new THREE.Color(GHOST_GLOW)
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uShift, uFlame: { value: flame } })
    shader.vertexShader = after(shader.vertexShader, '#include <common>', /* glsl */ `attribute float aCatch;\nvarying float vShift;\n${SHIFT_GLSL}`)
    shader.vertexShader = after(shader.vertexShader, '#include <begin_vertex>', /* glsl */ `vShift = shiftGlow(aCatch);`)
    shader.fragmentShader = after(shader.fragmentShader, '#include <common>', /* glsl */ `uniform vec3 uFlame;
varying float vShift;`)
    shader.fragmentShader = after(
      shader.fragmentShader,
      '#include <color_fragment>',
      /* glsl */ `if (vShift >= 0.0) {
  float glass = smoothstep(0.25, 0.6, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)));
  diffuseColor.rgb = mix(diffuseColor.rgb * 0.1, uFlame * vShift * 1.4, glass * min(vShift, 1.0));
}`,
    )
  }
  material.customProgramCacheKey = () => 'mine-lantern'
  return material
}

/**
 * The cave shell's rock (#2129; its mesh sits at the origin, so `transformed` is the world position): its baked vertex colours under a grain in two scales (so no face is one flat fill), and
 * veins along one level line of the coarse grain, crystal-blue east of x = 0 and ore-gold west of it, catching what
 * light the rock has. A vein narrower than a pixel fades with its cover rather than shimmering.
 */
export function rockMaterial(): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = after(shader.vertexShader, '#include <common>', 'varying vec3 vRock;')
    shader.vertexShader = after(shader.vertexShader, '#include <begin_vertex>', 'vRock = transformed;')
    shader.fragmentShader = after(shader.fragmentShader, '#include <common>', `varying vec3 vRock;\n${valueNoiseGlsl}`)
    shader.fragmentShader = after(
      shader.fragmentShader,
      '#include <color_fragment>',
      /* glsl */ `vec2 q = vRock.xz + vRock.y * vec2(0.7, -0.6);
float g = vnoise(q * 0.05);
float w = 0.01 + fwidth(g);
diffuseColor.rgb *= 0.75 + 0.3 * (g + 0.6 * vnoise(q.yx * 0.17));
diffuseColor.rgb += max(0.0, w - abs(g - 0.5)) * 0.01 / (w * w) * (vRock.x > 0.0 ? vec3(0.55, 0.9, 1) : vec3(1, 0.62, 0.25)) * (0.08 + 1.8 * diffuseColor.g);`,
    )
  }
  material.customProgramCacheKey = () => 'mine-rock'
  return material
}

/**
 * The crystals' material, drawing the real crystals and (instance attribute `aMirror` = 1) their mirrored copies: over
 * white, so they burn a little past their colour for the bloom to take.
 */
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
  float singFront = (singD - uSing.w) / ${GEODE_SONG.waveWidth.toFixed(1)};
  diffuseColor.rgb *= 1.0 + 2.4 * exp(-singFront * singFront) + 1.1 * uSingGlow * step(singD, uSing.w);
}
diffuseColor.rgb *= 1.0 + vSing * (1.8 * uHum + 2.5 * uSingGlow);`

export function crystalMaterial(glow: GeodeGlow): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.5, 1.5, 1.5) })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lakeUniforms(), glow)
    shader.vertexShader = after(shader.vertexShader, '#include <common>', /* glsl */ `attribute float aMirror;
attribute float aSing;
varying float vMirror;
varying float vSing;
varying vec3 vMirrorWorld;`)
    shader.vertexShader = after(
      shader.vertexShader,
      '#include <project_vertex>',
      /* glsl */ `vMirror = aMirror;
vSing = aSing;
vec4 mirrorWorld = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
mirrorWorld = instanceMatrix * mirrorWorld;
#endif
vMirrorWorld = (modelMatrix * mirrorWorld).xyz;`,
    )
    shader.fragmentShader = after(
      shader.fragmentShader,
      '#include <common>',
      /* glsl */ `uniform mat4 projectionMatrix;\nuniform vec4 uSing;\nuniform float uSingGlow;\nuniform float uHum;\nvarying float vMirror;\nvarying float vSing;\nvarying vec3 vMirrorWorld;\n${MIRROR_GLSL}`,
    )
    shader.fragmentShader = after(
      shader.fragmentShader,
      '#include <clipping_planes_fragment>',
      /* glsl */ `float mirrorShow = 1.0;
gl_FragDepth = gl_FragCoord.z;
if (vMirror > 0.5) {
  vec4 lake = lakeMirror(vMirrorWorld);
  if (lake.w <= 0.0) discard;
  mirrorShow = lake.w * ${CRYSTAL_MIRROR.toFixed(2)};
  gl_FragDepth = 0.5 * surfaceDepth(lake.xyz) + 0.5;
}`,
    )
    shader.fragmentShader = after(shader.fragmentShader, '#include <color_fragment>', /* glsl */ `${SING_GLSL}\ndiffuseColor.rgb *= mirrorShow;`)
  }
  material.customProgramCacheKey = () => 'mine-crystal'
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
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lakeUniforms(), { uTime, uShift })
    shader.vertexShader = after(
      shader.vertexShader,
      '#include <common>',
      /* glsl */ `attribute float aKind;\nattribute float aSize;\nattribute vec3 aDrip;\nattribute float aCatch;\nuniform float uTime;\nvarying float vShow;\n${MIRROR_GLSL}${SHIFT_GLSL}`,
    )
    shader.vertexShader = after(
      shader.vertexShader,
      '#include <begin_vertex>',
      /* glsl */ `vShow = 1.0;
if (aKind > 1.5) {
  float cycle = fract(uTime / aDrip.y + aDrip.z);
  float fall = max(0.0, cycle - ${DRIP_HANG.toFixed(2)}) / ${(1 - DRIP_HANG).toFixed(2)};
  transformed.y -= aDrip.x * fall * fall;
  vShow = smoothstep(0.0, 0.25, cycle) * (1.0 - smoothstep(0.85, 1.0, fall));
}`,
    )
    shader.vertexShader = shader.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = size * aSize;')
    shader.vertexShader = after(
      shader.vertexShader,
      '#include <fog_vertex>',
      /* glsl */ `if (aKind < 0.5) vShow = smoothstep(${GLOW_NEAR.gone.toFixed(1)}, ${GLOW_NEAR.full.toFixed(1)}, length(mvPosition.xyz));
if (aKind > 0.5 && aKind < 1.5) {
  vec4 lake = lakeMirror((modelMatrix * vec4(transformed, 1.0)).xyz);
  vShow = lake.w;
  if (lake.w <= 0.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  else gl_Position.z = surfaceDepth(lake.xyz) * gl_Position.w;
}
vShow *= abs(shiftGlow(aCatch));`,
    )
    shader.fragmentShader = after(shader.fragmentShader, '#include <common>', /* glsl */ `varying float vShow;`)
    shader.fragmentShader = after(shader.fragmentShader, '#include <color_fragment>', /* glsl */ `diffuseColor *= vShow;`)
  }
  material.customProgramCacheKey = () => 'mine-points'
  return material
}

/**
 * Set each frame (`ghostShift.hot.ts`): each ghost cart's place on its loop, four floats a cart (x, z, its heading's
 * cosine and sine, `cartPlaces`), and each stamp head's lift as a share of its drop (`stampLifts`).
 */
export type MachineUniforms = { uCart: { value: Float32Array }; uLift: { value: Float32Array } }

const f = (n: number) => n.toFixed(2)

/**
 * The Ghost Shift's carts and stamp heads in one draw (#1411), each vertex moved by its `aPiece` so the scene keeps its
 * object budget; flat shaded, so its normals come from the moved positions and need no turning.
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
  const { carts } = CART_LOOP
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = after(
      shader.vertexShader,
      '#include <common>',
      /* glsl */ `attribute float aPiece;\nuniform vec4 uCart[${carts}];\nuniform float uLift[${ORE_STAMP.heads}];`,
    )
    shader.vertexShader = after(
      shader.vertexShader,
      '#include <begin_vertex>',
      /* glsl */ `if (aPiece < ${f(carts - 0.5)}) {
  vec4 p = uCart[int(aPiece + 0.5)];
  transformed = vec3(p.z * transformed.x + p.w * transformed.z, transformed.y, p.z * transformed.z - p.w * transformed.x)
    + vec3(p.x, ${f(FLOOR_Y + 2)}, p.y);
} else {
  transformed.y += ${f(ORE_STAMP.drop)} * uLift[int(aPiece - ${f(carts - 0.5)})];
}`,
    )
  }
  material.customProgramCacheKey = () => 'mine-machines'
  return material
}

/**
 * The lake's surface: near black, see-through enough for its mirror, a thin mist drifting over it; looked at low across
 * it, it takes the lit roof's violet (`sheen`, a Fresnel stand-in for the rock's reflection, #2030), so it reads as water.
 */
const LAKE_LOOK = { water: 0x03060a, mist: 0x5a6478, sheen: 0x3a3266, opacity: 0.5, mistOpacity: 0.32 } as const

/** The lake's surface material, its mist drifting on `uTime`'s clock. */
export function lakeSurfaceMaterial(uTime: { value: number }): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ color: LAKE_LOOK.water, transparent: true, depthWrite: false })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime, uMist: { value: new THREE.Color(LAKE_LOOK.mist) }, uSheen: { value: new THREE.Color(LAKE_LOOK.sheen) } })
    shader.vertexShader = after(shader.vertexShader, '#include <common>', /* glsl */ `varying vec3 vLakeWorld;`)
    shader.vertexShader = after(shader.vertexShader, '#include <project_vertex>', /* glsl */ `vLakeWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`)
    shader.fragmentShader = after(
      shader.fragmentShader,
      '#include <common>',
      /* glsl */ `uniform float uTime;
uniform vec3 uMist;
uniform vec3 uSheen;
varying vec3 vLakeWorld;
${valueNoiseGlsl}`,
    )
    shader.fragmentShader = after(
      shader.fragmentShader,
      '#include <color_fragment>',
      /* glsl */ `vec2 vLakeXZ = vLakeWorld.xz;
float mist = vnoise(vLakeXZ * 0.006 + uTime * vec2(0.03, 0.012)) * vnoise(vLakeXZ * 0.015 - uTime * vec2(0.02, 0.045));
mist = smoothstep(0.12, 0.6, mist);
float grazing = 1.0 - normalize(cameraPosition - vLakeWorld).y;
float sheen = grazing * grazing * grazing;
diffuseColor.rgb = mix(mix(diffuseColor.rgb, uSheen, sheen), uMist, mist);
diffuseColor.a = ${LAKE_LOOK.opacity.toFixed(2)} + sheen * ${(1 - LAKE_LOOK.opacity).toFixed(2)} * 0.6 + mist * ${LAKE_LOOK.mistOpacity.toFixed(2)};`,
    )
  }
  material.customProgramCacheKey = () => 'mine-lake'
  return material
}
