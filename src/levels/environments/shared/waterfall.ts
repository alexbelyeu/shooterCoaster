import * as THREE from 'three'
import { valueNoiseGlsl } from './noiseGlsl'

// A waterfall's falling sheet (#870, shared with Sky Harbour in #1172): foam streaks scrolling down over the water,
// soft at the sides, parted round the rider passing through it (#1224). uv.y is 1 at the lip, 0 at the foot. Works on a
// mesh or an InstancedMesh.

const vertex = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vec3 transformed = position;
    vec4 world = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      world = instanceMatrix * world;
    #endif
    vWorld = (modelMatrix * world).xyz;
    #include <project_vertex>
    #include <fog_vertex>
  }
`

/** The hole the rider tears in the sheet, world units: clear inside `inner`, whole from `outer`. */
const PARTING = { inner: 14, outer: 38 } as const

const fragment = /* glsl */ `
  #include <fog_pars_fragment>
  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uFoam;
  uniform float uStreaks;
  uniform float uSpray;
  uniform float uAcross;
  uniform vec3 uRider;
  varying vec2 vUv;
  varying vec3 vWorld;
  ${valueNoiseGlsl}
  void main() {
    // Streaks falling down the sheet, faster as they fall; warped across so they never band
    float across = vUv.x * uAcross;
    float down = 1.0 - vUv.y;
    float fall = down * (1.0 + 0.6 * down);
    float warp = vnoise(vec2(across * 6.0, fall * 2.0 - uTime * 0.4)) * 0.6;
    float streak = vnoise(vec2(across * uStreaks + warp * 4.0, fall * 6.0 - uTime * 2.4));
    streak = 0.55 * streak + 0.45 * vnoise(vec2(across * uStreaks * 2.4 - warp * 3.0, fall * 14.0 - uTime * 3.6));
    vec3 col = mix(uDeep, uFoam, smoothstep(0.35, 0.8, streak) * 0.85 + down * 0.25);
    // Parted round the rider passing through it, its torn edge white
    float part = smoothstep(${PARTING.inner.toFixed(1)}, ${PARTING.outer.toFixed(1)}, distance(vWorld, uRider));
    col = mix(uFoam, col, part);
    float edge = smoothstep(0.0, 0.12 / uAcross, vUv.x) * smoothstep(1.0, 1.0 - 0.12 / uAcross, vUv.x);
    // A spraying fall thins out over its lower part, gone before its foot
    float body = mix(1.0, 1.0 - smoothstep(0.35, 1.0, down), uSpray);
    gl_FragColor = vec4(col, edge * body * part * mix(0.75, 0.95, streak));
    #include <fog_fragment>
  }
`

type Rgb = readonly [number, number, number]

export interface WaterfallLook {
  /** The water between the streaks, as the shader's own rgb (no colour-space conversion). */
  deep: Rgb
  foam: Rgb
  /** Streaks across the sheet's width. */
  streaks: number
  /** Thins to spray over its lower part instead of landing whole (a fall into cloud). */
  spray: boolean
  /** How many sheets' worth of streaks (each `streaks` wide) span this one's width; 1 unless it is unusually wide. */
  across?: number
}

/**
 * The falling sheet's material; drive `uniforms.uTime` with game seconds, and `uRider` with the camera's world position on a
 * sheet the ride goes through (left alone, it sits far below the world and nothing parts).
 */
export function createWaterfallMaterial(look: WaterfallLook): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Vector3(...look.deep) },
      uFoam: { value: new THREE.Vector3(...look.foam) },
      uStreaks: { value: look.streaks },
      uSpray: { value: look.spray ? 1 : 0 },
      uAcross: { value: look.across ?? 1 },
      uRider: { value: new THREE.Vector3(0, -1e5, 0) },
    }]),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  })
}
