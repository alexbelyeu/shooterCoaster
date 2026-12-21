import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { levelSeconds } from '@/core/gameClock'
import { useGameStore } from '@/store/useGameStore'
import { placeSound, sfx } from '@/audio/sfx'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { emitKill, scoreKill } from '@/entities/enemies/killPop'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { BELL_RING_DEATH_STYLE, DEATH_STYLES, SHELL_FIZZLE_DEATH_STYLE } from '@/effects/deathStyles'
import { FIREWORK_LAUNCH_EVENT, FIREWORK_SHOW_EVENT, type FireworkLaunch } from '@/effects/fireworkEvents'
import { BELL_SHELL } from '@/levels/scoring'
import { e2eStriker, isE2E } from '@/testing/e2eState'
import type { HeightFunction } from '@/utils/terrainNoise'
import { mergePainted, painted, paintedAt, pose } from '../../shared/paintedParts'
import {
  BATTERY,
  RING_NOTCHES,
  RISE_S,
  SHELL_COUNT,
  SHELL_HIT_RADIUS,
  STRIKER,
  STRIKER_PAD_ID,
  STRIKER_SIZE,
  STRIKER_YAW,
  createStriker,
  launchAt,
  notchesAt,
  padOpen,
  puckFraction,
  resetStriker,
  shellId,
  shellPosition,
  strike,
} from './ringTheBell'

const COLUMN_WIDTH = 12
/** The puck: wider than the column and dark against it, so each strike's jump reads from the lift (#2009). */
const PUCK = { width: 26, height: 12, depth: 8 } as const
/** The scale's painted bands up the column, bottom to top, one every `BAND` units. */
const BAND = 12
const BANDS = ['#c8102e', '#f4efe6', '#ffc21a'] as const

/** The striker (plinth, pad, the column and its scale, the bell) at its foot facing +z, and the battery's crate and tubes: one mesh in world space. */
function buildProps(strikerY: number, batteryY: number): THREE.BufferGeometry {
  const { padY, padRadius, scaleTo, bellY, bellRadius } = STRIKER_SIZE
  const striker = pose([STRIKER.x, strikerY, STRIKER.z], [0, STRIKER_YAW, 0])
  const at = (geo: THREE.BufferGeometry, color: string, position: [number, number, number], rotation?: [number, number, number]) =>
    paintedAt(geo, color, striker.clone().multiply(pose(position, rotation)))
  const band = (_x: number, y: number) => BANDS[Math.floor(Math.max(0, y + scaleTo / 2) / BAND) % BANDS.length]
  const face: [number, number, number] = [Math.PI / 2, 0, 0]
  const parts = [
    at(new THREE.BoxGeometry(30, 8, 22), '#8a3b2a', [0, 4, 0]),
    at(new THREE.BoxGeometry(4, padY - 8, 4), '#5a3a22', [0, (padY + 8) / 2, 9]),
    at(new THREE.CylinderGeometry(padRadius, padRadius, 2, 20), '#f4efe6', [0, padY, 11], face),
    at(new THREE.CylinderGeometry(padRadius * 0.62, padRadius * 0.62, 2, 20), '#c8102e', [0, padY, 11.6], face),
    paintedAt(new THREE.BoxGeometry(COLUMN_WIDTH, scaleTo, 6), band, striker.clone().multiply(pose([0, 8 + scaleTo / 2, 0]))),
    at(new THREE.BoxGeometry(2, scaleTo, 2), '#ffd23f', [-(COLUMN_WIDTH / 2 + 1), 8 + scaleTo / 2, 3]),
    at(new THREE.BoxGeometry(2, scaleTo, 2), '#ffd23f', [COLUMN_WIDTH / 2 + 1, 8 + scaleTo / 2, 3]),
    at(new THREE.BoxGeometry(COLUMN_WIDTH + 8, 4, 8), '#8a3b2a', [0, bellY - 2, 0]),
    at(new THREE.SphereGeometry(bellRadius, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#ffc21a', [0, bellY, 2]),
    at(new THREE.SphereGeometry(3, 8, 6), '#c8102e', [0, bellY + bellRadius + 2, 2]),
  ]
  const battery = pose([BATTERY.x, batteryY, BATTERY.z])
  parts.push(paintedAt(new THREE.BoxGeometry(44, 10, 26), '#6b4a2b', battery.clone().multiply(pose([0, 5, 0]))))
  for (let i = 0; i < SHELL_COUNT; i++) {
    const x = ((i % 4) - 1.5) * 10
    const z = (Math.floor(i / 4) - 0.5) * 11
    parts.push(paintedAt(new THREE.CylinderGeometry(3.2, 3.6, 14, 10), '#2a2c33', battery.clone().multiply(pose([x, 15, z]))))
    parts.push(paintedAt(new THREE.CylinderGeometry(3.7, 3.7, 2.5, 10), '#c8102e', battery.clone().multiply(pose([x, 19, z]))))
  }
  return mergePainted(parts)
}

/** A shell: a hot white head and an orange spark trail under it, unlit so it reads against the sky. */
function buildShell(): THREE.BufferGeometry {
  return mergePainted([
    painted(new THREE.IcosahedronGeometry(5, 1), '#fff2c0'),
    painted(new THREE.ConeGeometry(3, 20, 8), '#ff9a2e', [0, -13, 0], [Math.PI, 0, 0]),
  ])
}

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0)
const _m = new THREE.Matrix4()
const _launch: FireworkLaunch = { flightS: RISE_S, timeScale: 1 }

type ShellState = 'waiting' | 'flying' | 'gone'

/**
 * Ring the Bell (#1368, `ringTheBell.ts`): level 1's High Striker beside the lift hill and its fireworks battery by the
 * first drop. Its pad is a bonus target (`kind: 'bonus'`, no enemy) while the lift climbs; each hit thunks the puck up,
 * the bell rings at `RING_NOTCHES`, and then the battery's shells rise over the drop as bonus targets (`BELL_SHELL`), bursting
 * into the park's fireworks (`effects/Fireworks.tsx`, `firework:show`) when shot or at their apex. Not rung, they fizzle.
 * Three draw calls: the props, the puck and the shells (instanced).
 */
export default function HighStriker({ groundFn }: { groundFn: HeightFunction }) {
  const strikerY = groundFn(STRIKER.x, STRIKER.z)
  const batteryY = groundFn(BATTERY.x, BATTERY.z)
  const assets = useMemo(
    () => ({
      props: buildProps(strikerY, batteryY),
      puck: painted(new THREE.BoxGeometry(PUCK.width, PUCK.height, PUCK.depth), '#1c2147'),
      shell: buildShell(),
      material: new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true }),
      shellMaterial: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    }),
    [strikerY, batteryY],
  )
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets])

  const puckRef = useRef<THREE.Mesh>(null)
  const shellsRef = useRef<THREE.InstancedMesh>(null)
  const run = useMemo(() => {
    const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), STRIKER_YAW)
    const foot = new THREE.Vector3(STRIKER.x, strikerY, STRIKER.z)
    const local = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(yaw).add(foot)
    return {
      yaw,
      striker: createStriker(),
      runId: -1,
      padUp: false,
      pad: local(0, STRIKER_SIZE.padY, 12),
      bell: local(0, STRIKER_SIZE.bellY, 2),
      puckFrom: local(0, 8 + PUCK.height / 2, PUCK.depth / 2 + 3),
      puckTo: local(0, STRIKER_SIZE.scaleTo + 8 - PUCK.height / 2, PUCK.depth / 2 + 3),
      fizzle: new THREE.Vector3(BATTERY.x, batteryY + 20, BATTERY.z),
      shells: Array.from({ length: SHELL_COUNT }, () => ({ state: 'waiting' as ShellState, at: new THREE.Vector3() })),
    }
  }, [strikerY, batteryY])

  const targets = useMemo(() => {
    const pad = {
      id: STRIKER_PAD_ID,
      kind: 'bonus' as const,
      getPosition: () => run.pad,
      radiusSq: STRIKER_SIZE.padHitRadius ** 2,
      onHit: () => {
        const t = levelSeconds()
        const hit = strike(run.striker, t)
        if (hit === 'lost') return
        sfx().striker(puckFraction(run.striker, t), placeSound(run.pad))
        if (hit === 'up') return
        sfx().bell(placeSound(run.bell))
        getExplosionPool()?.explode(run.bell, BELL_RING_DEATH_STYLE)
        unregisterCollisionTarget(STRIKER_PAD_ID)
        run.padUp = false
      },
    }
    const shells = run.shells.map((shell, i) => ({
      id: shellId(i),
      kind: 'bonus' as const,
      getPosition: () => shell.at,
      radiusSq: SHELL_HIT_RADIUS ** 2,
      onHit: () => {
        if (shell.state !== 'flying') return
        shell.state = 'gone'
        unregisterCollisionTarget(shellId(i))
        scoreKill(BELL_SHELL.score)
        emitKill(shell.at, BELL_SHELL.score, DEATH_STYLES.balloon)
        eventBus.emit(FIREWORK_SHOW_EVENT, shell.at)
        if (isE2E) e2eStriker.shot += 1
      },
    }))
    return { pad, shells }
  }, [run])

  useEffect(() => {
    if (isE2E) Object.assign(e2eStriker, { mounted: true, ringAt: RING_NOTCHES })
    return () => {
      unregisterCollisionTarget(STRIKER_PAD_ID)
      targets.shells.forEach((s) => unregisterCollisionTarget(s.id))
      if (isE2E) e2eStriker.mounted = false
    }
  }, [targets])

  useFrame(() => {
    const shells = shellsRef.current
    const puck = puckRef.current
    if (!shells || !puck) return
    const { phase, runId, timeScale } = useGameStore.getState()
    if (runId !== run.runId) {
      run.runId = runId
      resetStriker(run.striker)
      for (let i = 0; i < SHELL_COUNT; i++) {
        run.shells[i].state = 'waiting'
        unregisterCollisionTarget(targets.shells[i].id)
      }
      if (isE2E) e2eStriker.launched = e2eStriker.shot = e2eStriker.burst = e2eStriker.fizzled = 0
    }
    const t = levelSeconds()
    const playing = phase === 'playing'

    const open = playing && padOpen(run.striker, t)
    if (open !== run.padUp) {
      run.padUp = open
      if (open) registerCollisionTarget(targets.pad)
      else unregisterCollisionTarget(STRIKER_PAD_ID)
    }
    puck.position.lerpVectors(run.puckFrom, run.puckTo, puckFraction(run.striker, t))

    const rung = run.striker.rungAt !== null
    let live = 0
    for (let i = 0; i < SHELL_COUNT; i++) {
      const shell = run.shells[i]
      if (playing && shell.state === 'waiting' && t >= launchAt(i)) {
        if (rung) {
          shell.state = 'flying'
          registerCollisionTarget(targets.shells[i])
          _launch.timeScale = timeScale
          eventBus.emit(FIREWORK_LAUNCH_EVENT, _launch)
          if (isE2E) e2eStriker.launched += 1
        } else {
          shell.state = 'gone'
          getExplosionPool()?.explode(run.fizzle, SHELL_FIZZLE_DEATH_STYLE)
          if (isE2E) e2eStriker.fizzled += 1
        }
      }
      if (shell.state === 'flying' && shellPosition(i, t, batteryY, shell.at)) {
        shells.setMatrixAt(i, _m.makeTranslation(shell.at))
        live += 1
        continue
      }
      shells.setMatrixAt(i, HIDDEN)
      // Past its apex, `shell.at` is the apex, even when one long frame launched it too.
      if (shell.state === 'flying' && playing) {
        shell.state = 'gone'
        unregisterCollisionTarget(targets.shells[i].id)
        eventBus.emit(FIREWORK_SHOW_EVENT, shell.at)
        if (isE2E) e2eStriker.burst += 1
      }
    }
    shells.instanceMatrix.needsUpdate = true
    shells.visible = live > 0
    if (isE2E) {
      e2eStriker.notches = notchesAt(run.striker, t)
      e2eStriker.rungAt = run.striker.rungAt
      e2eStriker.live = live
    }
  })

  return (
    <>
      <mesh geometry={assets.props} material={assets.material} />
      <mesh ref={puckRef} geometry={assets.puck} material={assets.material} quaternion={run.yaw} />
      <instancedMesh ref={shellsRef} args={[assets.shell, assets.shellMaterial, SHELL_COUNT]} frustumCulled={false} />
    </>
  )
}
