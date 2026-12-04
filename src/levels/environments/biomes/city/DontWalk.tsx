import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { getCollisionTargets, processHit, registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { sfx } from '@/audio/sfx'
import { eventBus } from '@/core/EventBus'
import { gameTime } from '@/core/gameClock'
import { mergePainted, paintedAt, pose } from '@/levels/environments/shared/paintedParts'
import { useGameStore } from '@/store/useGameStore'
import { e2eCrossing, isE2E } from '@/testing/e2eState'
import { NEON_GAIN } from './cityNeon'
import { CROSSING, ROAD_HALF, SIGNAL, WALK_HALF, crossingSignal, knocks, resetCrossing, signalInReach, sinceFlip } from './crossing'
import { carDistance } from './traffic.hot'
import type { Traffic } from './trafficPaths'

const TARGET_ID = 'crossing-signal'
/** The head: a box facing -x, turned to face the rider coming down the street (+z), its two lamps one above the other. */
const HEAD = { w: 22, h: 40, d: 10 } as const
/** The lit figures' scale over their drawn size, to fill the bigger head's lamps. */
const FIG = 1.5
/** Seconds after the light changes that the released cars can still knock a bot over (they are well past the crossing by then). */
const KNOCK_SECONDS = 4
/** The label waits this long after the last bot the cars took, so it counts them all. */
const LABEL_AFTER = 0.8

function box(w: number, h: number, d: number): THREE.BoxGeometry {
  return new THREE.BoxGeometry(w, h, d)
}

/** The pole and the head's dark box, lamps unlit. */
function housingGeometry(): THREE.BufferGeometry {
  const top = SIGNAL.height
  return mergePainted([
    paintedAt(box(3.2, top, 3.2), 0x2a2c34, pose([0, top / 2, 0])),
    paintedAt(box(HEAD.d, HEAD.h, HEAD.w), 0x15161c, pose([0, top - HEAD.h / 2, 0])),
  ])
}

/** The crosswalk's painted stripes across the road, from the signal's foot; a hair over the road so they never z-fight it. */
function stripesGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (let x = -ROAD_HALF + 4; x < ROAD_HALF; x += 8) {
    parts.push(paintedAt(box(4, 0.2, WALK_HALF * 2), 0xc9ccd4, pose([CROSSING.x - SIGNAL.x + x, 0.35, CROSSING.z - SIGNAL.z])))
  }
  return mergePainted(parts)
}

/** A lamp's lit figure on the head's front (-x), `y` its middle: the walking figure, or the raised hand. */
function figureGeometry(walk: boolean): THREE.BufferGeometry {
  const front = -HEAD.d / 2 - 0.2
  const y = SIGNAL.height - (walk ? HEAD.h * 0.75 : HEAD.h * 0.25)
  const at = (geo: THREE.BufferGeometry, dy: number, dz: number, roll = 0) =>
    paintedAt(geo, 0xffffff, pose([front, y + dy * FIG, dz * FIG], [roll, 0, 0], [1, FIG, FIG]))
  const parts = walk
    ? [
        at(box(0.4, 2, 2), 4, 0),
        at(box(0.4, 4.4, 1.6), 1, 0, 0.15),
        at(box(0.4, 4.4, 1.2), -3.2, -1.2, -0.45),
        at(box(0.4, 4.4, 1.2), -3.2, 1.4, 0.45),
        at(box(0.4, 3.6, 1), 1.4, -1.6, -0.7),
        at(box(0.4, 3.6, 1), 1.4, 1.6, 0.7),
      ]
    : [
        at(box(0.4, 4.6, 5), -1.4, 0),
        ...[-1.8, -0.6, 0.6, 1.8].map((dz) => at(box(0.4, 3.6, 1), 2.6, dz)),
        at(box(0.4, 3, 1), -0.6, 3, -0.6),
      ]
  return mergePainted(parts)
}

function lampMaterial(color: number): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color })
  m.color.multiplyScalar(NEON_GAIN)
  return m
}

/**
 * Don't Walk (#1405, `crossing.ts`): the crosswalk's stripes and the pedestrian signal on its near kerb, a target once the
 * car is on the straight down to it (`SIGNAL_REACH`). WALK burns white until it is
 * shot; then the orange hand burns, the avenue's held cars pull away (`Traffic.tsx`) and those that reach a bot on the road
 * knock it flat, the rider's kill ("Jaywalkers ×N!"). Reset each run (`runId`).
 */
export default function DontWalk({ traffic, groundY }: { traffic: Traffic; groundY: number }) {
  const housing = useMemo(housingGeometry, [])
  const stripes = useMemo(stripesGeometry, [])
  const walkFigure = useMemo(() => figureGeometry(true), [])
  const handFigure = useMemo(() => figureGeometry(false), [])
  const housingMaterial = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true }), [])
  const walkMaterial = useMemo(() => lampMaterial(0xeef4ff), [])
  const handMaterial = useMemo(() => lampMaterial(0xff5a1c), [])
  const walkRef = useRef<THREE.Mesh>(null)
  const handRef = useRef<THREE.Mesh>(null)
  const runId = useGameStore((s) => s.runId)
  const tally = useRef({ knocked: 0, lastAt: 0, announced: false })
  const signal = useRef<Parameters<typeof registerCollisionTarget>[0] | null>(null)
  const armed = useRef(false)

  useEffect(
    () => () => {
      for (const d of [housing, stripes, walkFigure, handFigure, housingMaterial, walkMaterial, handMaterial]) d.dispose()
    },
    [housing, stripes, walkFigure, handFigure, housingMaterial, walkMaterial, handMaterial],
  )

  useEffect(() => {
    resetCrossing()
    tally.current = { knocked: 0, lastAt: 0, announced: false }
    if (isE2E) Object.assign(e2eCrossing, { mounted: true, flippedAt: null, jaywalkers: 0 })
    const head = new THREE.Vector3(SIGNAL.x, groundY + SIGNAL.height - HEAD.h / 2, SIGNAL.z)
    armed.current = false
    signal.current = {
      id: TARGET_ID,
      kind: 'prop',
      getPosition: () => head,
      radiusSq: SIGNAL.hitRadius ** 2,
      onHit: () => {
        unregisterCollisionTarget(TARGET_ID)
        crossingSignal.flippedAt = gameTime()
        if (isE2E) e2eCrossing.flippedAt = crossingSignal.flippedAt
        sfx().trackSwitch()
      },
    }
    return () => {
      unregisterCollisionTarget(TARGET_ID)
      resetCrossing()
      if (isE2E) e2eCrossing.mounted = false
    }
  }, [groundY, runId])

  useFrame(({ camera }) => {
    const since = sinceFlip(gameTime())
    // The signal turns shootable once the car is near enough to see the crossing (`SIGNAL_REACH`), and stays so
    const p = camera.position
    if (!armed.current && since < 0 && signal.current && signalInReach(p.x, p.y, p.z, groundY)) {
      armed.current = true
      registerCollisionTarget(signal.current)
    }
    if (walkRef.current) walkRef.current.visible = since < 0
    if (handRef.current) handRef.current.visible = since >= 0
    const t = tally.current
    if (t.knocked > 0 && !t.announced && since - t.lastAt > LABEL_AFTER) {
      t.announced = true
      // eslint-disable-next-line sc/no-hot-path-alloc -- once a run, when the cars are through
      eventBus.emit('wave:announce', `Jaywalkers ×${t.knocked}!`)
    }
    if (since < 0 || since > KNOCK_SECONDS) return
    const targets = getCollisionTargets()
    const { start, dir } = traffic
    for (let c = 0; c < traffic.held; c++) {
      const s = carDistance(traffic, c, 0, since)
      const x = start[c * 3] + dir[c * 2] * s
      const z = start[c * 3 + 2] + dir[c * 2 + 1] * s
      // Backwards: a kill unregisters its target
      for (let k = targets.length - 1; k >= 0; k--) {
        const target = targets[k]
        if (target === undefined || target.kind !== undefined) continue
        const p = target.getPosition()
        if (p.y > groundY + 80 || !knocks(x, z, p.x, p.z)) continue
        processHit(target, false)
        if (targets[k] === target) continue
        t.knocked += 1
        t.lastAt = since
        if (isE2E) e2eCrossing.jaywalkers = t.knocked
      }
    }
  })

  return (
    <group position={[SIGNAL.x, groundY, SIGNAL.z]}>
      <mesh geometry={stripes} material={housingMaterial} />
      <group rotation-y={Math.PI / 2}>
        <mesh geometry={housing} material={housingMaterial} />
        <mesh ref={walkRef} geometry={walkFigure} material={walkMaterial} />
        <mesh ref={handRef} geometry={handFigure} material={handMaterial} visible={false} />
      </group>
    </group>
  )
}
