/** Audio state, the SFX stress burst and offline renders. */
import { audioContext, audioNow, initAudio, isAudioReady, isMusicDucked, isPauseMixOn } from '@/audio/AudioEngine'
import { type MusicFade, musicState } from '@/audio/musicBus'
import { scrimPlayer } from '@/audio/musicEngine'
import { type VoiceStats, loadArcade, sfx } from '@/audio/sfx'
import { droppedSounds } from '@/audio/soundGuard'
import { COMBO_TIERS, TOP_TIER } from '@/combat/comboTiers'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { useGameStore } from '@/store/useGameStore'
import type { AudioRenderRequest, AudioRenderResult } from '../audioRender'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** Audio state: unlocked yet, live gameplay SFX nodes (must stay flat while
     *  shooting / killing, 0 after level exit), music low-pass ducked (slow-mo). */
    audio: () => E2EAudio
    /** SFX stress (#115), in one JS turn while the audio clock ticks: rapid
     *  shots + layered kills, then a stinger (the wave tell). Kills step down through every combo tier, spaced past the SFX
     *  throttles, so `killsPlayed` should equal `kills`. Unlocks audio if needed. */
    audioBurst: (shots: number, kills: number) => Promise<E2EAudio & { killsPlayed: number }>
    /** Offline render of the game's own music / SFX code (`npm run audio:render`, `testing/audioRender.ts`).
     *  Only on the title screen before audio unlocks: the engines build in the offline context while it runs. */
    renderAudio: (req: AudioRenderRequest, seed?: number) => Promise<AudioRenderResult>
  }
}

type ScrimState = ReturnType<typeof import('@/audio/scrim/player').scrimState>

export interface E2EAudio {
  ready: boolean
  /** The audio clock now, and when the run last went into `playing` (null until it has with audio on). */
  now: number
  playingSince: number | null
  /** The score player's chunk has loaded (`audio/musicEngine.ts`): only after the first gesture starts the music. */
  engineLoaded: boolean
  /** Long-lived SFX nodes (the arcade engine's voice pool, buses and wind): must not grow while playing. */
  sfxNodes: number
  /** The arcade engine's voice pool: budget, live now, the most at once, stolen / dropped by priority. */
  sfxVoices: VoiceStats | null
  musicDucked: boolean
  /** The pause mix is on: music −12 dB, SFX silent. */
  pauseMix: boolean
  /** Sounds dropped by a caught audio error since load (must stay 0). */
  dropped: number
  lastDrop: string | null
  /** Music buses still connected (`audio/musicBus.ts`) with their gain now, and the last few gain ramps. */
  music: { buses: { name: string; gain: number; fading: boolean }[]; fades: MusicFade[] }
  /** The score engine's tracks (current last), each paused or not with its song position, its long-lived node count,
   *  and whether its scheduler timer runs; null until it has loaded. */
  scrim: ScrimState | null
}

/** Spin (max 20 ms) until AudioContext.currentTime moves, which it does mid-task. */
function waitForAudioTick() {
  const ctx = audioContext()
  const t0 = ctx.currentTime
  const deadline = performance.now() + 20
  while (ctx.currentTime === t0 && performance.now() < deadline) { /* spin */ }
}

/** Spin (max 100 ms) until AudioContext.currentTime has moved `seconds`. */
function waitForAudioTime(seconds: number) {
  const ctx = audioContext()
  const t0 = ctx.currentTime
  const deadline = performance.now() + 500
  while (ctx.currentTime - t0 < seconds && performance.now() < deadline) { /* spin */ }
}

const BURST_WEAPONS = ['blaster', 'spread', 'rapid', 'piercing'] as const

/** Kills a little apart on the audio clock, as a real fight's are. */
const BURST_KILL_SPACING_S = 0.035

/** The first kill's chain: a step above the top tier, falling to the 1× tier by the last. */
const BURST_TOP_COMBO = COMBO_TIERS[TOP_TIER].minCount + 1

async function audioBurst(shots: number, kills: number) {
  if (!isAudioReady()) await initAudio()
  const { currentLevel, runVariant } = useGameStore.getState()
  await sfx().prepare(currentLevel, (currentLevel ? getLevelConfig(currentLevel)?.biome : undefined) ?? 'themePark', undefined, runVariant)
  ;(await loadArcade()).resetVoiceStats()
  const s = sfx()
  const killsBefore = s.killsPlayed()
  for (let i = 0; i < shots; i++) {
    s.fire(i % 2 === 1, BURST_WEAPONS[i % BURST_WEAPONS.length])
    if (i < kills) {
      waitForAudioTime(BURST_KILL_SPACING_S)
      const combo = Math.ceil(((kills - i) / kills) * BURST_TOP_COMBO)
      s.hit(combo, null)
      s.kill(combo, 'pop', null)
    }
    waitForAudioTick()
  }
  const killsPlayed = s.killsPlayed() - killsBefore
  s.waveIncoming()
  return { ...readAudio(), killsPlayed }
}

let playingSince: number | null = null

function readAudio(): E2EAudio {
  const d = droppedSounds()
  return {
    ready: isAudioReady(),
    now: audioNow(),
    playingSince,
    engineLoaded: scrimPlayer() !== null,
    sfxNodes: sfx().nodeCount(),
    sfxVoices: sfx().voices(),
    musicDucked: isMusicDucked(),
    pauseMix: isPauseMixOn(),
    dropped: d.count,
    lastDrop: d.last,
    music: isAudioReady() ? musicState() : { buses: [], fades: [] },
    scrim: scrimPlayer()?.scrimState() ?? null,
  }
}

export default defineHook({
  install: () => {
    useGameStore.subscribe((s, prev) => {
      if (s.phase === 'playing' && prev.phase !== 'playing' && isAudioReady()) playingSince = audioNow()
    })
    return {
      audio: readAudio,
      audioBurst,
      renderAudio: (req, seed) => import('../audioRender').then((m) => m.renderAudio(req, seed)),
    }
  },
})
