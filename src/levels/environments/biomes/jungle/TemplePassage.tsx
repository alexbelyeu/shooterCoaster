import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { buildDotTexture } from '@/levels/environments/shared/lampGlow'
import { TEMPLE, TEMPLE_PASSAGE } from './config'

/** Torches down both walls, `inset` off them (past the glow's radius, or the wall cuts its sprite square), glyph panels between. */
const TORCH = { spacing: 110, height: 30, glow: 18, inset: 10 } as const
const GLYPH = { width: 28, height: 9, y: 20 } as const

/**
 * The dark ride's passage through the temple's bottom tier (#1238), in the temple's frame: torches and glyph panels down
 * both walls, emissive with no lights (the dark section's muzzle flash is the only one), like the Desert pyramid's passage.
 */
export default function TemplePassage() {
  const a = useMemo(() => {
    const { z, halfWidth } = TEMPLE_PASSAGE
    const run = Math.floor((2 * TEMPLE.base - TORCH.spacing) / TORCH.spacing)
    const torches: number[] = []
    const panels: THREE.BufferGeometry[] = []
    for (let k = 0; k <= run; k++) {
      const x = (k - run / 2) * TORCH.spacing
      for (const side of [-1, 1]) {
        torches.push(x, TORCH.height, z + side * (halfWidth - TORCH.inset))
        if (k < run) panels.push(new THREE.BoxGeometry(GLYPH.width, GLYPH.height, 2).translate(x + TORCH.spacing / 2, GLYPH.y, z + side * (halfWidth - 1)))
      }
    }
    const dot = buildDotTexture()
        return {
      torches: new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(torches, 3)),
      glyphs: mergeGeometries(panels),
      dot,
      glyphMat: new THREE.MeshBasicMaterial({ color: '#ffaa00', toneMapped: false }),
      glowMat: new THREE.PointsMaterial({ map: dot, transparent: true, depthWrite: false, toneMapped: false, color: '#ffb050', size: TORCH.glow, blending: THREE.AdditiveBlending }),
    }
  }, [])

  useEffect(() => () => Object.values(a).forEach((r) => r.dispose()), [a])

  return (
    <group position={[TEMPLE.x, TEMPLE.ground, TEMPLE.z]} rotation-y={TEMPLE.yaw}>
      <mesh geometry={a.glyphs} material={a.glyphMat} />
      <points geometry={a.torches} material={a.glowMat} />
    </group>
  )
}
