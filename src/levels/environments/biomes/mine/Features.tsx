import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { gameTime } from '@/core/gameClock'
import { audioNow, isAudioReady } from '@/audio/AudioEngine'
import { scrimPlayer } from '@/audio/musicEngine'
import { sfx } from '@/audio/sfx'
import { GHOST_GLOW } from '@/entities/enemies/enemyPalette'
import { MINER_BODY_GEO, MINER_CART_GEO, MINER_HEAD_GEO, MINER_NECK } from '@/entities/enemies/mineEnemyAssets'
import { useGameStore } from '@/store/useGameStore'
import { distanceAtT } from '@/track/arcLength.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import type { BiomeFeaturesProps } from '@/levels/environments/shared/types'
import { mergePainted, painted } from '@/levels/environments/shared/paintedParts'
import StaticInstances from '@/levels/environments/shared/StaticInstances'
import { yawScaleMatrix } from '@/levels/environments/shared/yawScaleMatrix'
import { buildDotTexture } from '@/levels/environments/shared/lampGlow'
import { createRng } from '@/utils/rng'
import { CART_LOOP, FLOOR_Y, GEODE_CENTRE, HALL_COLORS, HEADFRAME, LAKE, LAKE_SURFACE, ORE_STAMP, PULLEY_SCALE } from './config'
import { type BakedLight, buildCaveShell, buildGeode } from './caveShell'
import { type MineLayout, mineLayout, mirrorY, mirrored, shiftBell } from './mineLayout'
import { machineStart } from './ghostShift'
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
import { type MachineUniforms, POINT_KIND, SHIFT_FLAME, crystalMaterial, geodeGlow, lakeSurfaceMaterial, lanternMaterial, machinesMaterial, minePointsMaterial } from './mineMaterials'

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
/** The Ghost Shift's machines (#1411): lit by their own ghost-green glow, which carries them in the cavern's dark. */
const HAUNT = { glow: 0.3 } as const
/** The score's beat when no score plays (level 10's: seven eighths a bar at 176), and the stamp heads' landing eighths (its 2 + 2 + 3). */
const STAMP_BEAT = { beatS: 60 / 176, beats: 7, lands: [0, 2, 4] } as const
const STAMP_HEARD = 1600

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
  const caught: number[] = []
  const push = (x: number, y: number, z: number, c: THREE.Color, k: number, s: number, fall = 0, at = -1) => {
    position.push(x, y, z)
    color.push(c.r, c.g, c.b)
    kind.push(k)
    size.push(s)
    drip.push(fall, DRIP.cycle + rng() * DRIP.cycleSpread, rng())
    caught.push(at)
  }
  const lanterns = (list: readonly (readonly number[])[], c: THREE.Color, catches?: readonly number[]) => {
    const mirror = c.clone().multiplyScalar(MIRRORED_GLOW)
    list.forEach(([x, y, z], i) => {
      push(x, y - 3.4, z, c, POINT_KIND.glow, 1, 0, catches?.[i])
      push(x, mirrorY(y - 3.4), z, mirror, POINT_KIND.mirroredGlow, 1, 0, catches?.[i])
    })
  }
  lanterns(layout.lanterns, warm.clone().multiplyScalar(GLOW_BRIGHTNESS))
  lanterns(layout.shift.map((l) => l.at), new THREE.Color(SHIFT_FLAME.color).multiplyScalar(GLOW_BRIGHTNESS), layout.shift.map((l) => l.catchS))
  for (const d of layout.drips) push(d.at[0], d.at[1], d.at[2], DRIP.color, POINT_KIND.drip, DRIP.size, d.fall)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  geo.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1))
  geo.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1))
  geo.setAttribute('aDrip', new THREE.Float32BufferAttribute(drip, 3))
  geo.setAttribute('aCatch', new THREE.Float32BufferAttribute(caught, 1))
  return geo
}

/** A ghost cart on the loop: the skeleton miner's cart, body and skull (#1339) in one piece, riding it for good. */
function ghostCartGeometry(): THREE.BufferGeometry {
  const head = MINER_HEAD_GEO.clone().translate(MINER_NECK[0], MINER_NECK[1], MINER_NECK[2])
  const g = mergeGeometries([MINER_CART_GEO, MINER_BODY_GEO, head])
  head.dispose()
  return g
}

function piece(part: THREE.BufferGeometry, index: number): THREE.BufferGeometry {
  const g = part.clone()
  g.setAttribute('aPiece', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(index), 1))
  return g
}

/** The ghost carts in their own space, then the stamp's heads at rest on the ore (`machinesMaterial` moves them). */
function machinesGeometry(): THREE.BufferGeometry {
  const cart = ghostCartGeometry()
  const head = stampHeadGeometry()
  const parts = Array.from({ length: CART_LOOP.carts }, (_, i) => piece(cart, i))
  const ax = Math.cos(ORE_STAMP.yaw)
  const az = -Math.sin(ORE_STAMP.yaw)
  for (let i = 0; i < ORE_STAMP.heads; i++) {
    const k = (i - (ORE_STAMP.heads - 1) / 2) * ORE_STAMP.gap
    const g = piece(head, CART_LOOP.carts + i)
    g.rotateY(ORE_STAMP.yaw).translate(ORE_STAMP.x + ax * k, FLOOR_Y + 12, ORE_STAMP.z + az * k)
    parts.push(g)
  }
  const merged = mergeGeometries(parts)
  for (const g of [cart, head, ...parts]) g.dispose()
  return merged
}

/** Static pieces sharing one material, baked at their matrices into one draw. */
function baked(pieces: readonly (readonly [THREE.BufferGeometry, readonly THREE.Matrix4[]])[]): THREE.BufferGeometry {
  const parts = pieces.flatMap(([g, matrices]) => matrices.map((m) => g.clone().applyMatrix4(m)))
  const merged = mergeGeometries(parts)
  for (const g of parts) g.dispose()
  for (const [g] of pieces) g.dispose()
  return merged
}

/** One of the ore stamp's heads, hung from the cam beam: an iron stem and its shoe, `ORE_STAMP.height` tall at rest. */
function stampHeadGeometry(): THREE.BufferGeometry {
  const stem = ORE_STAMP.height - 14
  return mergePainted([
    painted(new THREE.CylinderGeometry(1.6, 1.6, stem, 6), 0x3a3430, [0, 14 + stem / 2, 0]),
    painted(new THREE.CylinderGeometry(5, 5.5, 12, 8), 0x2a2624, [0, 8, 0]),
    painted(new THREE.BoxGeometry(6, 3, 6), 0x6b4a2e, [0, ORE_STAMP.height - 24, 0]),
  ])
}

/** A stamp head's lift (0 down on the ore, 1 at the cam's top) a share `u` of its bar past landing: it rests, rises, holds and drops. */
function stampLift(u: number): number {
  if (u < 0.1) return 0
  if (u < 0.92) {
    const k = Math.min(1, (u - 0.1) / 0.5)
    return k * k * (3 - 2 * k)
  }
  const f = (u - 0.92) / 0.08
  return 1 - f * f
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
export default function MineFeatures({ track, echo, ghostShift, singingGeode }: BiomeFeaturesProps) {
  const layout = useMemo(() => mineLayout(track), [track])
  const shift = useMemo(() => {
    const bell = shiftBell(track)
    return { bell, carts: machineStart(track, bell, CART_LOOP.x, CART_LOOP.z), stamp: machineStart(track, bell, ORE_STAMP.x, ORE_STAMP.z) }
  }, [track])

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
    const uShift = { value: -1 }
    const lantern = lanternGeometry()
    lantern.setAttribute(
      'aCatch',
      new THREE.InstancedBufferAttribute(Float32Array.from([...layout.lanterns.map(() => -1), ...layout.shift.map((l) => l.catchS)]), 1),
    )
    const machineUniforms: MachineUniforms = { uAround: { value: 0 }, uLift: { value: new Array<number>(ORE_STAMP.heads).fill(ORE_STAMP.drop) } }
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
      lantern,
      lanternMat: lanternMaterial(uShift),
      lanternMatrices: [...layout.lanterns, ...layout.shift.map((l) => l.at)].map(([x, y, z]) => new THREE.Matrix4().makeTranslation(x, y, z)),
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
      pointsMat: minePointsMaterial(dot, GLOW_SIZE, uTime, uShift),
      uTime,
      uShift,
      machines: machinesGeometry(),
      machineUniforms,
      machinesMat: machinesMaterial(GHOST_GLOW, HAUNT.glow, machineUniforms),
      props: baked([
        [cartGeometry(), layout.carts.map((c) => yawScaleMatrix(c, c.yaw, 1))],
        [
          wheelGeometry(),
          [
            new THREE.Matrix4().makeTranslation(HEADFRAME.x, HEADFRAME.y, HEADFRAME.z),
            ...layout.pulleys.map(([x, y, z]) => new THREE.Matrix4().makeScale(PULLEY_SCALE, PULLEY_SCALE, PULLEY_SCALE).setPosition(x, y, z)),
          ],
        ],
      ]),
      paintMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.2, flatShading: true }),
    }
  }, [layout])

  useEffect(
    () => () => {
      const { shell, beam, crystal, lantern, lake, webs, points, props, machines } = assets
      for (const g of [shell, beam, crystal, lantern, lake, webs, points, props, machines]) g.dispose()
      const { shellMat, beamMat, crystalMat, lanternMat, lakeMat, webMat, pointsMat, paintMat, machinesMat } = assets
      for (const m of [shellMat, beamMat, crystalMat, lanternMat, lakeMat, webMat, pointsMat, paintMat, machinesMat]) m.dispose()
      assets.dot.dispose()
      assets.web.dispose()
    },
    [assets],
  )

  const clock = useRef({ ridden: -1, cartsAt: -1, stampBar: -1 })

  useFrame(({ clock: frame, camera }) => {
    assets.uTime.value = frame.elapsedTime
    const ridden = ghostShift ? distanceAtT(track, rideProgress()) : -1
    assets.uShift.value = ridden
    const c = clock.current
    const now = gameTime()
    const playing = useGameStore.getState().phase === 'playing'
    if (playing && c.ridden < shift.bell && ridden >= shift.bell) sfx().shiftBell()
    c.ridden = ridden
    if (ridden < shift.carts) c.cartsAt = -1
    else if (c.cartsAt < 0) c.cartsAt = now
    const { uAround, uLift } = assets.machineUniforms
    uAround.value = c.cartsAt < 0 ? 0 : ((now - c.cartsAt) * CART_LOOP.speed) / ((CART_LOOP.rx + CART_LOOP.rz) / 2)
    // On the score's beat while it plays (the audio clock), on level 10's own beat otherwise; held up, rusted, till the shift reaches it.
    const grid = isAudioReady() ? scrimPlayer()?.musicGrid() : null
    const beatS = grid?.beatS || STAMP_BEAT.beatS
    const beats = grid?.beats ?? STAMP_BEAT.beats
    const eighths = (grid ? audioNow() - grid.origin : now) / beatS
    const running = ridden >= shift.stamp
    const bar = Math.floor(eighths / beats)
    if (running && playing && bar !== c.stampBar && c.stampBar >= 0) {
      if (Math.hypot(camera.position.x - ORE_STAMP.x, camera.position.z - ORE_STAMP.z) < STAMP_HEARD) sfx().stampPound()
    }
    c.stampBar = running ? bar : -1
    for (let i = 0; i < ORE_STAMP.heads; i++) {
      const u = (((eighths - STAMP_BEAT.lands[i % STAMP_BEAT.lands.length]) % beats) + beats) % beats / beats
      uLift.value[i] = (running ? stampLift(u) : 1) * ORE_STAMP.drop
    }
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
      <mesh geometry={assets.props} material={assets.paintMat} />
      {/* Its pieces are moved in its shader, so its bounds are not where they draw */}
      <mesh geometry={assets.machines} material={assets.machinesMat} frustumCulled={false} />
      {(echo || singingGeode) && <EchoPings />}
      {singingGeode && <SingingGeode beats={singingGeode} crystal={layout.crystals[layout.singing]} glow={assets.glow} />}
    </>
  )
}
