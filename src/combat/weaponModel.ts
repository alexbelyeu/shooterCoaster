import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { VIEWMODEL_DEPTH_RANGE } from '@/core/cameraLayers'
import { LUMA } from '@/canvas/post/colourGrade'
import { WEAPONS } from './weapons/weaponTypes'

// Model space: barrel along -Z, receiver centre at the origin, ~1.4 units long.
export const TIP = new THREE.Vector3(0, 0, -0.93)
export const FLASH_SIZE = 0.42 // model units
export const TRACER_WIDTH = 0.045 // model units, at the barrel end
const TRACER_FAR_WIDTH_RATIO = 10 // far end width / near end width (perspective taper)

const COLORS = {
  body: new THREE.Color('#566072'),
  dark: new THREE.Color('#1f232b'),
  accent: new THREE.Color('#ff8a1f'),
  sight: new THREE.Color('#ff3b3b'),
}

interface Part {
  geo: THREE.BufferGeometry
  color: THREE.Color
  pos: [number, number, number]
  rotX?: number
}

/** `aFace` of a surface with no edge to light (the barrel's cylinders): its middle, far from any edge. */
const NO_EDGE = [1, 1, 2, 2] as const

/** Per vertex: where it sits on its box face and the face's size (both in model units), so the shader can light the edges. */
function faceAttribute(geo: THREE.BufferGeometry): THREE.BufferAttribute {
  const { uv } = geo.attributes
  const out = new Float32Array(uv.count * 4)
  if (geo instanceof THREE.BoxGeometry) {
    const { width: w, height: h, depth: d } = geo.parameters
    // BoxGeometry's faces, 4 vertices each: +x, -x, +y, -y, +z, -z
    const sizes = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]
    for (let i = 0; i < uv.count; i++) {
      const [su, sv] = sizes[Math.floor(i / 4)]
      out.set([uv.getX(i) * su, uv.getY(i) * sv, su, sv], i * 4)
    }
  } else {
    for (let i = 0; i < uv.count; i++) out.set(NO_EDGE, i * 4)
  }
  return new THREE.BufferAttribute(out, 4)
}

export function buildWeaponGeometry(): THREE.BufferGeometry {
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
  const cyl = (r: number, len: number, seg = 10) =>
    new THREE.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2)
  const parts: Part[] = [
    { geo: box(0.2, 0.22, 0.62), color: COLORS.body, pos: [0, 0, 0.02] },
    { geo: box(0.1, 0.05, 0.52), color: COLORS.dark, pos: [0, 0.135, 0.02] },
    { geo: box(0.09, 0.07, 0.05), color: COLORS.dark, pos: [0, 0.19, 0.24] },
    { geo: box(0.025, 0.025, 0.026), color: COLORS.sight, pos: [0, 0.235, 0.24] },
    { geo: box(0.21, 0.035, 0.34), color: COLORS.accent, pos: [0, -0.045, 0.05] },
    { geo: box(0.16, 0.16, 0.36), color: COLORS.body, pos: [0, 0, -0.46] },
    { geo: box(0.168, 0.03, 0.28), color: COLORS.accent, pos: [0, 0.035, -0.46] },
    { geo: box(0.03, 0.08, 0.03), color: COLORS.dark, pos: [0, 0.11, -0.6] },
    { geo: cyl(0.036, 0.26), color: COLORS.dark, pos: [0, 0, -0.76] },
    { geo: cyl(0.054, 0.08, 8), color: COLORS.dark, pos: [0, 0, -0.88] },
    // No stock: it would reach into the bottom-right HUD corner.
    { geo: box(0.12, 0.3, 0.14), color: COLORS.dark, pos: [0, -0.22, 0.2], rotX: -0.3 },
    { geo: box(0.1, 0.26, 0.15), color: COLORS.body, pos: [0, -0.2, -0.13], rotX: 0.15 },
    { geo: box(0.17, 0.18, 0.06), color: COLORS.dark, pos: [0, 0, 0.35] },
  ]
  const geos = parts.map(({ geo, color, pos, rotX }) => {
    if (rotX) geo.rotateX(rotX)
    geo.translate(pos[0], pos[1], pos[2])
    const n = geo.attributes.position.count
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) color.toArray(col, i * 3)
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    geo.setAttribute('aFace', faceAttribute(geo))
    return geo
  })
  const merged = mergeGeometries(geos, false)
  for (const g of geos) g.dispose()
  if (!merged) throw new Error('WeaponViewModel: failed to merge weapon geometry')
  merged.computeBoundingBox()
  merged.computeBoundingSphere()
  return merged
}

/**
 * The gun's light floor (#2294): no part draws darker than its own paint under a fill in the world's horizon hue, with
 * its edges picked out in the same hue. The hue is taken at equal brightness in every world, so a dark horizon lights
 * the gun as well as a bright one, and where the world's own lights already do better the floor changes nothing.
 */
const FLOOR = {
  /** Share of the horizon's hue in the light, the rest white: enough to belong, never red on a red world. */
  hue: 0.22,
  /** Fill on the paint, and the least a black part gets (linear). */
  fill: 0.6,
  base: 0.012,
  /** How much more of the fill a surface facing up gets, and one facing down loses, so the top reads apart from the side. */
  fromAbove: 0.45,
  /** The edge line's radiance (linear) and width (model units); the round barrel gets it at its silhouette. */
  edge: 0.075,
  edgeWidth: 0.014,
} as const

const FLOOR_PARS = /* glsl */ `
uniform vec3 uHorizon;
varying vec4 vFace;
`

const FLOOR_APPLY = /* glsl */ `
{
  vec3 light = mix(vec3(1.0), uHorizon / max(dot(uHorizon, vec3(${LUMA.join()})), 1e-4), ${FLOOR.hue.toFixed(3)});
  vec2 toEdge = min(vFace.xy, vFace.zw - vFace.xy);
  float d = min(toEdge.x, toEdge.y);
  float width = max(${FLOOR.edgeWidth.toFixed(3)}, 1.5 * fwidth(d));
  float edge = 1.0 - smoothstep(0.2 * width, width, d);
  edge = max(edge, pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0));
  float fill = ${FLOOR.fill.toFixed(3)} * (1.0 + ${FLOOR.fromAbove.toFixed(3)} * normal.y);
  outgoingLight = max(outgoingLight, light * (diffuseColor.rgb * fill + ${FLOOR.base.toFixed(3)} + edge * ${FLOOR.edge.toFixed(3)}));
}
#include <opaque_fragment>
`

/** The gun's paint; `horizon` is read live, so the owner keeps it on the scene's fog colour. */
export function createWeaponMaterial(horizon: THREE.Color): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.3,
    fog: false,
  })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHorizon = { value: horizon }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aFace;\nvarying vec4 vFace;')
      .replace(
        '#include <project_vertex>',
        /* glsl */ `#include <project_vertex>
      vFace = aFace;
      // Front of the depth range: draws over the world, still self-occludes.
      gl_Position.z = (gl_Position.z + gl_Position.w) * ${VIEWMODEL_DEPTH_RANGE.toFixed(3)} - gl_Position.w;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FLOOR_PARS}`)
      .replace('#include <opaque_fragment>', FLOOR_APPLY)
  }
  mat.customProgramCacheKey = () => 'sc-weapon-viewmodel-v2'
  return mat
}

/** Tapered quad along +X (0..1): near end width 1, far end TRACER_FAR_WIDTH_RATIO. */
/** Lengthwise slices of the tracer quad, so a gust's shot (#1398, `uBend`) draws as a curve. */
const TRACER_SEGMENTS = 10

export function buildTracerGeometry(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  const pos: number[] = []
  const uv: number[] = []
  const index: number[] = []
  for (let i = 0; i <= TRACER_SEGMENTS; i++) {
    const x = i / TRACER_SEGMENTS
    const w = (1 + (TRACER_FAR_WIDTH_RATIO - 1) * x) * 0.5
    pos.push(x, -w, 0, x, w, 0)
    uv.push(x, 0, x, 1)
    if (i > 0) {
      const a = (i - 1) * 2
      index.push(a, a + 2, a + 3, a, a + 3, a + 1)
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  return g
}

// x runs 0 → 1 along the streak; `uBend` (in the quad's y units) bows it into the parabola of a shot a gust drifts.
const tracerVertex = /* glsl */ `
  uniform float uBend;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    p.y += uBend * p.x * (1.0 - p.x);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`

const tracerFragment = /* glsl */ `
  uniform float uTime;        // 0 → 1 over the tracer's life
  uniform float uDepthRatio;  // start depth / end depth
  uniform vec3 uColor;        // the weapon's streak colour, weapons/weaponTypes.ts
  varying vec2 vUv;
  void main() {
    float zRel = mix(1.0, 1.0 / uDepthRatio, vUv.x);          // z / zStart
    float s = (1.0 - 1.0 / zRel) / max(1.0 - uDepthRatio, 1e-3); // screen fraction
    float head = uTime * 1.6 + 0.15;
    float tail = head - 0.55;
    float along = smoothstep(tail, head, s) * (1.0 - smoothstep(head, head + 0.04, s));
    float across = 1.0 - pow(abs(vUv.y * 2.0 - 1.0), 2.0);
    float a = along * across * (1.0 - uTime * 0.6);
    vec3 col = mix(uColor, mix(uColor, vec3(1.0), 0.75), along);
    gl_FragColor = vec4(col * a * 1.6, a);
  }
`

export function createTracerMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: tracerVertex,
    fragmentShader: tracerFragment,
    uniforms: { uTime: { value: 0 }, uDepthRatio: { value: 0.02 }, uBend: { value: 0 }, uColor: { value: new THREE.Color(...WEAPONS.blaster.tracerColor) } },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
  })
}
