import { useMemo } from 'react'
import * as THREE from 'three'
import { withEmissivePatch, withRim, withVertexPatch } from '@/entities/enemies/enemyRim'
import { useDispose } from './useDispose'

/**
 * Three soft-edged tones of the vertex colour, cool in the shade and warm in the light, whatever the light's strength: a dark
 * world's champion is as bright as a sunlit one's. `vDome` rounds the normals about each mesh's middle, so a flat plate shades too.
 * The light comes from the side the scene's first directional one is on (the sun, the moon or the lamps' key), but always rakes
 * across the picture: straight on or from behind it would leave a champion, who always faces the rider, one tone again.
 */
const TONES = /* glsl */ `
#if NUM_DIR_LIGHTS > 0
{
  vec2 side = normalize(directionalLights[0].direction.xy + vec2(0.0, 0.15));
  float lit = dot(normalize(normal + vDome / 100.0), normalize(vec3(side, 0.45)));
  vec3 tone = mix(vec3(0.42, 0.44, 0.62), vec3(1.2), smoothstep(0.18, 0.34, lit));
  tone = mix(tone, vec3(2.4, 2.25, 1.9), smoothstep(0.6, 0.74, lit));
  vec3 paint = diffuseColor.rgb + 0.015;
  // Held under white as it brightens, so a pale champion keeps its colour in the light.
  totalEmissiveRadiance = paint * tone / (1.0 + paint * max(tone - 1.0, 0.0));
  diffuseColor.rgb = vec3(0.0);
}
#endif
`

export function championMaterial(): THREE.Material {
  const rimmed = withRim(new THREE.MeshLambertMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide }), { intensity: 0.4, power: 3 })
  const domed = withVertexPatch(rimmed, 'dome', {}, /* glsl */ `varying vec3 vDome;`, /* glsl */ `vDome = mat3(modelViewMatrix) * transformed;`)
  return withEmissivePatch(domed, 'tones', {}, /* glsl */ `varying vec3 vDome;`, TONES)
}

/** What a champion's meshes are drawn with, but for the one that glows (`Champion.glow`, `useUnlit`). */
export function useChampionMaterial(): THREE.Material {
  const material = useMemo(championMaterial, [])
  useDispose(material)
  return material
}
