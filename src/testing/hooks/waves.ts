/** Spawns and waves: the run tally, the spawn digest, wave timing and the enemies on screen. */
import { eventBus } from '@/core/EventBus'
import { ENEMY_SILHOUETTE, projectedPx } from '@/entities/enemies/enemyReadability'
import type { WaveCardSize } from '@/entities/spawning/waveCard'
import { WAVE_TELL_SECONDS } from '@/entities/spawning/waveSchedule'
import * as THREE from 'three'
import { e2eSquads, enemyRegistry, spawnDigest, waveProbe } from '../e2eDefaults'
import { type WaveProbe, e2eLevelTime, runTally } from '../e2eState'
import { rideLevelTime } from '../rideLevelTime'
import { _v, _w, probe } from './shared'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** This run's enemies (#1058): how many came into play and how many the model player (`autoFire(true, rate)`) killed,
     *  golden balloons, bystanders and boss weak points apart. Reset by `startLevel` / `restartLevel`. */
    /** `squads`: level 7's spotter squads (#1404): how many there are, how many called the car (`spotted`), climbed out after (`fled`) or went `blind`. */
    runTally: () => { spawned: number; killed: number; basePoints: number; airbursts: number[]; tricks: { call: string; at: number }[]; drakeCatches: string[]; scoreBy: Record<string, number>; squads: { all: number; spotted: number; fled: number; blind: number } }
    /** `<count>:<hash>` of the latest run's spawn positions (formation members: their seeded slots); null until a spawner has generated them. */
    spawnDigest: () => string | null
    /** Level time (s) now, when the next wave still to come is due (null once all are in) and the spawner's last wave tick (s); null with no level. */
    nextWave: () => WaveProbe | null
    /** Level time (s) to the timer's frame, not `nextWave().levelTime`'s whole seconds; null with no level (`rideLevelTime`, #1203). */
    rideLevelTime: () => number | null
    /** Seconds of level time a `wave:incoming` tell is due before its wave (`WAVE_TELL_SECONDS`). */
    waveTellSeconds: number
    /** Every `wave:incoming` (tell) and `wave:announce` (arrival) since load; a tell is on time when `lastTick < due - waveTellSeconds <= levelTime`.
     *  `due` is the told wave's own second; null on an arrival or a boss's tell. */
    waveEvents: { kind: 'incoming' | 'announce'; label: string; ms: number; levelTime: number | null; due: number | null; lastTick: number | null }[]
    /** The wave names on screen now, a fading one included: the full-size `card` and the small `line`; null when none. */
    waveCards: () => { card: string | null; line: string | null }
    /** Hang a wave card (or its small line) with this name, as a wave's arrival does. */
    announceWave: (label: string, size?: WaveCardSize) => void
    /**
     * Enemies whose centre is inside the view frustum, largest first, with screen
     * position (CSS px, origin top-left) and projected silhouette size in px.
     * Occlusion by terrain is not considered.
     */
    enemies: () => E2EEnemyOnScreen[]
  }
}

export interface E2EEnemyOnScreen {
  id: string
  type: string
  x: number
  y: number
  px: number
  distance: number
}

function enemiesOnScreen(): E2EEnemyOnScreen[] {
  const cam = probe.camera
  if (!cam) return []
  const fov = cam instanceof THREE.PerspectiveCamera ? cam.fov : 80
  const out: E2EEnemyOnScreen[] = []
  cam.getWorldPosition(_w)
  for (const [id, { type, object }] of enemyRegistry) {
    if (type === 'bonus') continue // the hidden golden target (#1304) stands in for no enemy
    object.getWorldPosition(_v)
    const distance = _v.distanceTo(_w)
    _v.project(cam)
    if (_v.z > 1 || Math.abs(_v.x) > 1 || Math.abs(_v.y) > 1) continue
    out.push({
      id,
      type,
      x: ((_v.x + 1) / 2) * probe.size.width,
      y: ((1 - _v.y) / 2) * probe.size.height,
      px: projectedPx(ENEMY_SILHOUETTE[type] ?? 50, distance, probe.size.height, fov),
      distance,
    })
  }
  return out.sort((a, b) => b.px - a.px)
}

const lastText = (selector: string) => [...document.querySelectorAll(selector)].pop()?.textContent ?? null

function squadTally() {
  const states = [...e2eSquads.values()].map((q) => q.state)
  const count = (...of: string[]) => states.filter((st) => of.includes(st)).length
  return { all: states.length, spotted: count('spotted', 'fled'), fled: count('fled'), blind: count('blind') }
}

export default defineHook({
  install: (api) => {
    const onWave = (kind: 'incoming' | 'announce') => (label: unknown, _size?: unknown, due?: unknown) => {
      const w = waveProbe?.()
      api.waveEvents.push({ kind, label: String(label), ms: performance.now(), levelTime: w?.levelTime ?? null, due: typeof due === 'number' ? due : null, lastTick: w?.lastTick ?? null })
    }
    eventBus.on('wave:incoming', onWave('incoming'))
    eventBus.on('wave:announce', onWave('announce'))
    return {
      runTally: () => ({ spawned: runTally.spawned.size, killed: runTally.killed.size, basePoints: Math.round(runTally.basePoints), airbursts: [...runTally.airbursts], tricks: [...runTally.tricks], drakeCatches: [...runTally.drakeCatches], scoreBy: Object.fromEntries(Object.entries({ ...runTally.scoreBy, 'kills mid-pop': runTally.midPop }).map(([k, v]) => [k, Math.round(v)])), squads: squadTally() }),
      spawnDigest: () => spawnDigest,
      nextWave: () => waveProbe?.() ?? null,
      announceWave: (label, size) => eventBus.emit('wave:announce', label, size),
      rideLevelTime: () => rideLevelTime(waveProbe?.()?.levelTime, e2eLevelTime),
      waveTellSeconds: WAVE_TELL_SECONDS,
      waveEvents: [],
      waveCards: () => ({ card: lastText('.wave-card'), line: lastText('.wave-line') }),
      enemies: enemiesOnScreen,
    }
  },
})
