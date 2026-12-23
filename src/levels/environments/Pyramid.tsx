import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import StaticInstances from './shared/StaticInstances'
import {
  PYRAMID_BASE_SIZE,
  PYRAMID_HEIGHT,
  PYRAMID_LAYER_COUNT,
  PYRAMID_LAYER_HEIGHT,
  PYRAMID_SHRINK,
} from './landmarkDimensions'
import { buildDotTexture } from './shared/lampGlow'
import { useDispose } from './shared/useDispose'
import { buildPassageRock, PASSAGE_RELIEF } from './biomes/desert/passageRock'
import { COLOSSI, KING } from './biomes/desert/colossi'
import { buildPyramidStone, createPyramidStoneMaterial, type StoneBlock } from './biomes/desert/pyramidStone'
import { DARK_LIT } from '@/track/darkSection.hot'
import { sceneSeconds } from '@/testing/e2eState'

interface PyramidProps {
  position?: [number, number, number]
  yaw?: number
  /** A passage through tier `layer` along the Pyramid's x (#864): `width` wide, `height` up from the tier's floor, torchlit. */
  passage?: { layer: number; width: number; height: number }
  /** The atmosphere's `lampGlow`: torches burning on every layer's corners and the stone warm under them at night (#880). */
  lampGlow?: number
}

/** Passage torches; `inset` off the wall exceeds the glow's radius, or the wall cuts its sprite square. */
const PASSAGE_TORCH = { spacing: 110, height: 38, flame: 7, glow: 18, inset: 10 } as const

/** The passage rock's brightness by its torches alone, and in the sun mirror's light (`DARK_LIT`, #1362). */
const PASSAGE_ROCK = { dim: 0.6, lit: 1.5 } as const

/** A torch's flame: a cone standing on its base, sized to read from the ride a couple of kilometres off. */
const TORCH_RADIUS = 10
const TORCH_HEIGHT = 34

/** Stepped sandstone pyramid with glowing hieroglyph panels and a spinning golden capstone, and the avenue of colossi up to it. */
export default function Pyramid({ position = [800, 0, -600], yaw = 0, passage, lampGlow = 0 }: PyramidProps) {
  const capstoneRef = useRef<THREE.Mesh>(null)

  const { torches, cornerTorches, ...built } = useMemo(() => {
    const blocks: StoneBlock[] = []
    const glyphs: StoneBlock[] = []
    const torches: number[] = []
    const cornerTorches: THREE.Matrix4[] = []
    for (let i = 0; i < PYRAMID_LAYER_COUNT; i++) {
      const size = PYRAMID_BASE_SIZE * PYRAMID_SHRINK ** i
      const floor = i * PYRAMID_LAYER_HEIGHT
      const y = floor + PYRAMID_LAYER_HEIGHT / 2
      const cut = i === passage?.layer
      if (cut) {
        // Two side blocks and a lintel round the passage's rock lining; torches along both walls.
        const width = passage.width + 2 * PASSAGE_RELIEF
        const height = passage.height + PASSAGE_RELIEF
        const side = (size - width) / 2
        const run = Math.floor((size - PASSAGE_TORCH.spacing) / PASSAGE_TORCH.spacing)
        for (const s of [-1, 1]) {
          blocks.push({ pos: [0, y, (s * (width + side)) / 2], size: [size, PYRAMID_LAYER_HEIGHT, side] })
          for (let k = 0; k <= run; k++) {
            torches.push((k - run / 2) * PASSAGE_TORCH.spacing, floor + PASSAGE_TORCH.height, s * (passage.width / 2 - PASSAGE_TORCH.inset))
          }
        }
        const lintel = PYRAMID_LAYER_HEIGHT - height
        blocks.push({ pos: [0, floor + height + lintel / 2, 0], size: [size, lintel, width] })
      } else blocks.push({ pos: [0, y, 0], size: [size, PYRAMID_LAYER_HEIGHT, size] })
      // A torch on each top corner, inset a little so it stands on the step.
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          cornerTorches.push(new THREE.Matrix4().makeTranslation(sx * (size / 2 - TORCH_RADIUS), floor + PYRAMID_LAYER_HEIGHT, sz * (size / 2 - TORCH_RADIUS)))
        }
      }
      // Panels on alternating layers' front and right faces, but not over the passage's east door.
      if (i % 2) {
        const h = PYRAMID_LAYER_HEIGHT * 0.6
        glyphs.push({ pos: [0, y, size / 2 + 1], size: [size * 0.3, h, 2] })
        if (!cut) glyphs.push({ pos: [size / 2 + 1, y, 0], size: [2, h, size * 0.3] })
      }
    }
    const dot = buildDotTexture()
    return {
      torches: new Float32Array(torches),
      cornerTorches,
      torch: new THREE.ConeGeometry(TORCH_RADIUS, TORCH_HEIGHT, 6).translate(0, TORCH_HEIGHT / 2, 0),
      torchMaterial: new THREE.MeshBasicMaterial({ toneMapped: false }),
      dot,
      rock: passage && buildPassageRock(PYRAMID_BASE_SIZE * PYRAMID_SHRINK ** passage.layer, passage.width, passage.height, passage.layer * PYRAMID_LAYER_HEIGHT, torches),
      rockMaterial: new THREE.MeshBasicMaterial({ vertexColors: true }),
      stone: buildPyramidStone(blocks),
      king: buildPyramidStone(KING, 48),
      stoneMaterial: createPyramidStoneMaterial(lampGlow),
      glyphs: buildPyramidStone(glyphs),
      glyphMaterial: new THREE.MeshStandardMaterial({ color: '#ffaa00', emissive: '#ffaa00', toneMapped: false }),
      glowMaterial: new THREE.PointsMaterial({
        map: dot,
        color: '#ff8a2a',
        size: PASSAGE_TORCH.glow,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    }
  }, [passage, lampGlow])
  useDispose(built)

  useFrame(({ clock }) => {
    const t = sceneSeconds(clock.elapsedTime)
    if (capstoneRef.current) capstoneRef.current.rotation.y = t * 0.5
    built.glyphMaterial.emissiveIntensity = 1.2 + Math.sin(t * 1.5) * 0.8
    built.glowMaterial.opacity = 0.75 + Math.sin(t * 13) * 0.08 + Math.sin(t * 7.3) * 0.07
    // Past white, so Bloom takes them; they flicker together.
    const flicker = lampGlow * (1.5 + 0.2 * Math.sin(t * 9.1) + 0.15 * Math.sin(t * 23.7))
    built.torchMaterial.color.setRGB(flicker, flicker * 0.42, flicker * 0.08)
    built.rockMaterial.color.setScalar(PASSAGE_ROCK.dim + (PASSAGE_ROCK.lit - PASSAGE_ROCK.dim) * DARK_LIT.value)
  })

  const torchPoints = (
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[torches, 3]} />
    </bufferGeometry>
  )
  return (
    <group position={position} rotation-y={yaw}>
      <mesh geometry={built.stone} material={built.stoneMaterial} />
      <StaticInstances matrices={COLOSSI} geometry={built.king} material={built.stoneMaterial} />
      <mesh geometry={built.glyphs} material={built.glyphMaterial} />

      {built.rock && (
        <>
          <mesh geometry={built.rock} material={built.rockMaterial} />
          {/* Flames, and their glow round them: emissive, no lights (the dark section's muzzle flash is the only one). */}
          <points>
            {torchPoints}
            <pointsMaterial map={built.dot} color="#ffe2a0" size={PASSAGE_TORCH.flame} transparent depthWrite={false} toneMapped={false} />
          </points>
          <points material={built.glowMaterial}>{torchPoints}</points>
        </>
      )}

      <mesh
        ref={capstoneRef}
        position={[0, PYRAMID_HEIGHT + 40, 0]}
      >
        <octahedronGeometry args={[50, 0]} />
        <meshStandardMaterial
          color="#ffd700"
          emissive="#ffd700"
          emissiveIntensity={2.5}
          metalness={0.7}
          roughness={0.2}
          toneMapped={false}
        />
      </mesh>

      {lampGlow > 0 && <StaticInstances matrices={cornerTorches} geometry={built.torch} material={built.torchMaterial} />}
    </group>
  )
}
