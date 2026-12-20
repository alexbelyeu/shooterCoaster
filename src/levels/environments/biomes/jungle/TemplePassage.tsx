import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { buildDotTexture } from '@/levels/environments/shared/lampGlow'
import type { ArcTable } from '@/track/arcLength'
import { distanceAtT } from '@/track/arcLength.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import { glyphFlare, type BloomSpan } from './bloom'
import { TEMPLE, TEMPLE_PASSAGE } from './config'
import { PASSAGE_TORCH, passageLinerGeometry, passageTorches, TEMPLE_GLYPH, templeGlyphs } from './templeGeometry'

/** The torches' glow sprite's size; glyph panels hang between them. */
const TORCH_GLOW = 18
const GLYPH = { width: 28, height: 9, y: 20 } as const
/** The glyphs' gold, and how much brighter it burns at the flare's height (`glyphFlare`): unlit, the faces' carvings are dim. */
const GOLD = new THREE.Color('#ffaa00')
const FLARE_GAIN = 2.6
const CARVED = 0.28

/** `g` with its every vertex coloured `shade` (grey), for the glyphs' one vertex-coloured unlit material (no normals). */
function shaded(g: THREE.BufferGeometry, shade: number): THREE.BufferGeometry {
  g.deleteAttribute('normal')
  return g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(shade), 3))
}

/**
 * The dark ride's passage through the temple's bottom tier (#1238), in the temple's frame: torches and glyph panels down
 * both walls, emissive with no lights (the dark section's muzzle flash is the only one), like the Desert pyramid's passage,
 * over masonry with the torches' light baked in (`passageLinerGeometry`, #2124), so the stone round each torch reads lit.
 * The glyphs carved round its tiers outside, dim, and as the car leaves by the east door every glyph flares gold and stays
 * aglow (the Bloom, #1418: `glyphFlare`).
 */
export default function TemplePassage({ track, span }: { track: ArcTable; span: BloomSpan }) {
  const a = useMemo(() => {
    const { z, halfWidth } = TEMPLE_PASSAGE
    const torches = passageTorches()
    const panels: THREE.BufferGeometry[] = []
    for (let k = 0; k < torches.length - 2; k++) {
      const [x, , tz] = torches[k]
      panels.push(shaded(new THREE.BoxGeometry(GLYPH.width, GLYPH.height, 2).translate(x + PASSAGE_TORCH.spacing / 2, GLYPH.y, z + Math.sign(tz - z) * (halfWidth - 1)), 1))
    }
    for (const { at, yaw } of templeGlyphs()) {
      panels.push(shaded(new THREE.PlaneGeometry(TEMPLE_GLYPH.width, TEMPLE_GLYPH.height).rotateY(yaw).translate(...at), CARVED))
    }
    const dot = buildDotTexture()
    return {
      torches: new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(torches.flat(), 3)),
      liner: passageLinerGeometry(),
      linerMat: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
      glyphs: mergeGeometries(panels),
      dot,
      glyphMat: new THREE.MeshBasicMaterial({ color: GOLD, vertexColors: true, toneMapped: false }),
      glowMat: new THREE.PointsMaterial({ map: dot, transparent: true, depthWrite: false, toneMapped: false, color: '#ffb050', size: TORCH_GLOW, blending: THREE.AdditiveBlending }),
    }
  }, [])

  useEffect(() => () => Object.values(a).forEach((r) => r.dispose()), [a])

  useFrame(() => {
    a.glyphMat.color.copy(GOLD).multiplyScalar(1 + FLARE_GAIN * glyphFlare(span, distanceAtT(track, rideProgress())))
  })

  return (
    <group position={[TEMPLE.x, TEMPLE.ground, TEMPLE.z]} rotation-y={TEMPLE.yaw}>
      <mesh geometry={a.liner} material={a.linerMat} />
      <mesh geometry={a.glyphs} material={a.glyphMat} />
      <points geometry={a.torches} material={a.glowMat} />
    </group>
  )
}
