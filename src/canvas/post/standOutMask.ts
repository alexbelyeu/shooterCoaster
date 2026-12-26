import * as THREE from 'three'
import { isTarget, markTargets } from '@/combat/standOut.hot'

/** More than any level has open at once (Sky Harbour's three shackles). */
const MAX_SPOTS = 8

/** `WebGLState.setBlending` as three 0.172 has it: its typings miss the two blend-colour arguments. */
type SetBlending = (
  blending: THREE.Blending, equation: number, src: number, dst: number,
  equationAlpha: number, srcAlpha: number, dstAlpha: number,
  color: THREE.Color, alpha: number, premultiplied: boolean,
) => void

/**
 * Stand-out targets (#2770): while installed, the scene's own draw leaves its alpha at 0 where a target shows and at 1
 * everywhere else, for `StandOutEffect` to draw the edge from. It is blend state alone, set after three's own, so no
 * mesh is drawn twice and no material changes, and one mesh and an instanced one are the same to it. `mark` runs once a
 * frame before the draw; `remove` takes it all out again.
 */
export function installTargetMask(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: () => THREE.Camera) {
  const { state } = gl
  const draw = gl.renderBufferDirect
  const setMaterial = state.setMaterial
  const setBlending = state.setBlending as unknown as SetBlending
  const context = gl.getContext()
  /** The mesh being drawn, if the draw is the scene's own (not a shadow's, a sign's screen or a full-screen pass). */
  let object: THREE.Object3D | null = null
  let alphaHeld = false

  // The targets that are only a spot on a bigger mesh, as their hit spheres: alpha alone, where nothing stands in front.
  const spots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.ZeroFactor,
  }), MAX_SPOTS)
  spots.frustumCulled = false
  spots.raycast = () => {}
  scene.add(spots)

  state.setMaterial = (material, ...rest) => {
    setMaterial(material, ...rest)
    if (!object || object === spots || !material.colorWrite) return
    const solid = !material.transparent && material.blending === THREE.NormalBlending
    const veil = material.transparent && material.blending === THREE.NormalBlending
    if ((solid || veil) && isTarget(object)) {
      // A see-through target (a jellyfish's bell) counts by how solid it is.
      setBlending(
        THREE.CustomBlending, THREE.AddEquation,
        solid || material.premultipliedAlpha ? THREE.OneFactor : THREE.SrcAlphaFactor,
        solid ? THREE.ZeroFactor : THREE.OneMinusSrcAlphaFactor,
        THREE.AddEquation, THREE.ZeroFactor, solid ? THREE.ZeroFactor : THREE.OneMinusSrcAlphaFactor,
        material.blendColor, material.blendAlpha, false,
      )
    } else if (!solid) {
      // Snow, smoke and glows in front of a target must not punch holes in it.
      context.colorMask(true, true, true, false)
      alphaHeld = true
    }
  }
  gl.renderBufferDirect = (cam, from, geometry, material, mesh, group) => {
    object = from === scene && cam === camera() ? mesh : null
    draw.call(gl, cam, from, geometry, material, mesh, group)
    object = null
    // Back to what three's own cache holds it to be.
    if (alphaHeld) context.colorMask(true, true, true, true)
    alphaHeld = false
  }
  return {
    mark: () => markTargets(spots),
    remove: () => {
      gl.renderBufferDirect = draw
      state.setMaterial = setMaterial
      scene.remove(spots)
      spots.geometry.dispose()
      spots.material.dispose()
      spots.dispose()
    },
  }
}
