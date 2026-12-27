import * as THREE from 'three'

/** Warm lamplight a lit ride or stall adds at night (#829), scaled by the atmosphere's `lampGlow`. */
export const LAMP_WARM = new THREE.Color('#ffb860')

/** Lights `material` from inside by `amount` of `LAMP_WARM` (0 = unlit, the day look); in place, no allocation. */
export function setLampGlow(material: THREE.MeshPhongMaterial, amount: number): void {
  material.emissive.copy(LAMP_WARM).multiplyScalar(amount)
}

/** A material that adds its light to what is behind it (glows, beams, flames). */
export const ADDITIVE = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const

/** A `w` × `h` canvas to draw on and the texture that shows it (the caller disposes it). */
export function canvasTexture(w: number, h: number): [CanvasRenderingContext2D, THREE.CanvasTexture] {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return [canvas.getContext('2d')!, new THREE.CanvasTexture(canvas)]
}

/** Soft round sprite so Points read as bulbs and flames, not squares (the caller disposes it). */
export function buildDotTexture(): THREE.Texture {
  const size = 32
  const [ctx, texture] = canvasTexture(size, size)
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.45, 'rgba(255,255,255,0.9)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)
  return texture
}
