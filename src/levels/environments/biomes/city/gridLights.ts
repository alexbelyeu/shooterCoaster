import * as THREE from 'three'
import { STREET_GRID } from './config'
import { createGridState, DISTRICT, fadeWidth, GRID_DOWN, litAt, RELIGHT, SURGE, SURGES } from './grid'

/**
 * Grid Down's live state (#1406): the fronts now, which `GridDown.tsx` steps every frame (`grid.ts` `stepGrid`) and
 * puts back to "never reached" when it unmounts, so without it the city is lit. The traffic reads it on the CPU
 * (`liveLitAt`); every city material on the mains (the towers' windows, the neon, the cars' lights) reads its uniforms,
 * each front as (centre x, centre z, radius, fade width), the hub hits' districts (#1408) as an array of them.
 */
export const LIVE_GRID = createGridState()

export const GRID_UNIFORMS = {
  uGridDown: { value: new THREE.Vector4() },
  uGridUp: { value: new THREE.Vector4() },
  uGridDistricts: { value: Array.from({ length: DISTRICT.max }, () => new THREE.Vector4()) },
  /** The surge's place (y the height its light comes from) and its light, dimmed to its level. */
  uSurgeAt: { value: new THREE.Vector3() },
  uSurge: { value: new THREE.Color(0) },
}

/** Seconds since the lockdown's first signal came on (`LOCKDOWN_AT`), for the neon's `alarm` pattern; negative before. */
export const LOCKDOWN_AGE = { value: -1 }

/** How high over the street a surge's light burns. */
export const SURGE_Y = 60

/** Writes `LIVE_GRID`'s fronts into the shared uniforms. */
export function writeGridUniforms(): void {
  const { down, up, surge, surgeLevel } = LIVE_GRID
  GRID_UNIFORMS.uGridDown.value.set(down.x, down.z, down.radius, fadeWidth(GRID_DOWN.speed))
  GRID_UNIFORMS.uGridUp.value.set(up.x, up.z, up.radius, fadeWidth(RELIGHT.speed))
  const { x, z, color } = SURGES[surge]
  GRID_UNIFORMS.uSurgeAt.value.set(x, SURGE_Y, z)
  GRID_UNIFORMS.uSurge.value.fromArray(color).multiplyScalar(surgeLevel)
  const districts = GRID_UNIFORMS.uGridDistricts.value
  for (let i = 0; i < DISTRICT.max; i++) {
    const d = LIVE_GRID.districts[i]
    districts[i].set(d.x, d.z, d.radius, DISTRICT.edge)
  }
}

/** Back to "never reached": the city lit (the level unmounting). */
export function resetGrid(): void {
  Object.assign(LIVE_GRID, createGridState())
  LOCKDOWN_AGE.value = -1
  writeGridUniforms()
}
resetGrid()

/** The power at (x, z) now. */
export const liveLitAt = (x: number, z: number): number => litAt(LIVE_GRID, x, z)

const PITCH = STREET_GRID.pitch.toFixed(1)

/** `surgeLight(p, n)`: a surge's light on a surface at p facing n . */
export const surgeGlsl = /* glsl */ `
uniform vec3 uSurgeAt;
uniform vec3 uSurge;
vec3 surgeLight(vec3 p, vec3 n) {
  vec3 to = uSurgeAt - p;
  float d = length(to);
  return uSurge * max(dot(n, to) / d, 0.0) * exp(-d / 260.0) * 2.8;
}
`

/** `gridLit(xz)`: 1 powered, 0 out, as `grid.ts` `litAt`. For the vertex shader's head. */
export const gridLitGlsl = /* glsl */ `
uniform vec4 uGridDown;
uniform vec4 uGridUp;
uniform vec4 uGridDistricts[${DISTRICT.max}];
${surgeGlsl}
float gridPassed(vec4 front, vec2 xz) {
  vec2 cell = floor(xz / ${PITCH} + 0.5);
  float lag = fract(sin(cell.x * 12.9898 + cell.y * 78.233) * 43758.5453);
  float d = length(cell * ${PITCH} - front.xy) + ${(GRID_DOWN.jitter * STREET_GRID.pitch).toFixed(1)} * lag;
  return clamp((front.z - d) / front.w, 0.0, 1.0);
}
float gridLit(vec2 xz) {
  float back = gridPassed(uGridUp, xz);
  for (int i = 0; i < ${DISTRICT.max}; i++) back = max(back, gridPassed(uGridDistricts[i], xz));
  if (distance(floor(xz / ${PITCH} + 0.5) * ${PITCH}, uSurgeAt.xz) < ${SURGE.radius.toFixed(1)}) back = max(back, max(uSurge.r, uSurge.g));
  return max(1.0 - gridPassed(uGridDown, xz), back);
}
`
