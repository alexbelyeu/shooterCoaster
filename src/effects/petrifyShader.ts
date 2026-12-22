/** The Medusa's stone as shader text (#1395): patched into the gym's materials and, through `World.railShader`, the rails. */
import * as THREE from 'three'
import { PETRIFY, PETRIFY_BREAK } from './petrify'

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

/** Adds the stone to `material` (keeps any earlier `onBeforeCompile`), the hall's by default; returns the same material. */
export function withPetrify<T extends THREE.Material>(material: T, stone = PETRIFY, broken = PETRIFY_BREAK): T {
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
    shader.uniforms.uPetrify = stone
    shader.uniforms.uPetrifyBreak = broken
  }
  material.customProgramCacheKey = () => `${prevKey.call(material)}|sc-petrify`
  return material
}
