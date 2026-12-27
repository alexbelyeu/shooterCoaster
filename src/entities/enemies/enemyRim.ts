import * as THREE from 'three'

/**
 * Fresnel rim light for enemy materials.
 *
 * Adds `rimColor * intensity * (1 - N·V)^power` to the lit colour just before
 * output (and before fog), so every enemy gets a bright silhouette edge that
 * separates it from terrain and sky regardless of the biome's lighting.
 *
 * It also scales the scene fog for enemies (`fog`, default 0.6): enemies keep
 * more of their colour at distance than the terrain behind them, which is the
 * single biggest readability win in the pale arctic/desert fog.
 *
 * Works with MeshLambertMaterial, MeshPhongMaterial, MeshStandardMaterial and MeshPhysicalMaterial
 * (all expose `normal` and `vViewPosition` in the fragment shader). The patch is
 * applied once to each shared singleton material; rim parameters are per-material
 * uniforms, so all rim materials of the same type share one compiled program.
 */
export interface RimOptions {
  color?: THREE.ColorRepresentation
  /** Peak added radiance at grazing angles (linear). */
  intensity?: number
  /** Fresnel exponent: higher = thinner edge. */
  power?: number
  /** Multiplier on the scene fog factor for this material (1 = normal fog). */
  fog?: number
  /**
   * A white key light from the camera, on this material alone, for a boss the sun backlights (#2097);
   * a scene light instead would change every program's light count and recompile them all mid-ride.
   */
  key?: number
}

export interface RimUniforms {
  uRimColor: { value: THREE.Color }
  uRimIntensity: { value: number }
  uRimPower: { value: number }
  uEnemyFog: { value: number }
  uKey: { value: number }
  uRimLift: typeof RIM_LIFT
}

type LitMaterial = THREE.MeshLambertMaterial | THREE.MeshPhongMaterial | THREE.MeshStandardMaterial

/** Warm white, ~0.6 — the default from the readability spec (issue #15). */
export const DEFAULT_RIM: Required<Omit<RimOptions, 'key'>> = {
  color: '#fff0dc',
  intensity: 0.6,
  power: 2.5,
  fog: 0.6,
}

const RIM_CACHE_KEY = 'sc-enemy-rim-v3'

/**
 * One uniform shared by every rim material (as `FIRE_FLICKER` is by the gym's grime): it scales each rim from its
 * own intensity. No registry, so per-enemy materials (crow, lanternfly) leave nothing behind when disposed, and a
 * material made after `setRimLift` still gets the lift.
 */
export const RIM_LIFT = { value: 1 }

/**
 * Scales every enemy's rim (1 = as authored): a night atmosphere's `enemyRimLift` (#829), so enemies keep a bright
 * edge against a dark sky. Scene-wide.
 */
export function setRimLift(lift: number): void {
  RIM_LIFT.value = lift
}

const RIM_PARS = /* glsl */ `
uniform vec3 uRimColor;
uniform float uRimIntensity, uRimLift, uRimPower, uEnemyFog, uKey;
`

const RIM_APPLY = /* glsl */ `
{
  float rimNdV = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  outgoingLight += uRimColor * (uRimIntensity * uRimLift * pow(1.0 - rimNdV, uRimPower));
  outgoingLight += diffuseColor.rgb * (uKey * rimNdV);
}
#include <opaque_fragment>
`

const ENEMY_FOG = /* glsl */ `
#ifdef USE_FOG
#ifdef FOG_EXP2
float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
#else
float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
#endif
gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor * uEnemyFog);
#endif
`

/**
 * Patch a shared enemy material with the rim term. Returns the same material so
 * it can wrap a `new THREE.Mesh*Material(...)` expression. Idempotent.
 */
export function withRim<T extends LitMaterial>(material: T, options: RimOptions = {}): T {
  if (material.userData.rim) return material
  const uniforms: RimUniforms = {
    uRimColor: { value: new THREE.Color(options.color ?? DEFAULT_RIM.color) },
    uRimIntensity: { value: options.intensity ?? DEFAULT_RIM.intensity },
    uRimPower: { value: options.power ?? DEFAULT_RIM.power },
    uEnemyFog: { value: options.fog ?? DEFAULT_RIM.fog },
    uKey: { value: options.key ?? 0 },
    uRimLift: RIM_LIFT,
  }
  material.userData.rim = uniforms
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${RIM_PARS}`)
      .replace('#include <opaque_fragment>', RIM_APPLY)
      .replace('#include <fog_fragment>', ENEMY_FOG)
  }
  // Same key for every rim material: the shader source is identical and the
  // per-material values live in uniforms, so programs are shared per material type.
  material.customProgramCacheKey = () => RIM_CACHE_KEY
  return material
}

/** Chains `edit` and its uniforms after `material`'s own patch, under its own program key. */
function chained<T extends THREE.Material>(
  material: T,
  key: string,
  uniforms: Record<string, THREE.IUniform>,
  edit: (shader: THREE.WebGLProgramParametersWithUniforms) => void,
): T {
  const base = material.onBeforeCompile
  const baseKey = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    edit(shader)
  }
  material.customProgramCacheKey = () => `${baseKey}-${key}`
  return material
}

/** Chains a fragment patch after `material`'s rim, with its own uniforms and program key. */
export const withEmissivePatch = <T extends THREE.Material>(
  material: T, key: string, uniforms: Record<string, THREE.IUniform>, pars: string, apply: string,
): T => chained(material, key, uniforms, (shader) => {
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${pars}`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${apply}`)
})

/** Chains a vertex patch: `apply` moves `transformed` alone, so the material must take its normals flat or not at all. */
export const withVertexPatch = <T extends THREE.Material>(
  material: T, key: string, uniforms: Record<string, THREE.IUniform>, pars: string, apply: string,
): T => chained(material, key, uniforms, (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${pars}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${apply}`)
})
