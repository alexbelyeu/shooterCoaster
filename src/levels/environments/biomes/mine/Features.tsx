import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { BiomeFeaturesProps } from '@/levels/environments/shared/types'
import StaticInstances from '@/levels/environments/shared/StaticInstances'
import { yawScaleMatrix } from '@/levels/environments/shared/yawScaleMatrix'
import { buildDotTexture } from '@/levels/environments/shared/lampGlow'
import { createRng } from '@/utils/rng'
import { GEODE_CENTRE, HALL_COLORS, HEADFRAME, LAKE, LAKE_SURFACE, PULLEY_SCALE } from './config'
import { type BakedLight, buildCaveShell, buildGeode } from './caveShell'
import { type MineLayout, mineLayout, mirrorY, mirrored } from './mineLayout'
import {
  beamMatrix,
  cartGeometry,
  cobwebTexels,
  crystalMatrix,
  lanternGeometry,
  unitBeam,
  unitCrystal,
  unitWeb,
  webMatrix,
  wheelGeometry,
} from './mineGeometry'
import EchoPings from './EchoPings'
import SingingGeode from './SingingGeode'
import { POINT_KIND, crystalMaterial, geodeGlow, lakeSurfaceMaterial, minePointsMaterial } from './mineMaterials'

/** The lanterns' warm pool on the rock, the crystals' cold one, and the geode's violet glow round the spire's foot. */
const LANTERN_LIGHT = { reach: 420, strength: 5 } as const
const CRYSTAL_LIGHT = { reach: 520, strength: 3.5, minHeight: 90 } as const
const GEODE_LIGHT = { reach: 380, strength: 3 } as const
/** The lanterns' glow sprites, world units across, and how bright; their mirror's share of that. */
const GLOW_SIZE = 46
const GLOW_BRIGHTNESS = 0.55
const MIRRORED_GLOW = 0.4
/** The drips: their share of a glow sprite's size, their colour (catching the crystals' light), their cycle in seconds. */
const DRIP = { size: 0.07, color: new THREE.Color(0.55, 0.75, 0.85), cycle: 1.6, cycleSpread: 2.2 } as const
/** Spilled ore: dark rock, a copper glint now and then. */
const ORE = [new THREE.Color(0x3a3034), new THREE.Color(0x7a5434)] as const
/** The cobwebs: dusty grey, half see-through. */
const WEB = { color: 0xa8a4b4, opacity: 0.6, texels: 64 } as const

/**
 * The cave's points, one draw: each lantern's glow, its mirror under the lake (the shader drops it off the water), and
 * the drips off the timber and the headframe's pulleys.
 */
function minePoints(layout: MineLayout, warm: THREE.Color): THREE.BufferGeometry {
  const rng = createRng(1340_2)
  const position: number[] = []
  const color: number[] = []
  const kind: number[] = []
  const size: number[] = []
  const drip: number[] = []
  const push = (x: number, y: number, z: number, c: THREE.Color, k: number, s: number, fall = 0) => {
    position.push(x, y, z)
    color.push(c.r, c.g, c.b)
    kind.push(k)
    size.push(s)
    drip.push(fall, DRIP.cycle + rng() * DRIP.cycleSpread, rng())
  }
  const glow = warm.clone().multiplyScalar(GLOW_BRIGHTNESS)
  const mirror = glow.clone().multiplyScalar(MIRRORED_GLOW)
  for (const [x, y, z] of layout.lanterns) {
    push(x, y - 3.4, z, glow, POINT_KIND.glow, 1)
    push(x, mirrorY(y - 3.4), z, mirror, POINT_KIND.mirroredGlow, 1)
  }
  for (const d of layout.drips) push(d.at[0], d.at[1], d.at[2], DRIP.color, POINT_KIND.drip, DRIP.size, d.fall)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  geo.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1))
  geo.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1))
  geo.setAttribute('aDrip', new THREE.Float32BufferAttribute(drip, 3))
  return geo
}

function cobwebTexture(): THREE.DataTexture {
  const texture = new THREE.DataTexture(cobwebTexels(WEB.texels), WEB.texels, WEB.texels)
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

/**
 * The Haunted Mine's cave (#1184, #1340): the rock shell lit by what is in it, with the great geode round the spire's
 * foot; the timber (sets, trestle, headframe and its chains, cart spurs, side rail, spilled ore: one instanced draw); the lanterns;
 * the crystal clusters (unlit, glowing in their own colours: the cavern's cold light) and their mirror in the lake; the
 * lake's misty surface; the sets' cobwebs; one draw of points (the lanterns' glow and its mirror, the drips); the ore
 * carts; the headframe's wheel and its pulleys. Nine draw calls, and the echo's flares (`EchoPings`, #1410, #1756) while
 * one glows, on a level with a wave in the dark or the Singing Geode (whose song is one).
 * On level 10 the geode's crystal sings (`SingingGeode`, #1413): no draw of
 * its own, it lights the crystals through their material's `GeodeGlow`.
 */
export default function MineFeatures({ track, echo, singingGeode }: BiomeFeaturesProps) {
  const layout = useMemo(() => mineLayout(track), [track])

  const assets = useMemo(() => {
    const cyan = new THREE.Color(HALL_COLORS.crystalCyan)
    const violet = new THREE.Color(HALL_COLORS.crystalViolet)
    const singing = new THREE.Color(HALL_COLORS.crystalSinging)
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
      { x: GEODE_CENTRE[0], y: GEODE_CENTRE[1], z: GEODE_CENTRE[2], color: violet, ...GEODE_LIGHT },
    ]
    const rng = createRng(1184_2)
    const timber = new THREE.Color(HALL_COLORS.timber)
    const iron = new THREE.Color(0x2a2626)
    // The crystals, then their mirrored copies (`aMirror` 1) under the lake
    const real = layout.crystals.length
    const crystals = [...layout.crystals, ...layout.crystals.map(mirrored)]
    const crystal = unitCrystal()
    crystal.setAttribute('aMirror', new THREE.InstancedBufferAttribute(Float32Array.from(crystals, (_, i) => (i < real ? 0 : 1)), 1))
    // The singing crystal and its reflection (#1413): they hum and blaze with the geode's song.
    crystal.setAttribute('aSing', new THREE.InstancedBufferAttribute(Float32Array.from(crystals, (_, i) => (i % real === layout.singing ? 1 : 0)), 1))
    const glow = geodeGlow()
    const uTime = { value: 0 }
    const dot = buildDotTexture()
    const web = cobwebTexture()
    return {
      shell: mergeGeometries([buildCaveShell(lights), buildGeode(lights, layout.geodeFacing)]),
      shellMat: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }),
      beam: unitBeam(),
      beamMat: new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, flatShading: true }),
      beamMatrices: layout.beams.map(beamMatrix),
      beamColors: layout.beams.map((b) =>
        b.iron ? iron : b.ore ? ORE[rng() < 0.2 ? 1 : 0] : timber.clone().multiplyScalar(0.75 + rng() * 0.5),
      ),
      crystal,
      glow,
      crystalMat: crystalMaterial(glow),
      crystalMatrices: crystals.map(crystalMatrix),
      crystalColors: crystals.map((c, i) => (i % real === layout.singing ? singing : c.violet ? violet : cyan)),
      lantern: lanternGeometry(),
      lanternMat: new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.6, 1.6, 1.6) }),
      lanternMatrices: layout.lanterns.map(([x, y, z]) => new THREE.Matrix4().makeTranslation(x, y, z)),
      lake: new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2).scale(LAKE.rx, 1, LAKE.rz).translate(LAKE.x, LAKE_SURFACE.y, LAKE.z),
      lakeMat: lakeSurfaceMaterial(uTime),
      webs: unitWeb(),
      web,
      webMat: new THREE.MeshBasicMaterial({
        map: web,
        color: WEB.color,
        transparent: true,
        opacity: WEB.opacity,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      webMatrices: layout.webs.map(webMatrix),
      points: minePoints(layout, warm),
      dot,
      pointsMat: minePointsMaterial(dot, GLOW_SIZE, uTime),
      uTime,
      cart: cartGeometry(),
      wheel: wheelGeometry(),
      paintMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.2, flatShading: true }),
      cartMatrices: layout.carts.map((c) => yawScaleMatrix(c, c.yaw, 1)),
      wheelMatrices: [
        new THREE.Matrix4().makeTranslation(HEADFRAME.x, HEADFRAME.y, HEADFRAME.z),
        ...layout.pulleys.map(([x, y, z]) => new THREE.Matrix4().makeScale(PULLEY_SCALE, PULLEY_SCALE, PULLEY_SCALE).setPosition(x, y, z)),
      ],
    }
  }, [layout])

  useEffect(
    () => () => {
      const { shell, beam, crystal, lantern, lake, webs, points, cart, wheel } = assets
      for (const g of [shell, beam, crystal, lantern, lake, webs, points, cart, wheel]) g.dispose()
      const { shellMat, beamMat, crystalMat, lanternMat, lakeMat, webMat, pointsMat, paintMat } = assets
      for (const m of [shellMat, beamMat, crystalMat, lanternMat, lakeMat, webMat, pointsMat, paintMat]) m.dispose()
      assets.dot.dispose()
      assets.web.dispose()
    },
    [assets],
  )

  useFrame(({ clock }) => {
    assets.uTime.value = clock.elapsedTime
  })

  return (
    <>
      <mesh geometry={assets.shell} material={assets.shellMat} />
      <StaticInstances matrices={assets.beamMatrices} colors={assets.beamColors} geometry={assets.beam} material={assets.beamMat} />
      <StaticInstances matrices={assets.crystalMatrices} colors={assets.crystalColors} geometry={assets.crystal} material={assets.crystalMat} />
      <StaticInstances matrices={assets.lanternMatrices} geometry={assets.lantern} material={assets.lanternMat} />
      <mesh geometry={assets.lake} material={assets.lakeMat} />
      <StaticInstances matrices={assets.webMatrices} geometry={assets.webs} material={assets.webMat} />
      {/* Drawn after the lake's surface, which the mirrored glow lies under */}
      <points geometry={assets.points} material={assets.pointsMat} renderOrder={1} />
      <StaticInstances matrices={assets.cartMatrices} geometry={assets.cart} material={assets.paintMat} />
      <StaticInstances matrices={assets.wheelMatrices} geometry={assets.wheel} material={assets.paintMat} />
      {(echo || singingGeode) && <EchoPings />}
      {singingGeode && <SingingGeode beats={singingGeode} crystal={layout.crystals[layout.singing]} glow={assets.glow} />}
    </>
  )
}
