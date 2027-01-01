import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { gameTime } from '@/core/gameClock'
import { audioNow, isAudioReady } from '@/audio/AudioEngine'
import { scrimPlayer } from '@/audio/musicEngine'
import { sfx } from '@/audio/sfx'
import { GHOST_GLOW } from '@/entities/enemies/enemyPalette'
import { MINER_BODY_GEO, MINER_CART_GEO, MINER_HEAD_GEO, MINER_NECK } from '@/entities/enemies/mineEnemyAssets'
import { useGameStore } from '@/store/useGameStore'
import { distanceAtT, indexAtT } from '@/track/arcLength.hot'
import { DARK_LIT } from '@/track/darkSection.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import type { BiomeFeaturesProps } from '@/levels/environments/shared/types'
import { geometryOf, mergePainted, painted } from '@/levels/environments/shared/paintedParts'
import StaticInstances from '@/levels/environments/shared/StaticInstances'
import { useDispose } from '@/levels/environments/shared/useDispose'
import { yawScaleMatrix } from '@/levels/environments/shared/yawScaleMatrix'
import { buildDotTexture } from '@/levels/environments/shared/lampGlow'
import { createRng } from '@/utils/rng'
import { CART_LOOP, FLOOR_Y, GEODE_CENTRE, HALL_COLORS, HEADFRAME, LAKE, LAKE_SURFACE, ORE_STAMP, PULLEY_SCALE, lakeDepthShare, wakeStrength } from './config'
import { type BakedLight, WAKER_LIGHT, buildCaveShell, buildFloorLight, buildGeode } from './caveShell'
import { type MineLayout, mineLayout, mirrorY, mirrored, mirroredBeam, shiftBell, showsInLake, workLamps } from './mineLayout'
import { WAKERS, wakerLight, wakerPlace } from './lakeCrossing'
import { SHIFT_METER, machineStart } from './ghostShift'
import { STAMP_CLOCK, type StampClock, cartPlaces, stampLifts, tickStampClock } from './ghostShift.hot'
import {
  beamMatrix,
  timberLight,
  cartGeometry,
  crystalMatrix,
  lanternGeometry,
  unitBeam,
  unitCrystal,
  wheelGeometry,
} from './mineGeometry'
import { type MachineUniforms, POINT_KIND, FLOOR_LIGHT, GEODE_GLOW, crystalMaterial, lakeSurfaceMaterial, lanternMaterial, machinesMaterial, minePointsMaterial, rockMaterial, timberMaterial } from './mineMaterials'
import { sceneSeconds } from '@/testing/e2eState'

/** The lanterns' warm pool on the rock, the crystals' cold one, and the geode's violet glow round the spire's foot. */
const LANTERN_LIGHT = { reach: 650, strength: 6 } as const
const CRYSTAL_LIGHT = { reach: 520, strength: 3.5, minHeight: 90 } as const
const GEODE_LIGHT = { reach: 380, strength: 3 } as const
/** The Day Shift (#2769): the lanterns turned up, and the work lamps strung under the roof (`workLamps`), `size` lanterns' glows across, their light cream so the rock turns to pale stone and the orange bats stand off it. */
const DAY_LANTERN_LIGHT = { reach: 750, strength: 5 } as const
const WORK_LAMP = { light: { reach: 1000, strength: 2.6 }, size: 3 } as const
/** The moonlight down the shaft's mouth, on the roof round it (#2776): what the climb up the trestle looks up at.
 * Past the shaft and wide, so the roof stays lit as the car tips over the top rather than blinking dark;
 * strong, so the climb is a new picture from its foot (#3200). */
const SHAFT_MOUTH = { x: HEADFRAME.x, y: 500, z: -100, reach: 1300, strength: 130 } as const

/** The lanterns' glow sprites, world units across, and how bright; their mirror's share of that. */
const GLOW_SIZE = 46
const GLOW_BRIGHTNESS = 0.55
const MIRRORED_GLOW = 0.4
/** The drips: their share of a glow sprite's size, their colour (catching the crystals' light), their cycle in seconds. */
const DRIP_COLOR = new THREE.Color(0.55, 0.75, 0.85)
const DRIP = { size: 0.07, cycle: 1.6, cycleSpread: 2.2 } as const
/** Spilled ore: dark rock, a copper glint now and then. */
const ORE = [new THREE.Color(0x3a3034), new THREE.Color(0x7a5434)] as const
/** How much of the lanterns' colour their light (`timberLight`) adds to a timber's (#2173). */
const TIMBER_WARMTH = 0.12
const DAY_TIMBER_WARMTH = 0.15
const _warm = new THREE.Color()
/** The stamp's beat when no score plays: level 10's own bar, from its score. */
const STAMP_HEARD = 1600

/**
 * The cave's points, one draw: each lantern's glow, its mirror under the lake (the shader drops it off the water), and
 * the drips off the timber and the headframe's pulleys.
 */
function minePoints(layout: MineLayout, warm: THREE.Color, cream: THREE.Color, strung: MineLayout['lanterns']): THREE.BufferGeometry {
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
  const lanterns = (list: readonly (readonly number[])[], c: THREE.Color, catches?: readonly number[], s = 1) => {
    const mirror = c.clone().multiplyScalar(MIRRORED_GLOW)
    list.forEach(([x, y, z], i) => {
      push(x, y - 3.4, z, c, POINT_KIND.glow, s, 0, catches?.[i])
      push(x, mirrorY(y - 3.4), z, mirror, POINT_KIND.mirroredGlow, s, 0, catches?.[i])
    })
  }
  lanterns(layout.lanterns, warm.clone().multiplyScalar(GLOW_BRIGHTNESS))
  lanterns(strung, cream.clone().multiplyScalar(GLOW_BRIGHTNESS), undefined, WORK_LAMP.size)
  lanterns(layout.shift.map((l) => l.at), new THREE.Color(GHOST_GLOW).multiplyScalar(GLOW_BRIGHTNESS), layout.shift.map((l) => l.catchS))
  for (const d of layout.drips) push(d.at[0], d.at[1], d.at[2], DRIP_COLOR, POINT_KIND.drip, DRIP.size, d.fall)
  return geometryOf({ position, color, aKind: kind, aSize: size, aDrip: drip, aCatch: caught }, { aKind: 1, aSize: 1, aCatch: 1 })
}

/** A ghost cart on the loop: the skeleton miner's cart, body and skull (#1339) in one piece, riding it for good. */
function ghostCartGeometry(): THREE.BufferGeometry {
  const head = MINER_HEAD_GEO.clone().translate(MINER_NECK[0], MINER_NECK[1], MINER_NECK[2])
  return mergePainted([MINER_CART_GEO.clone(), MINER_BODY_GEO.clone(), head])
}

function piece(part: THREE.BufferGeometry, index: number): THREE.BufferGeometry {
  const g = part.clone()
  g.setAttribute('aPiece', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(index), 1))
  return g
}

/** The ghost carts in their own space, then the stamp's heads at rest on the ore (`machinesMaterial` moves them), then `still`, which it leaves alone. */
function machinesGeometry(still: THREE.BufferGeometry): THREE.BufferGeometry {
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
  parts.push(piece(still, CART_LOOP.carts + ORE_STAMP.heads))
  cart.dispose()
  head.dispose()
  still.dispose()
  return mergePainted(parts)
}

/** Static pieces sharing one material, baked at their matrices into one draw. */
function baked(pieces: readonly (readonly [THREE.BufferGeometry, readonly THREE.Matrix4[]])[]): THREE.BufferGeometry {
  const merged = mergePainted(pieces.flatMap(([g, matrices]) => matrices.map((m) => g.clone().applyMatrix4(m))))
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

/**
 * The Haunted Mine's cave (#1184, #1340): the rock shell lit by what is in it, with the great geode round the spire's
 * foot; the timber (sets, trestle, headframe and its chains, cart spurs, side rail, spilled ore: one instanced draw); the lanterns;
 * the crystal clusters (unlit, glowing in their own colours: the cavern's cold light) and their mirror in the lake; the
 * lake's misty surface; one draw of points (the lanterns' glow and its mirror, the drips); the ore
 * carts, the headframe's wheel and its pulleys, with the Ghost Shift's ghost carts and stamp heads, which their shader moves
 * (one painted draw: `machinesMaterial`, `ghostShift.hot.ts`). Seven draw calls. The echo's flares are the `echo` mechanic's (`EchoPings`, #1410).
 * On its Day Shift (#2769) the power is on: the work lamps light the whole cave, the dark is only as dark as `DARK_LIT` lets it be, and Echo and the Ghost Shift run as ever.
 * On level 10 the geode's crystal sings (the `singingGeode` mechanic, #1413) and lights the crystals through their material's `GEODE_GLOW`.
 */
export default function MineFeatures({ track, mechanics, atmosphere }: BiomeFeaturesProps) {
  const day = !!atmosphere.lampGlow
  const ghostShift = !!mechanics.ghostShift
  const layout = useMemo(() => mineLayout(track), [track])
  const shift = useMemo(() => {
    const bell = shiftBell(track)
    return { bell, wakers: WAKERS.map((w) => wakerPlace(track, bell, w)), carts: machineStart(track, bell, CART_LOOP.x, CART_LOOP.z), stamp: machineStart(track, bell, ORE_STAMP.x, ORE_STAMP.z) }
  }, [track])

  const assets = useMemo(() => {
    const cyan = new THREE.Color(HALL_COLORS.crystalCyan)
    const violet = new THREE.Color(HALL_COLORS.crystalViolet)
    const singing = new THREE.Color(HALL_COLORS.crystalSinging)
    const warm = new THREE.Color(HALL_COLORS.lantern)
    const strung = day ? workLamps() : []
    const cream = new THREE.Color(0xffeccc)
    const lights: BakedLight[] = [
      ...layout.lanterns.map(([x, y, z]) => ({ x, y, z, color: day ? cream : warm, ...(day ? DAY_LANTERN_LIGHT : LANTERN_LIGHT) })),
      ...strung.map(([x, y, z]) => ({ x, y, z, color: cream, ...WORK_LAMP.light })),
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
    const singer = layout.crystals[layout.singing]
    const inLake = layout.crystals.filter(showsInLake)
    const grown = [...layout.crystals, ...inLake]
    const crystals = [...layout.crystals, ...inLake.map(mirrored)]
    const crystal = unitCrystal()
    crystal.setAttribute('aMirror', new THREE.InstancedBufferAttribute(Float32Array.from(crystals, (_, i) => (i < real ? 0 : 1)), 1))
    // The singing crystal and its reflection (#1413): they hum and blaze with the geode's song.
    crystal.setAttribute('aSing', new THREE.InstancedBufferAttribute(Float32Array.from(grown, (c) => +(c === singer)), 1))
    // The timbers standing in the lake have their mirror too (#2776)
    const wet = layout.beams.filter(({ a }) => lakeDepthShare(a[0], a[2]) > 0)
    const beam = unitBeam()
    beam.setAttribute('aMirror', new THREE.InstancedBufferAttribute(Float32Array.from([...layout.beams, ...wet], (_, i) => +(i >= layout.beams.length)), 1))
    const uTime = { value: 0 }
    const uCar = { value: new THREE.Vector4() }
    const uWake = { value: 0 }
    const uShift = { value: -1 }
    const lantern = lanternGeometry()
    lantern.setAttribute(
      'aCatch',
      new THREE.InstancedBufferAttribute(Float32Array.from([...layout.lanterns.map(() => -1), ...layout.shift.map((l) => l.catchS)]), 1),
    )
    const machineUniforms: MachineUniforms = { uCart: { value: new Float32Array(CART_LOOP.carts * 4) }, uLift: { value: new Float32Array(ORE_STAMP.heads) } }
    cartPlaces(0, machineUniforms.uCart.value)
    stampLifts(-1, SHIFT_METER.beats, machineUniforms.uLift.value)
    const dot = buildDotTexture()
    FLOOR_LIGHT.value = buildFloorLight(lights)
    return {
      shell: mergePainted([buildCaveShell([...lights, { ...SHAFT_MOUTH, color: new THREE.Color(HALL_COLORS.moonlight) }]), buildGeode(lights, layout.geodeFacing)]),
      shellMat: rockMaterial(day),
      floorLight: FLOOR_LIGHT.value,
      beam,
      beamMat: timberMaterial(),
      beamMatrices: [...layout.beams, ...wet.map(mirroredBeam)].map(beamMatrix),
      // Each its own shade, then the lanterns' light on it (its material glows the colour: `timberMaterial`)
      beamColors: [...layout.beams, ...wet].map((b) =>
        (b.iron ? iron.clone() : b.ore ? ORE[rng() < 0.2 ? 1 : 0].clone() : timber.clone().multiplyScalar(0.75 + rng() * 0.5))
          .add(_warm.copy(day ? cream : warm).multiplyScalar((day ? DAY_TIMBER_WARMTH : TIMBER_WARMTH) * timberLight(b, layout.lanterns))),
      ),
      crystal,
      crystalMat: crystalMaterial(GEODE_GLOW),
      crystalMatrices: crystals.map(crystalMatrix),
      crystalColors: grown.map((c) => (c === singer ? singing : c.violet ? violet : cyan)),
      lantern,
      lanternMat: lanternMaterial(uShift),
      lanternMatrices: [...layout.lanterns, ...layout.shift.map((l) => l.at)].map(([x, y, z]) => yawScaleMatrix({ x, y, z }, 0)),
      lake: new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2).scale(LAKE.rx, 1, LAKE.rz).translate(LAKE.x, LAKE_SURFACE.y, LAKE.z),
      lakeMat: lakeSurfaceMaterial(uTime, uCar, uWake),
      points: minePoints(layout, warm, cream, strung),
      dot,
      pointsMat: minePointsMaterial(dot, GLOW_SIZE, uTime, uShift),
      uTime,
      uCar,
      uWake,
      uShift,
      machines: machinesGeometry(baked([
        [cartGeometry(), layout.carts.map((c) => yawScaleMatrix(c, c.yaw, 1).multiply(new THREE.Matrix4().makeRotationZ(c.tip ?? 0)))],
        [
          wheelGeometry(),
          [
            yawScaleMatrix({ x: HEADFRAME.x, y: HEADFRAME.y, z: HEADFRAME.z }, 0),
            ...layout.pulleys.map(([x, y, z]) => yawScaleMatrix({ x, y, z }, 0, PULLEY_SCALE)),
          ],
        ],
      ])),
      machineUniforms,
      machinesMat: machinesMaterial(machineUniforms),
    }
  }, [layout, day])

  useDispose(assets)

  useEffect(() => {
    DARK_LIT.value = +day
    return () => {
      DARK_LIT.value = 0
    }
  }, [day])

  const clock = useRef({ ridden: -1, stamp: { source: STAMP_CLOCK.none, offset: 0, bars: 0, bar: -1 } as StampClock })

  useFrame(({ clock: frame, camera }) => {
    assets.uTime.value = sceneSeconds(frame.elapsedTime)
    const along = distanceAtT(track, rideProgress())
    const near = along < shift.bell ? 0 : 1
    const [x, y, z] = shift.wakers[near]
    WAKER_LIGHT.value.set(x, y, z, wakerLight(WAKERS[near], along - shift.bell))
    const ridden = ghostShift ? along : -1
    assets.uShift.value = ridden
    const i = indexAtT(track, rideProgress())
    assets.uWake.value = wakeStrength(track.x[i], track.z[i])
    if (i > 0 && assets.uWake.value > 0) {
      const dx = track.x[i] - track.x[i - 1]
      const dz = track.z[i] - track.z[i - 1]
      const l = Math.hypot(dx, dz) || 1
      assets.uCar.value.set(camera.position.x, camera.position.z, dx / l, dz / l)
    }
    const c = clock.current
    const playing = useGameStore.getState().phase === 'playing'
    if (playing && c.ridden < shift.bell && ridden >= shift.bell) sfx().shiftBell()
    c.ridden = ridden
    const { uCart, uLift } = assets.machineUniforms
    cartPlaces(Math.max(0, ridden - shift.carts) * CART_LOOP.pace, uCart.value)
    // On the score's beat while it plays (the audio clock), on level 10's own beat otherwise (`tickStampClock`).
    const grid = isAudioReady() ? scrimPlayer()?.musicGrid() : null
    const beats = grid?.beats ?? SHIFT_METER.beats
    const bars = grid ? (audioNow() - grid.origin) / grid.beatS / beats : gameTime() / SHIFT_METER.beatS / beats
    const lands = tickStampClock(c.stamp, grid ? STAMP_CLOCK.score : STAMP_CLOCK.game, bars, ridden >= shift.stamp)
    if (playing && lands && Math.hypot(camera.position.x - ORE_STAMP.x, camera.position.z - ORE_STAMP.z) < STAMP_HEARD) {
      sfx().stampPound()
    }
    stampLifts(c.stamp.bar < 0 ? -1 : c.stamp.bars, beats, uLift.value)
  })

  return (
    <>
      <mesh geometry={assets.shell} material={assets.shellMat} />
      <StaticInstances matrices={assets.beamMatrices} colors={assets.beamColors} geometry={assets.beam} material={assets.beamMat} />
      <StaticInstances matrices={assets.crystalMatrices} colors={assets.crystalColors} geometry={assets.crystal} material={assets.crystalMat} />
      <StaticInstances matrices={assets.lanternMatrices} geometry={assets.lantern} material={assets.lanternMat} />
      <mesh geometry={assets.lake} material={assets.lakeMat} />
      {/* Drawn after the lake's surface, which the mirrored glow lies under */}
      <points geometry={assets.points} material={assets.pointsMat} renderOrder={1} />
      {/* Some of its pieces are moved in its shader, so its bounds are not where they draw */}
      <mesh geometry={assets.machines} material={assets.machinesMat} frustumCulled={false} />
    </>
  )
}
