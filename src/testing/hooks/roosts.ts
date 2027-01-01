/** Level 10's bat roosts (#1610, #1994). */
import * as THREE from 'three'
import { getCollisionTargets } from '@/combat/CollisionManager'
import { gameTime } from '@/core/gameClock'
import type { Roost } from '@/entities/enemies/batRoost'
import { waveProbe } from '../e2eDefaults'
import { e2eLevelTime, e2eRoosts } from '../e2eState'
import { _aim, _camDir, _fwd, _v, probe } from './shared'
import { defineHook } from './defineHook'
import type { SCTestApi } from '../e2eHook'

/** `ROOST.unfold` and `ROOST.startle`, restated for the same reason as `lineMiss` (`roosts.test.ts` pins them to `batRoost.ts`). */
export const ROOST_UNFOLD = 0.4
export const ROOST_STARTLE = 170

/**
 * `batRoost.hot.ts`'s `lineMiss`, restated: importing it would hoist that module (the roosting bat's, in the mine chunk) into
 * the shared chunks the bundle budget counts, because the e2e hook chunk (not counted) would share it with the mine's.
 */
function lineMiss(px: number, py: number, pz: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): number {
  const vx = px - ox
  const vy = py - oy
  const vz = pz - oz
  const along = vx * dx + vy * dy + vz * dz
  return along <= 0 ? Infinity : Math.sqrt(Math.max(0, vx * vx + vy * vy + vz * vz - along * along))
}

declare module '../e2eHook' {
  interface SCTestApi {
    /** Each `roost` wave's roost (level 10), empty on a level with none; its bats asleep or woken, folded or open, and where on screen. */
    roosts: () => E2ERoosts
    /**
     * Fire one real shot that passes a sleeper of wave `wave`'s roost close enough to wake it (within half `ROOST.startle`)
     * but aimed at no bat and clear of every target; null when no such line was found or the shot didn't fire.
     */
    nearMissRoost: (wave: number) => { x: number; y: number; miss: number } | null
    /** The track fraction (`rideTo`) `back` arc units short of wave `wave`'s first cap; null until it hangs. */
    roostView: (wave: number, back: number) => number | null
  }
}

export interface E2ERoostBat {
  /** Asleep (not yet woken, or not yet its turn, and not shot); shot; woken and its wake begun; unfolded past its drop; flying its swarm at the car. */
  asleep: boolean
  dead: boolean
  woken: boolean
  open: boolean
  swarming: boolean
  /** As drawn: its mesh mirrored, so the wing shader folds its wings (`mineEnemyAssets.ts`), and turned upside down. */
  folded: boolean
  hanging: boolean
  /** Where it is (world), how far from the camera, and its NDC when in front of the camera and inside the view (else null). */
  x: number
  y: number
  z: number
  distance: number
  ndc: [number, number] | null
}

export interface E2ERoost {
  wave: number
  /** Hung under its caps (its wave has come). */
  hung: boolean
  bats: E2ERoostBat[]
}

export interface E2ERoosts {
  levelTime: number
  roosts: E2ERoost[]
}

const _up = new THREE.Vector3()
const _m = new THREE.Matrix3()

function ndcOf(x: number, y: number, z: number, camera: THREE.Camera): [number, number] | null {
  camera.getWorldDirection(_fwd)
  _v.set(x, y, z).sub(camera.position)
  if (_v.dot(_fwd) <= 0) return null
  _aim.set(x, y, z).project(camera)
  return _aim.z < 1 && Math.abs(_aim.x) <= 1 && Math.abs(_aim.y) <= 1 ? [_aim.x, _aim.y] : null
}

/** `batRoost.ts`'s `asleep`, from the bat's own times (the rule is two comparisons; see `lineMiss` above for why it isn't imported). */
const isAsleep = (b: Roost['bats'][number], time: number) => b.diedAt < 0 && (b.wakeAt < 0 || time < b.wakeAt)

function readRoost(wave: number, roost: Roost, time: number): E2ERoost {
  const camera = probe.camera
  return {
    wave,
    hung: roost.caps.length > 0,
    bats: roost.bats.map((b) => {
      const seat = e2eRoosts.seats.get(b)
      if (seat) _up.setFromMatrixColumn(seat.matrixWorld, 1)
      return {
        asleep: isAsleep(b, time),
        dead: b.diedAt >= 0,
        woken: b.wakeAt >= 0 && time >= b.wakeAt,
        open: b.wakeAt >= 0 && time >= b.wakeAt + ROOST_UNFOLD,
        swarming: b.swarming,
        folded: !!seat && _m.setFromMatrix4(seat.matrixWorld).determinant() < 0,
        hanging: !!seat && _up.y < 0,
        x: b.x,
        y: b.y,
        z: b.z,
        distance: camera ? camera.position.distanceTo(_v.set(b.x, b.y, b.z)) : Infinity,
        ndc: camera ? ndcOf(b.x, b.y, b.z, camera) : null,
      }
    }),
  }
}

/**
 * Offsets (world units, along the camera's right and up) tried round each sleeper for a near miss: past a roosting bat's
 * hit radius (`ENEMY_RADII.bat` 55 × `ROOST.scale`, ~30) with room, inside half `ROOST.startle` (85).
 */
const NEAR_MISS_STEPS = [50, 60, 70, 80]
const NEAR_MISS_DIRS = [[1, 0], [-1, 0], [0, -1], [0, 1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]] as const
/** The line keeps this many of its radius off every target: no bullet hits one, and no roosting bat counts it aimed (`Bat.tsx` 1.25). */
const CLEAR = 1.5

function nearMissRoost(api: SCTestApi, wave: number): { x: number; y: number; miss: number } | null {
  const roost = waveProbe?.().roosts.get(wave)
  const camera = probe.camera
  if (!roost || !camera) return null
  const time = gameTime()
  const sleepers = roost.bats.filter((b) => isAsleep(b, time))
  const targets = getCollisionTargets()
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0)
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1)
  const { x: ox, y: oy, z: oz } = camera.position
  for (const s of sleepers) {
    for (const k of NEAR_MISS_STEPS) {
      for (const [r, u] of NEAR_MISS_DIRS) {
        const p = new THREE.Vector3(s.x, s.y, s.z).addScaledVector(right, r * k).addScaledVector(up, u * k)
        const ndc = ndcOf(p.x, p.y, p.z, camera)
        if (!ndc || Math.abs(ndc[0]) > 0.9 || Math.abs(ndc[1]) > 0.9) continue
        _camDir.set(ndc[0], ndc[1], 0.5).unproject(camera).sub(camera.position).normalize()
        const { x: dx, y: dy, z: dz } = _camDir
        const clear = targets.every((t) => {
          const at = t.getPosition()
          return lineMiss(at.x, at.y, at.z, ox, oy, oz, dx, dy, dz) > CLEAR * Math.sqrt(t.radiusSq)
        })
        if (!clear) continue
        const miss = Math.min(...sleepers.map((b) => lineMiss(b.x, b.y, b.z, ox, oy, oz, dx, dy, dz)))
        if (miss >= ROOST_STARTLE / 2) continue
        return api.fireShot(ndc[0], ndc[1]) ? { x: ndc[0], y: ndc[1], miss } : null
      }
    }
  }
  return null
}

function roostView(wave: number, back: number): number | null {
  const roost = waveProbe?.().roosts.get(wave)
  const table = waveProbe?.().table
  if (!roost?.caps.length || !table) return null
  const at = table.s[roost.caps[0]] - back
  let i = roost.caps[0]
  while (i > 0 && table.s[i] > at) i--
  return table.t[i]
}

export default defineHook({
  install: (api) => ({
    roosts: () => {
      const time = gameTime()
      const roosts: E2ERoost[] = []
      waveProbe?.().roosts.forEach((roost, wave) => roosts.push(readRoost(wave, roost, time)))
      return { levelTime: e2eLevelTime, roosts }
    },
    nearMissRoost: (wave: number) => nearMissRoost(api, wave),
    roostView,
  }),
})
