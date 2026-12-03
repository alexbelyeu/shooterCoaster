import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { BiomeFeaturesProps } from '@/levels/environments/shared/types'
import StaticInstances from '@/levels/environments/shared/StaticInstances'
import { yawScaleMatrix } from '@/levels/environments/shared/yawScaleMatrix'
import { buildDotTexture } from '@/levels/environments/shared/lampGlow'
import { createRng } from '@/utils/rng'
import { HALL_COLORS, HEADFRAME } from './config'
import { type BakedLight, buildCaveShell } from './caveShell'
import { mineLayout } from './mineLayout'
import EchoPings from './EchoPings'
import { beamMatrix, cartGeometry, crystalMatrix, lanternGeometry, unitBeam, unitCrystal, wheelGeometry } from './mineGeometry'

/** The lanterns' warm pool on the rock, and the crystals' cold one. */
const LANTERN_LIGHT = { reach: 420, strength: 5 } as const
const CRYSTAL_LIGHT = { reach: 520, strength: 3.5, minHeight: 90 } as const
/** The lanterns' glow sprites, world units across. */
const GLOW_SIZE = 46

/**
 * The Haunted Mine's cave (#1184): the rock shell lit by what is in it, the timber (sets, trestle, headframe, side rails;
 * one instanced draw, iron in its own colour), the lanterns and their glow, the crystal clusters (unlit, glowing in their
 * own colours: the cavern's cold light), the ore carts and the headframe's wheel. Seven draw calls, and the echo's rings
 * (`EchoPings`, #1410) while one sweeps, on a level with a wave in the dark.
 */
export default function MineFeatures({ track, echo }: BiomeFeaturesProps) {
  const layout = useMemo(() => mineLayout(track), [track])

  const assets = useMemo(() => {
    const cyan = new THREE.Color(HALL_COLORS.crystalCyan)
    const violet = new THREE.Color(HALL_COLORS.crystalViolet)
    const warm = new THREE.Color(HALL_COLORS.lantern)
    const lights: BakedLight[] = [
      ...layout.lanterns.map(([x, y, z]) => ({ x, y, z, color: warm, ...LANTERN_LIGHT })),
      ...layout.crystals
        .filter((c) => c.height >= CRYSTAL_LIGHT.minHeight)
        .map((c) => ({
          x: c.at[0] + c.dir[0] * c.height * 0.5,
          y: c.at[1] + c.dir[1] * c.height * 0.5,
          z: c.at[2] + c.dir[2] * c.height * 0.5,
          color: c.violet ? violet : cyan,
          reach: CRYSTAL_LIGHT.reach,
          strength: CRYSTAL_LIGHT.strength,
        })),
    ]
    const rng = createRng(1184_2)
    const timber = new THREE.Color(HALL_COLORS.timber)
    const iron = new THREE.Color(0x2a2626)
    const glowPositions = new Float32Array(layout.lanterns.flatMap(([x, y, z]) => [x, y - 3.4, z]))
    const glow = new THREE.BufferGeometry()
    glow.setAttribute('position', new THREE.BufferAttribute(glowPositions, 3))
    const dot = buildDotTexture()
    return {
      shell: buildCaveShell(lights),
      shellMat: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }),
      beam: unitBeam(),
      beamMat: new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, flatShading: true }),
      beamMatrices: layout.beams.map(beamMatrix),
      beamColors: layout.beams.map((b) => (b.iron ? iron : timber.clone().multiplyScalar(0.75 + rng() * 0.5))),
      crystal: unitCrystal(),
      // Over white: the crystals burn a little past their colour, for the bloom to take
      crystalMat: new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.5, 1.5, 1.5) }),
      crystalMatrices: layout.crystals.map(crystalMatrix),
      crystalColors: layout.crystals.map((c) => (c.violet ? violet : cyan)),
      lantern: lanternGeometry(),
      lanternMat: new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.6, 1.6, 1.6) }),
      lanternMatrices: layout.lanterns.map(([x, y, z]) => new THREE.Matrix4().makeTranslation(x, y, z)),
      glow,
      dot,
      glowMat: new THREE.PointsMaterial({
        map: dot,
        color: warm,
        size: GLOW_SIZE,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      cart: cartGeometry(),
      wheel: wheelGeometry(),
      paintMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.2, flatShading: true }),
      cartMatrices: layout.carts.map((c) => yawScaleMatrix(c, c.yaw, 1)),
    }
  }, [layout])

  useEffect(
    () => () => {
      for (const g of [assets.shell, assets.beam, assets.crystal, assets.lantern, assets.glow, assets.cart, assets.wheel]) g.dispose()
      for (const m of [assets.shellMat, assets.beamMat, assets.crystalMat, assets.lanternMat, assets.glowMat, assets.paintMat]) m.dispose()
      assets.dot.dispose()
    },
    [assets],
  )

  return (
    <>
      <mesh geometry={assets.shell} material={assets.shellMat} />
      <StaticInstances matrices={assets.beamMatrices} colors={assets.beamColors} geometry={assets.beam} material={assets.beamMat} />
      <StaticInstances matrices={assets.crystalMatrices} colors={assets.crystalColors} geometry={assets.crystal} material={assets.crystalMat} />
      <StaticInstances matrices={assets.lanternMatrices} geometry={assets.lantern} material={assets.lanternMat} />
      <points geometry={assets.glow} material={assets.glowMat} />
      <StaticInstances matrices={assets.cartMatrices} geometry={assets.cart} material={assets.paintMat} />
      <mesh geometry={assets.wheel} material={assets.paintMat} position={[HEADFRAME.x, HEADFRAME.y, HEADFRAME.z]} />
      {echo && <EchoPings />}
    </>
  )
}
