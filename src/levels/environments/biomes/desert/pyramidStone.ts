import * as THREE from 'three'
import { createRng } from '@/utils/rng'
import { LAMP_WARM } from '../../shared/lampGlow'
import { patchShader } from '../../shared/patchShader'
import { HARD, SOFT, toGeometry } from './mesaRock'
import { BOUNCE } from './sandRipples'

// The Pyramid's tiers as courses of the mesas' sandstone, one draw (#2209).

const COURSE = 16
const BLOCK = 64
export interface StoneBlock {
  pos: readonly [number, number, number]
  size: readonly [number, number, number]
}

export function buildPyramidStone(blocks: readonly StoneBlock[], courseHeight = COURSE): THREE.BufferGeometry {
  const rng = createRng(61)
  const pos: number[] = []
  const col: number[] = []
  const c = new THREE.Color()
  for (const { pos: at, size: [w, h, d] } of blocks) {
    // Only its corners are read, so it is never uploaded.
    const { position, normal } = new THREE.BoxGeometry(w, h, d, Math.ceil(w / BLOCK), Math.ceil(h / courseHeight), Math.ceil(d / BLOCK)).translate(...at).toNonIndexed().attributes
    pos.push(...position.array)
    // Six corners a block; the first two span its height.
    for (let i = 0; i < position.count; i++) {
      if (i % 6 === 0) {
        const y = Math.min(position.getY(i), position.getY(i + 1))
        const course = Math.round(y / courseHeight) % 2
        c.copy(SOFT).lerp(HARD, (normal.getY(i) || course ? 0.82 : 0.35) + (rng() - 0.5) * 0.25)
      }
      col.push(c.r, c.g, c.b)
    }
  }
  return toGeometry(pos, col)
}

/** `lampGlow`: how warm the torches turn the stone, on a Night Ride. */
export function createPyramidStoneMaterial(lampGlow: number): THREE.MeshPhongMaterial {
  const material = new THREE.MeshPhongMaterial({ vertexColors: true, emissive: LAMP_WARM, emissiveIntensity: 0.08 * lampGlow })
  return patchShader(material, 'pyramid-stone', {}, {}, { emissivemap_fragment: BOUNCE })
}
