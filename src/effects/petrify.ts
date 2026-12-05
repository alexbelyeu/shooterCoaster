/**
 * The Medusa's stone (#1395): shared uniforms that every patched material reads (the gym's walls, floor and holds, the
 * track's rails), so the stone spreads with her gaze with no new material per frame. Medusa.tsx sets them each frame of
 * her stare and puts them back to nothing when she goes; with reach 0 (every other level and moment) nothing is stone.
 */
import * as THREE from 'three'

/** `xyz` the world point the stone spreads from, `w` how far out from it everything is stone. */
export const PETRIFY = { value: new THREE.Vector4(0, 0, 0, 0) }
/** How far out from the same point the stone has cracked off again. */
export const PETRIFY_BREAK = { value: 0 }
/** 0..1: grey creeping in from the screen's edges (`ColourGradeEffect`) while the stone holds the rider. */
export const PETRIFY_EDGE = new THREE.Uniform(0)

/** Puts the stone back to nothing. */
export function clearPetrify(): void {
  PETRIFY.value.set(0, 0, 0, 0)
  PETRIFY_BREAK.value = 0
  PETRIFY_EDGE.value = 0
}

/** World units over which a stone front fades in, and the pale line of dust along it. */
const FRONT = 70

const vertexHead = /* glsl */ `
varying vec3 vPetrifyPos;
`

const vertexBody = /* glsl */ `
{
  vec4 petrifyWorld = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  petrifyWorld = instanceMatrix * petrifyWorld;
  #endif
  vPetrifyPos = (modelMatrix * petrifyWorld).xyz;
}
`

const fragmentHead = /* glsl */ `
varying vec3 vPetrifyPos;
uniform vec4 uPetrify;
uniform float uPetrifyBreak;
`

// Grey, grained stone keeping a little of the surface's light and dark, its glow gone; a pale line of dust on each front.
const fragmentBody = /* glsl */ `
{
  float petrifyD = distance(vPetrifyPos, uPetrify.xyz);
  float petrifyOn = step(0.5, uPetrify.w);
  float petrify = petrifyOn * (1.0 - smoothstep(uPetrify.w - ${FRONT.toFixed(1)}, uPetrify.w, petrifyD))
    * smoothstep(uPetrifyBreak - ${FRONT.toFixed(1)}, uPetrifyBreak, petrifyD);
  float petrifyLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  float petrifyGrain = fract(sin(dot(floor(vPetrifyPos * 0.08), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  vec3 petrifyStone = vec3(0.62, 0.61, 0.57) * (0.6 + 0.5 * petrifyLuma) * (0.88 + 0.24 * petrifyGrain);
  diffuseColor.rgb = mix(diffuseColor.rgb, petrifyStone, petrify);
  totalEmissiveRadiance *= 1.0 - petrify;
  float petrifyFront = petrifyOn * max(
    1.0 - smoothstep(0.0, ${(FRONT * 0.5).toFixed(1)}, abs(petrifyD - uPetrify.w)),
    step(0.5, uPetrifyBreak) * (1.0 - smoothstep(0.0, ${(FRONT * 0.5).toFixed(1)}, abs(petrifyD - uPetrifyBreak))));
  totalEmissiveRadiance += vec3(0.5, 0.52, 0.48) * petrifyFront;
}
`

const LIGHTS = /#include <lights_(physical|phong|lambert|toon)_fragment>/

/** Adds the stone to `material` (keeps any earlier `onBeforeCompile`); returns the same material. */
export function withPetrify<T extends THREE.Material>(material: T): T {
  const prevCompile = material.onBeforeCompile
  const prevKey = material.customProgramCacheKey
  material.onBeforeCompile = (shader, renderer) => {
    prevCompile.call(material, shader, renderer)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${vertexHead}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${vertexBody}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${fragmentHead}`)
      .replace(LIGHTS, (chunk) => `${fragmentBody}\n${chunk}`)
    shader.uniforms.uPetrify = PETRIFY
    shader.uniforms.uPetrifyBreak = PETRIFY_BREAK
  }
  material.customProgramCacheKey = () => `${prevKey.call(material)}|sc-petrify`
  return material
}
