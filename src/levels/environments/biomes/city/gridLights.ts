import * as THREE from 'three'
import { STREET_GRID } from './config'
import { createGridState, fadeWidth, GRID_DOWN, litAt, RELIGHT } from './grid'

/**
 * Grid Down's live state (#1406): the fronts now, which `GridDown.tsx` steps every frame (`grid.ts` `stepGrid`) and
 * puts back to "never reached" when it unmounts, so without it the city is lit. The traffic reads it on the CPU
 * (`liveLitAt`); every city material on the mains (the towers' windows, the neon, the cars' lights) reads its uniforms,
 * each front as (centre x, centre z, radius, fade width).
 */
export const LIVE_GRID = createGridState()

export const GRID_UNIFORMS = {
  uGridDown: { value: new THREE.Vector4() },
  uGridUp: { value: new THREE.Vector4() },
}

/** Writes `LIVE_GRID`'s fronts into the shared uniforms. */
export function writeGridUniforms(): void {
  const { down, up } = LIVE_GRID
  GRID_UNIFORMS.uGridDown.value.set(down.x, down.z, down.radius, fadeWidth(GRID_DOWN.speed))
  GRID_UNIFORMS.uGridUp.value.set(up.x, up.z, up.radius, fadeWidth(RELIGHT.speed))
}

/** Back to "never reached": the city lit (the level unmounting). */
export function resetGrid(): void {
  Object.assign(LIVE_GRID.down, createGridState().down)
  Object.assign(LIVE_GRID.up, createGridState().up)
  writeGridUniforms()
}
resetGrid()

/** The power at (x, z) now. */
export const liveLitAt = (x: number, z: number): number => litAt(LIVE_GRID, x, z)

/** Adds the uniforms to a material's shader (`onBeforeCompile`). */
export function addGridUniforms(shader: THREE.WebGLProgramParametersWithUniforms): void {
  shader.uniforms.uGridDown = GRID_UNIFORMS.uGridDown
  shader.uniforms.uGridUp = GRID_UNIFORMS.uGridUp
}

/** `gridLit(xz)`: 1 powered, 0 out, as `grid.ts` `litAt`. For the vertex shader's head. */
export const gridLitGlsl = /* glsl */ `
uniform vec4 uGridDown;
uniform vec4 uGridUp;
float gridPassed(vec4 front, vec2 xz) {
  const float PITCH = ${STREET_GRID.pitch.toFixed(1)};
  vec2 cell = floor(xz / PITCH + 0.5);
  float lag = fract(sin(cell.x * 12.9898 + cell.y * 78.233) * 43758.5453);
  float d = length(cell * PITCH - front.xy) + ${GRID_DOWN.jitter.toFixed(2)} * PITCH * lag;
  return clamp((front.z - d) / front.w, 0.0, 1.0);
}
float gridLit(vec2 xz) {
  return max(1.0 - gridPassed(uGridDown, xz), gridPassed(uGridUp, xz));
}
`
