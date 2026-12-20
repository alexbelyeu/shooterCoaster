import * as THREE from 'three'

/**
 * The Hall of Mirrors' glass (#2102): no render target, a fake in the fragment shader. Facing glass down both walls shows
 * the hall repeated behind it: from the eye, a ray through the glass is traced past `layers` images of the opposite wall,
 * each `gap` deeper, where it meets a painted frame ringed with bulbs, a light ring, the striped canopy above or the dark
 * floor, or the next image of the glass (dimmer each bounce). A panel's warp (`panelWarp`) stretches and bends what it
 * shows. The real balloons' reflections are drawn over it as copies (`MirrorMaze.tsx`). Unlit, so it reads in the dark tube.
 */
export interface MirrorHall {
  /** Arc between neighbouring panels' centres. */
  pitch: number
  /** Glass to the glass across the tube. */
  gap: number
  /** The painted frame's width round the glass. */
  frame: number
  /** The light ring's half length along the track. */
  ring: number
  paints: readonly THREE.Color[]
  /** The canopy's two stripes and the light rings, as `MirrorMaze.tsx` draws them. */
  stripes: readonly [THREE.Color, THREE.Color]
  ringLight: THREE.Color
}

/** Per instance: its frame's paint index, its wall (+1 right, -1 left: the glass's x runs backwards on the left), its warp. */
export const MIRROR_PANEL_ATTRIBUTE = 'aPanel'

const VERTEX_PARS = /* glsl */ `
attribute vec4 aPanel;
varying vec4 vPanel;
varying vec2 vGlass;
varying vec2 vHalf;
varying vec3 vRay;
`

// After `project_vertex`: the glass point in world units off the panel's centre, and the eye's ray to it in the panel's axes.
const VERTEX_MAIN = /* glsl */ `
mat4 panelToWorld = modelMatrix * instanceMatrix;
vec3 axisX = panelToWorld[0].xyz;
vec3 axisY = panelToWorld[1].xyz;
vec2 size = vec2(length(axisX), length(axisY));
vHalf = size * 0.5;
vGlass = position.xy * size;
vec3 ray = (panelToWorld * vec4(position, 1.0)).xyz - cameraPosition;
vRay = vec3(dot(ray, axisX / size.x), dot(ray, axisY / size.y), dot(ray, normalize(panelToWorld[2].xyz)));
vPanel = aPanel;
`

const FRAGMENT_PARS = /* glsl */ `
uniform vec4 uHall;
uniform vec3 uPaint[4];
uniform vec3 uStripe[2];
uniform vec3 uRingLight;
varying vec4 vPanel;
varying vec2 vGlass;
varying vec2 vHalf;
varying vec3 vRay;

vec3 hallPaint(float i) {
  int k = int(mod(i, 4.0));
  return k == 0 ? uPaint[0] : k == 1 ? uPaint[1] : k == 2 ? uPaint[2] : uPaint[3];
}

// Distance to the nearest of n evenly spaced points from -h to h.
float bulbGap(float x, float h, float n) {
  float step = 2.0 * h / (n - 1.0);
  return abs(x + h - step * floor((x + h) / step + 0.5));
}

vec3 hallOfMirrors() {
  float pitch = uHall.x;
  float gap = uHall.y;
  float frame = uHall.z;
  float into = max(vRay.z * -1.0, 1e-3);
  vec2 slope = vRay.xy / into;
  float stretch = vPanel.z;
  vec2 glass = vGlass;
  glass.x += vPanel.w * vHalf.x * sin(glass.y / vHalf.y * 3.2 + vPanel.x);
  vec3 colour = vec3(0.0);
  float keep = 1.0;
  for (int k = 1; k <= 3; k++) {
    vec2 q = glass + slope * gap * float(k);
    q.y /= stretch;
    float cell = floor(q.x / pitch + 0.5);
    float x = q.x - cell * pitch;
    vec2 a = vec2(abs(x), abs(q.y));
    if (a.x < vHalf.x && a.y < vHalf.y) {
      keep *= 0.6;
      continue;
    }
    vec2 rim = vHalf + frame;
    if (a.x < rim.x && a.y < rim.y) {
      vec2 mid = vHalf + 0.5 * frame;
      float across = a.y > vHalf.y ? length(vec2(bulbGap(x, mid.x, 7.0), a.y - mid.y)) : length(vec2(a.x - mid.x, bulbGap(q.y, mid.y, 5.0)));
      float bulb = 1.0 - smoothstep(0.12 * frame, 0.4 * frame, across);
      colour += keep * mix(hallPaint(vPanel.x + cell * vPanel.y) * 0.5, vec3(1.0, 0.8, 0.5), bulb);
      keep = 0.0;
      break;
    }
    float ring = 1.0 - smoothstep(uHall.w, uHall.w * 2.0, abs(a.x - 0.5 * pitch));
    vec3 wall = q.y > rim.y ? uStripe[int(mod(floor(q.x / (0.25 * pitch)), 2.0))] * 0.7 : vec3(0.03, 0.025, 0.04);
    colour += keep * mix(wall, uRingLight, ring);
    keep = 0.0;
    break;
  }
  colour += keep * vec3(0.05, 0.06, 0.09);
  // Silvered: cooler, and brighter where the glass is seen edge on, with a sheen across it.
  float edgeOn = clamp(1.0 - into / length(vRay), 0.0, 1.0);
  vec2 n = vGlass / vHalf;
  float sheen = exp(-pow((n.x + 0.6 * n.y) * 2.2, 2.0));
  return colour * vec3(0.86, 0.93, 1.0) * (0.8 + 0.35 * edgeOn) + vec3(0.06, 0.07, 0.08) * sheen;
}
`

export function createMirrorGlassMaterial(hall: MirrorHall): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial()
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHall = { value: new THREE.Vector4(hall.pitch, hall.gap, hall.frame, hall.ring) }
    shader.uniforms.uPaint = { value: hall.paints.slice(0, 4) }
    shader.uniforms.uStripe = { value: [...hall.stripes] }
    shader.uniforms.uRingLight = { value: hall.ringLight }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX_MAIN}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_PARS}`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb = hallOfMirrors();\n#include <color_fragment>')
  }
  material.customProgramCacheKey = () => 'mirror-glass'
  return material
}
