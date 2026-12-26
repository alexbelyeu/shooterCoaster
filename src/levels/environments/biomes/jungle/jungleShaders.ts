import * as THREE from 'three'
import { geometryOf } from '@/levels/environments/shared/paintedParts'
import { valueNoiseGlsl } from '@/levels/environments/shared/noiseGlsl'
import { createTerrainMaterial } from '@/levels/environments/shared/terrainMesh'
import type { AtmosphereConfig } from '../../atmosphere'
import { FROND_LEAFLETS, FROND_SWEEP } from './foliage'
import type { ChainLight } from '../../shared/chainLight.hot'
import { patchShader } from '../../shared/patchShader'

// Jungle Ruins' mist banks lying in the valleys (#870); the waterfall's sheet is `shared/waterfall.ts`.

const mistVertex = /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec2 aCorner;
  attribute vec2 aHalfSize;
  attribute float aSeed;
  varying vec2 vCorner;
  varying float vSeed;
  varying float vNear;
  void main() {
    // Turned to the camera about y only, so a bank lies level along its valley
    vec3 center = (modelMatrix * vec4(position, 1.0)).xyz;
    vec3 toCam = cameraPosition - center;
    vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x) + vec3(1e-5, 0.0, 0.0));
    vec3 world = center + right * aCorner.x * aHalfSize.x + vec3(0.0, aCorner.y * aHalfSize.y, 0.0);
    vec4 mvPosition = viewMatrix * vec4(world, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    vCorner = aCorner;
    vSeed = aSeed;
    // A bank the rider rides into thins out instead of filling the screen
    vNear = smoothstep(90.0, 360.0, length(toCam));
    #include <fog_vertex>
  }
`

const mistFragment = /* glsl */ `
  #include <fog_pars_fragment>
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vCorner;
  varying float vSeed;
  varying float vNear;
  ${valueNoiseGlsl}
  void main() {
    vec2 q = vCorner * vec2(3.0, 1.2) + vec2(vSeed * 31.0 + uTime * 0.04, vSeed * 7.0);
    float n = 0.65 * vnoise(q) + 0.35 * vnoise(q * 2.3 + vec2(-uTime * 0.06, 3.1));
    // Flat-bottomed: dense low, wisping out at the top and the ends
    float body = (1.0 - smoothstep(0.3, 1.0, abs(vCorner.x) + n * 0.25)) * (1.0 - smoothstep(-0.2, 1.0, vCorner.y + n * 0.5));
    body *= smoothstep(-1.0, -0.6, vCorner.y);
    gl_FragColor = vec4(uColor, body * (0.55 + 0.45 * n) * uOpacity * vNear);
    #include <fog_fragment>
  }
`

/** Soft mist banks (merged billboards from `mistGeometry`). Drive `uTime`. */
export function createMistMaterial(color: THREE.ColorRepresentation, opacity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: mistVertex,
    fragmentShader: mistFragment,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    }]),
    transparent: true,
    depthWrite: false,
    fog: true,
  })
}

export interface MistBank {
  x: number
  y: number
  z: number
  halfWidth: number
  halfHeight: number
}

/** One quad per bank, every corner at its bank's centre: the vertex shader spreads them to face the camera. */
export function mistGeometry(banks: readonly MistBank[]): THREE.BufferGeometry {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]
  const each = (at: (b: MistBank, corner: number[], i: number) => number[]) =>
    banks.flatMap((b, i) => corners.flatMap((c) => at(b, c, i)))
  const geo = geometryOf(
    {
      position: each((b) => [b.x, b.y, b.z]),
      aCorner: each((_b, c) => c),
      aHalfSize: each((b) => [b.halfWidth, b.halfHeight]),
      aSeed: each((_b, _c, i) => [(i * 0.618) % 1]),
    },
    { aCorner: 2, aHalfSize: 2, aSeed: 1 },
  )
  // The quads spread far past their centres: bound them generously so they are never culled while in view
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5)
  return geo
}

// The Night Ride's fireflies (#1296): points drifting on slow loops round where they were placed and blinking on and off,
// all in the vertex shader from `uTime` (a game clock), so a frame writes one uniform.

const fireflyVertex = /* glsl */ `
  attribute float aPhase;
  uniform float uTime;
  uniform float uSize;
  uniform float uScale;
  uniform float uOn;
  varying float vGlow;
  void main() {
    float t = uTime + aPhase * 40.0;
    vec3 p = position + vec3(sin(t * 0.43), 0.5 * sin(t * 0.71 + 1.3), cos(t * 0.37)) * 7.0;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    // On for about half of each blink, each fly at its own rate; fading out with distance rather than into the fog
    vGlow = uOn * smoothstep(0.1, 0.8, sin(t * (0.9 + 0.8 * aPhase))) * (1.0 - smoothstep(500.0, 1100.0, -mv.z));
    gl_PointSize = clamp(uSize * uScale / -mv.z, 2.0, 28.0);
    gl_Position = projectionMatrix * mv;
  }
`

const fireflyFragment = /* glsl */ `
  uniform sampler2D uDot;
  uniform vec3 uColor;
  varying float vGlow;
  void main() {
    gl_FragColor = vec4(uColor, texture2D(uDot, gl_PointCoord).a * vGlow);
  }
`

/**
 * Fireflies over `fireflyGeometry`: drive `uTime`, and `uScale` (half the drawing buffer's height, as three's own points take
 * it); `uOn` fades them all (the Bloom's nave flies come in with its growth).
 */
export function createFireflyMaterial(dot: THREE.Texture, size: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: fireflyVertex,
    fragmentShader: fireflyFragment,
    uniforms: {
      uTime: { value: 0 },
      uSize: { value: size },
      uScale: { value: 1 },
      uOn: { value: 1 },
      uDot: { value: dot },
      // Over 1 so the bloom takes them
      uColor: { value: new THREE.Color(1.5, 1.9, 0.6) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
}

/** One point per fly, its `aPhase` the fly's own. */
export function fireflyGeometry(flies: readonly { x: number; y: number; z: number; phase: number }[]): THREE.BufferGeometry {
  return geometryOf({ position: flies.flatMap((f) => [f.x, f.y, f.z]), aPhase: flies.map((f) => f.phase) }, { aPhase: 1 })
}

// The Bloom (#1418): its creepers, leaves and flowers in one mesh grown in the vertex shader. Each piece scales up from its
// `aPivot` (a rib segment's foot-ward end, a leaf's stem, a flower's base) as `uGrowth` passes its `aGrow`, so a creeper
// climbs from its feet to its crown along its own line, and a frame writes one uniform.

/** The share of the growth one piece takes to grow, after its `aGrow`. */
export const BLOOM_FRONT = 0.15

const BLOOM_PARS = /* glsl */ `
attribute vec3 aPivot;
attribute float aGrow;
uniform float uGrowth;
`

// BLOOM_FRONT is not a whole number, so it prints as a GLSL float
const BLOOM_GROW = /* glsl */ `
transformed=aPivot+(transformed-aPivot)*clamp((uGrowth-aGrow)/${BLOOM_FRONT},0.0,1.0);
`

/** The Bloom's material, lit and vertex-coloured as the jungle's undergrowth is, and its growth uniform (0..1). */
export function createBloomMaterial(): { material: THREE.MeshStandardMaterial; growth: { value: number } } {
  const growth = { value: 0 }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true, side: THREE.DoubleSide })
  patchShader(material, 'sc-bloom', { uGrowth: growth }, {
    common: BLOOM_PARS,
    begin_vertex: BLOOM_GROW,
  })
  return { material, growth }
}

// Leaves (#2014): warm where they face the sun, cool in the shade, a grain of leaf-sized light and dark faded out where a
// leaf is smaller than a pixel or two (as the lawn's blade grain is, #1738), and fern fronds cut into leaflets
// (`foliage.ts` `frondLeaf`). For smooth-shaded materials: the tint reads `vNormal`.

/** A long chain opens flowers in drifts, wider and in bigger bloom with each milestone, on the ground and the crowns. */
export const chainLight: ChainLight = { lit: { value: 0 }, at: [0, 1.2, 2, 3, 4] }

/** Leaf cells a world unit: one about two units across. */
const LEAF_GRAIN = 0.45

const LEAF_VERTEX_PARS = /* glsl */ `
varying vec3 vLeafWorld;
#ifdef SC_FROND
attribute vec2 frond;
varying vec2 vFrond;
#endif
`

const LEAF_VERTEX = /* glsl */ `
vec4 leafWorld = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
leafWorld = instanceMatrix * leafWorld;
#endif
vLeafWorld = (modelMatrix * leafWorld).xyz;
#ifdef SC_FROND
vFrond = frond;
#endif
`

const LEAF_VERTEX_PATCH = { common: LEAF_VERTEX_PARS, project_vertex: LEAF_VERTEX }

const LEAF_FRAGMENT_PARS = /* glsl */ `
varying vec3 vLeafWorld;
#ifdef SC_FROND
varying vec2 vFrond;
#endif
uniform float uOpen;
${valueNoiseGlsl}
// One flower a 3D cell at most, flat on the face that passes near its middle, so no facet or steep bank cuts or stretches it
vec3 flower(vec3 ground) {
  vec3 p = vLeafWorld / 5.0;
  vec3 cell = floor(p);
  vec2 at = cell.xz + 19.0 * cell.y;
  float h = hash(at);
  float kind = fract(h * 9.0);
  vec3 d = p - cell - 0.5 + 0.3 * (vec3(h, kind, hash(at + 7.0)) - 0.5);
  vec3 n = normalize(cross(dFdx(vLeafWorld), dFdy(vLeafWorld)));
  float off = dot(d, n);
  float open = smoothstep(0.3, 0.2, abs(off)) * smoothstep(0.0, 0.2, vnoise(cell.xz * 0.085) - 0.72 + 0.155 * uOpen - 0.2 * h);
  vec3 across = normalize(cross(n, vec3(0.6, 0.0, 0.8)));
  float turn = atan(dot(d, across), dot(d, cross(n, across)));
  float r = length(d - off * n) / (1e-4 + open * (0.2 + 0.14 * kind) * min(uOpen, 0.4 + 0.15 * uOpen));
  float petal = smoothstep(1.0, 0.85, r / (0.75 + 0.25 * cos((kind > 0.5 ? 5.0 : 8.0) * turn + 9.0 * h)));
  vec3 bloom = mix(vec3(1.0, 0.8, 0.3), mix(vec3(1.0, 0.7, 0.9), vec3(0.6, 0.3, 1.0), kind), smoothstep(0.2, 0.3, r));
  return mix(ground, bloom, petal * smoothstep(0.3, 0.1, length(fwidth(p))));
}
`

// The sun / shade tint is `foliage.ts` `foliageTint` on the view-space normal's share of up.
const LEAF_FRAGMENT = /* glsl */ `
{
  float up = smoothstep(-0.6, 0.8, dot(normalize(vNormal), normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)));
  diffuseColor.rgb *= vec3(0.66, 0.86, 0.84) + up * vec3(0.72, 0.4, 0.0);
  vec3 q = vLeafWorld * ${LEAF_GRAIN};
  float grain = (vnoise(q.xz) + vnoise(q.xy + 17.0) + vnoise(q.zy + 31.0)) / 3.0;
  float fine = clamp(length(fwidth(q)) * 1.5, 0.0, 1.0);
  diffuseColor.rgb *= mix(0.62 + 0.76 * grain, 1.0, fine);
}
#ifdef SC_FROND
{
  float side = abs(vFrond.x - 0.5) * 2.0;
  float phase = vFrond.y * ${FROND_LEAFLETS}.0 - side * ${FROND_SWEEP};
  float aa = fwidth(phase);
  float width = 0.46 * sqrt(max(0.0, 1.0 - side));
  float leaf = 1.0 - smoothstep(width - aa, width + aa, abs(fract(phase) - 0.5));
  if (side > 0.08 && mix(leaf, 1.0, smoothstep(0.2, 0.45, aa)) < 0.5) discard;
  diffuseColor.rgb *= 0.85 + 0.3 * side;
}
#else
// On the green alone: the giants' trunks are in the same mesh as their crowns
if (diffuseColor.g > diffuseColor.r) diffuseColor.rgb = flower(diffuseColor.rgb);
#endif
`

/**
 * Adds the leaf grain (and with `frond`, the leaflet cut over a geometry's `frond` attribute) to a lit material, after
 * whatever its `onBeforeCompile` already does (the trees' wind); returns the same material.
 */
export function withLeafShade<T extends THREE.Material>(material: T, frond = false): T {
  const before = material.onBeforeCompile.bind(material)
  if (frond) material.defines = { ...material.defines, SC_FROND: '' }
  patchShader(material, `${material.customProgramCacheKey()}+sc-leaf`, { uOpen: chainLight.lit }, LEAF_VERTEX_PATCH, {
    common: LEAF_FRAGMENT_PARS,
    color_fragment: LEAF_FRAGMENT,
  })
  const leaf = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer)
    leaf(shader, renderer)
  }
  return material
}

/** The jungle's tree crowns (`TreeTypeConfig.canopyShading`): smooth, so the crowns' wrapped normals show, and leaf grain. */
export function leafCanopy(material: THREE.MeshPhongMaterial): void {
  material.flatShading = false
  withLeafShade(material)
}

/** The Night Ride's ground against the day's ramp: lower it if the ramp gets brighter (#2355). */
const GROUND_NIGHT = 0.42

const GROUND_SUN = /* glsl */ `
{
  vec2 q = vLeafWorld.xz / 46.0;
  float n = 0.65 * vnoise(q) + 0.35 * vnoise(q * 2.9);
  reflectedLight.directDiffuse *= 0.5 + 2.3 * smoothstep(0.48, 0.6, n);
}
`

/**
 * The opening's ground (#2771): leaf litter in drifts, roots over it and the worn flagstones of the path up to the temple
 * (`foliage.ts` `pathDistance`), each evened out where it is finer than a pixel or two, and gone well off the path.
 */
const FOREST_FLOOR = /* glsl */ `
vec3 forestFloor(vec3 ground, vec3 earth) {
  vec2 at = vLeafWorld.xz;
  float d = abs(max(at.y - 630.0, max(0.479 * at.y - 0.878 * at.x - 650.0, -0.898 * at.x - 0.441 * at.y - 209.0)));
  float fine = min(length(fwidth(at)), 1.0);
  float broad = vnoise(at / 17.0);
  vec3 c = mix(ground, earth * (0.6 + vnoise(at * 0.4)), mix(smoothstep(0.4, 0.6, vnoise(at)), 0.5, fine) * smoothstep(0.2, 0.7, broad));
  c = mix(c, earth * 0.5, smoothstep(0.04, 0.02, abs(vnoise(at / 11.0) - 0.5)));
  vec2 flag = at / 5.0 + broad;
  flag.x += 0.5 * floor(flag.y);
  vec2 gap = abs(fract(flag) - 0.5);
  float slab = mix(smoothstep(0.47, 0.41, max(gap.x, gap.y)), 0.7, fine);
  c = mix(c, mix(earth, earth.ggg, 0.7 * slab) * mix(0.6, 2.0 + 2.0 * hash(floor(flag)), slab), smoothstep(11.0, 8.5, d + 4.0 * broad));
  return mix(c, ground, smoothstep(160.0, 320.0, d));
}
`

/** Level 8's terrain (#2355): by day the sun comes through the canopy in patches, on the opening's litter and path (#2771). */
export function createGroundMaterial({ lampGlow }: Pick<AtmosphereConfig, 'lampGlow'>): THREE.MeshPhongMaterial {
  const material = createTerrainMaterial()
  if (lampGlow) material.color.setScalar(GROUND_NIGHT)
  return patchShader(material, `sc-ground-${!lampGlow}`, { uOpen: chainLight.lit }, LEAF_VERTEX_PATCH, {
    common: LEAF_FRAGMENT_PARS + FOREST_FLOOR,
    color_fragment: 'diffuseColor.rgb = flower(forestFloor(diffuseColor.rgb, diffuse * vec3(0.17, 0.11, 0.045)));',
    lights_fragment_end: lampGlow ? '' : GROUND_SUN,
  })
}
