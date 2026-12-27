import * as THREE from 'three'

/** GLSL to add after each of three's shader chunks, by the chunk's name (`common`, `begin_vertex`...). */
type ChunkPatches = Record<string, string>

function addAfter(source: string, patches: ChunkPatches): string {
  for (const [chunk, glsl] of Object.entries(patches)) source = source.replace(`#include <${chunk}>`, `#include <${chunk}>\n${glsl}`)
  return source
}

/** Adds `uniforms` and GLSL to one of three's own materials, after any patch it already has; its program is cached under `key`. Returns the same material. */
export function patchShader<T extends THREE.Material>(
  material: T,
  key: string,
  uniforms: Record<string, THREE.IUniform>,
  vertex: ChunkPatches,
  fragment: ChunkPatches = {},
): T {
  const base = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = addAfter(shader.vertexShader, vertex)
    shader.fragmentShader = addAfter(shader.fragmentShader, fragment)
  }
  material.customProgramCacheKey = () => key
  return material
}

/** three's fog uniforms, a copy for one fogged `ShaderMaterial`. */
export const fogUniforms = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog)
