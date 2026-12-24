import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { VIEWMODEL_DEPTH_RANGE } from '@/core/cameraLayers'
import { LUMA } from '@/canvas/post/colourGrade'
import { GUN_FINISHES, type GunFinish } from './gunFinish'
import { WEAPONS } from './weapons/weaponTypes'

// Model space: barrel along -Z, receiver centre at the origin, ~1.4 units long.
export const TIP = new THREE.Vector3(0, 0, -0.93)
export const FLASH_SIZE = 0.42 // model units
export const TRACER_WIDTH = 0.045 // model units, at the barrel end
const TRACER_FAR_WIDTH_RATIO = 10 // far end width / near end width (perspective taper)

type Paint = 'body' | 'dark' | 'accent' | 'sight'

interface Part {
  geo: THREE.BufferGeometry
  paint: Paint
  pos: [number, number, number]
  rotX?: number
}

/** `aFace` on the barrel's cylinders: far from any edge. */
const NO_EDGE = [1, 1, 2, 2] as const

/** Per vertex: its place on its box face, then the face's size, in model units. */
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

export function buildWeaponGeometry(finish: GunFinish = GUN_FINISHES[0]): THREE.BufferGeometry {
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
  const cyl = (r: number, len: number, seg = 10) =>
    new THREE.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2)
  const parts: Part[] = [
    { geo: box(0.2, 0.22, 0.62), paint: 'body', pos: [0, 0, 0.02] },
    { geo: box(0.1, 0.05, 0.52), paint: 'dark', pos: [0, 0.135, 0.02] },
    { geo: box(0.09, 0.07, 0.05), paint: 'dark', pos: [0, 0.19, 0.24] },
    { geo: box(0.025, 0.025, 0.026), paint: 'sight', pos: [0, 0.235, 0.24] },
    { geo: box(0.21, 0.035, 0.34), paint: 'accent', pos: [0, -0.045, 0.05] },
    { geo: box(0.16, 0.16, 0.36), paint: 'body', pos: [0, 0, -0.46] },
    { geo: box(0.168, 0.03, 0.28), paint: 'accent', pos: [0, 0.035, -0.46] },
    { geo: box(0.03, 0.08, 0.03), paint: 'dark', pos: [0, 0.11, -0.6] },
    { geo: cyl(0.036, 0.26), paint: 'dark', pos: [0, 0, -0.76] },
    { geo: cyl(0.054, 0.08, 8), paint: 'dark', pos: [0, 0, -0.88] },
    // No stock: it would reach into the bottom-right HUD corner.
    { geo: box(0.12, 0.3, 0.14), paint: 'dark', pos: [0, -0.22, 0.2], rotX: -0.3 },
    { geo: box(0.1, 0.26, 0.15), paint: 'body', pos: [0, -0.2, -0.13], rotX: 0.15 },
    { geo: box(0.17, 0.18, 0.06), paint: 'dark', pos: [0, 0, 0.35] },
  ]
  const geos = parts.map(({ geo, paint, pos, rotX }) => {
    if (rotX) geo.rotateX(rotX)
    geo.translate(pos[0], pos[1], pos[2])
    const n = geo.attributes.position.count
    const color = new THREE.Color(finish[paint])
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) color.toArray(col, i * 3)
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    geo.setAttribute('aFace', faceAttribute(geo))
    geo.setAttribute('aMark', new THREE.BufferAttribute(new Float32Array(n).fill(paint === 'body' ? 1 : 0), 1))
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
 * The gun's light floor (#2294), a `max` over the world's own light so well-lit worlds keep their look. The horizon's
 * hue is taken at equal brightness, so a dark world lights the gun as well as a bright one.
 */
const FLOOR = {
  /** Share of the horizon's hue in the light, the rest white, so the gun is never red on a red world. */
  hue: 0.22,
  /** Fill on the paint, and the least a black part gets (linear). */
  fill: 0.6,
  base: 0.012,
  /** Extra share of the fill facing up, lost facing down, so the top reads apart from the side. */
  fromAbove: 0.45,
  /** The edge line's radiance (linear) and width (model units). */
  edge: 0.075,
  edgeWidth: 0.014,
} as const

const FLOOR_PARS = /* glsl */ `
uniform vec3 uHorizon;
uniform vec3 uMark;
uniform vec4 uMarkShape;
varying vec4 vFace;
varying float vMark;
`

/** The finish's pattern on the body, whole cells to a face so none is cut; `uMarkShape` is dots (0 or 1), cells per unit, size, glow. */
const MARK_APPLY = /* glsl */ `
#include <color_fragment>
vec2 cell = vFace.xy / vFace.zw * max(vec2(1.0), floor(vFace.zw * uMarkShape.y + 0.5));
float away = mix(abs(fract(cell.x + cell.y) - 0.5), length(fract(cell) - 0.5), uMarkShape.x);
float soft = 0.7 * max(fwidth(cell.x), fwidth(cell.y));
float mark = vMark * (1.0 - smoothstep(uMarkShape.z - soft, uMarkShape.z + soft, away)) * step(0.001, uMarkShape.z);
diffuseColor.rgb = mix(diffuseColor.rgb, uMark, mark);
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
  outgoingLight = max(outgoingLight, uMark * mark * uMarkShape.w);
}
#include <opaque_fragment>
`

/** `horizon` is read live: the owner keeps it on the scene's fog colour. A finish is uniforms, so all share one program. */
export function createWeaponMaterial(horizon: THREE.Color, { mark }: GunFinish = GUN_FINISHES[0]): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.3,
    fog: false,
  })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHorizon = { value: horizon }
    shader.uniforms.uMark = { value: new THREE.Color(mark?.color) }
    shader.uniforms.uMarkShape = { value: mark ? new THREE.Vector4(+mark.dots, mark.per, mark.size, mark.glow) : new THREE.Vector4() }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aFace;\nattribute float aMark;\nvarying vec4 vFace;\nvarying float vMark;')
      .replace(
        '#include <project_vertex>',
        /* glsl */ `#include <project_vertex>
      vFace = aFace;
      vMark = aMark;
      // Front of the depth range: draws over the world, still self-occludes.
      gl_Position.z = (gl_Position.z + gl_Position.w) * ${VIEWMODEL_DEPTH_RANGE.toFixed(3)} - gl_Position.w;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FLOOR_PARS}`)
      .replace('#include <color_fragment>', MARK_APPLY)
      .replace('#include <opaque_fragment>', FLOOR_APPLY)
  }
  mat.customProgramCacheKey = () => 'sc-weapon-viewmodel-v3'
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
