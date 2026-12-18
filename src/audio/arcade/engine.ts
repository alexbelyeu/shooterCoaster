/** Arcade SFX: baked one-shots, each a fresh buffer source on a fixed, priority-stolen voice pool (decision 2026-10-31-217). */
import type { BiomeType } from '@/types/level'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { createRng, hashString } from '@/utils/rng'
import { comboTierIndex } from '@/combat/comboTiers'
import { arcadeChannel, arcadeUiChannel, audioContext, audioNow as clock, isAudioReady } from '../AudioEngine'
import { scrimPlayer } from '../musicEngine'
import { dropSound } from '../soundGuard'
import { barSection, compile } from '../scrim/score'
import { upmixPanner } from '../scrim/synth'
import { SCORES, scoreIdFor } from '../scores'
import {
  ARCADE_SOUNDS, AUTO_FIRE_DB, BIOME_REVERB, FIREWORK_BIOMES, STEAL_FADE_S, VOICE_BUDGET, WHISTLE_LENGTHS_S, SCORE_KEYS,
  CHAIN, RAIN, ROAR, ROAR_BIOMES, RUMBLE, WIND, bossHitRate, strikerRate, fireworkWhistleS, hitRate, killKeyTrimDb, killRate, nextBeat, nextClankAt, panGain, pickVoice, placedSend, roomImpulse,
  roarGain, roarHz, roarUpdateDue, rumbleGain, rumbleHz, windGain, windHz, windUpdateDue,
  type ArcadeSoundId, type BiomeReverb, type RoarAim, type VoiceState, type WindRamp,
} from '../sfxDesign'
import { AMBIENCE_DUCK, ambienceGain, nextAmbienceDetail, type AmbienceDetail, type AmbienceSpec, type AmbienceState } from '../ambience'
import type { Placement, SfxEngine, UiSound, VoiceStats } from '../sfx'
import { AMBIENCE_KIT, type WorldAmbienceDraw } from './ambience'
import { bakeBank, type Bank } from './bake'
import { spatial } from '../spatial'
import type { BakeSpec } from './recipes'

/** Its loader (`musicEngine.ts` / `sfx.ts`) waits on it: `?theme=` options are lazy chunks of their own. */
export { themesReady } from '../scores'
/** For the offline render (`testing/audioRender.ts`): imported there, `sfxDesign.ts` would split out of this chunk into one of its own. */
export { FIREWORK_BIOMES, KILL_SOUNDS, roarLevel } from '../sfxDesign'
export { AMBIENCE_LOOP_S } from '../ambience'

interface Voice extends VoiceState {
  gain: GainNode
  lp: BiquadFilterNode
  pan: StereoPannerNode
  send: GainNode
  src: AudioBufferSourceNode | null
}

interface Graph {
  ctx: BaseAudioContext
  channel: AudioNode
  biome: BiomeType
  out: GainNode
  /** The countdown and UI blips, past the pause gate (`arcadeUiChannel`). */
  uiOut: GainNode
  room: Room
  voices: Voice[]
  /** Outside the budget, on `uiOut`: the resume Ready / GO plays while the run is still paused. */
  uiVoices: Voice[]
  /** The same room returning into `uiOut`: a countdown blip's tail rings while paused, not swelling in as the gate opens (#650). */
  uiRoom: Room
  /** The FRENZY lift's own voice: a loop, never stolen. */
  lift: Voice
  /** The world's ambience bed (#1446): one loop on two voices, half a loop apart and panned apart; never stolen. */
  bed: [Voice, Voice]
  /** The ride wind: looped noise → band-pass → gain, silent until `wind` opens it. */
  windSrc: AudioBufferSourceNode
  windBand: BiquadFilterNode
  windAmp: GainNode
  /** The rail rumble: the same noise → low band-pass → gain, aimed with the wind. */
  rumbleBand: BiquadFilterNode
  rumbleAmp: GainNode
  /** Level 6's sprinklers (#1475): the same noise → high band-pass → gain, silent until `rain` opens it. */
  rainBand: BiquadFilterNode
  rainAmp: GainNode
  /** The Maelstrom's roar, on a `ROAR_BIOMES` graph only. */
  roar: Roar | null
}

/** Brown noise → low-pass body + band-passed wash → churn (swelled by one LFO) → gain → pan; another LFO sweeps the body. */
interface Roar {
  src: AudioBufferSourceNode
  body: BiquadFilterNode
  wash: BiquadFilterNode
  washGain: GainNode
  churn: GainNode
  churnLfo: OscillatorNode
  churnDepth: GainNode
  swirlLfo: OscillatorNode
  swirlDepth: GainNode
  amp: GainNode
  pan: StereoPannerNode
}

const LIFT_FADE_S = 0.12
/** A bake before audio unlocks (a menu's prepare): buffer sources resample it to the context's rate. */
const BAKE_RATE = 48000
const BEAT_LEAD_S = 0.02

let graph: Graph | null = null
let bank: Bank | null = null
let bankKey: string | null = null
let bankSpec: BakeSpec | null = null
/** `bankKeyOf` of the last `prepare`. */
let wanted: string | null = null
let baking: { key: string; promise: Promise<void> } | null = null
let liftOn = false

const stats: VoiceStats = { budget: VOICE_BUDGET, live: 0, peak: 0, played: 0, stolen: 0, rejected: 0, ui: 0 }
/** Every graph's long-lived nodes until disconnected, a fading one's included. */
let graphNodes = 0

/** A budget voice's source stops counting as live: ended, stolen or disposed (`stats.live`, #246). */
function release(src: AudioScheduledSourceNode | null) {
  if (!src?.onended) return
  src.onended = null
  stats.live--
}

function onSourceEnded(this: AudioScheduledSourceNode) {
  release(this)
}

function createVoice(ctx: BaseAudioContext, out: AudioNode, verbIn: AudioNode): Voice {
  const gain = ctx.createGain()
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.Q.value = 0.5
  const pan = upmixPanner(ctx)
  const send = ctx.createGain()
  send.gain.value = 0
  gain.connect(lp).connect(pan).connect(out)
  lp.connect(send).connect(verbIn)
  return { gain, lp, pan, send, src: null, prio: 0, startedAt: 0, endsAt: 0 }
}

const UI_VOICES = 2
const VOICE_NODES = 4
const ROOM_NODES = 3
const BUS_NODES = 2 + 2 * ROOM_NODES
const WIND_NODES = 7
const ROAR_NODES = 11
const nodesOf = (g: Graph) => BUS_NODES + WIND_NODES + (g.roar ? ROAR_NODES : 0) + VOICE_NODES * (g.voices.length + g.uiVoices.length + g.bed.length + 1)

interface Room {
  verb: ConvolverNode
  tone: BiquadFilterNode
  ret: GainNode
}

/** The biome's convolver → tone → return into `out`. */
function createRoom(ctx: BaseAudioContext, ir: AudioBuffer, room: BiomeReverb, out: AudioNode): Room {
  const verb = ctx.createConvolver()
  verb.buffer = ir
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.frequency.value = room.toneHz
  const ret = ctx.createGain()
  ret.gain.value = room.level
  verb.connect(tone).connect(ret).connect(out)
  return { verb, tone, ret }
}

/** Rebuilt when the context or channel changes (an offline render) or the installed bank's biome does: the room comes with the bank (#246). */
function ensureGraph(): Graph {
  const ctx = audioContext()
  const biome = bankSpec?.biome ?? 'themePark'
  if (graph && graph.ctx === ctx && graph.channel === arcadeChannel && graph.biome === biome) return graph
  disposeGraph()
  const room = BIOME_REVERB[biome]
  const out = ctx.createGain()
  out.connect(arcadeChannel)
  const uiOut = ctx.createGain()
  uiOut.connect(arcadeUiChannel)
  const ir = roomBuffer(ctx, room, biome)
  const gameRoom = createRoom(ctx, ir, room, out)
  const uiRoom = createRoom(ctx, ir, room, uiOut)
  const voices: Voice[] = []
  for (let i = 0; i < VOICE_BUDGET; i++) voices.push(createVoice(ctx, out, gameRoom.verb))
  const uiVoices: Voice[] = []
  for (let i = 0; i < UI_VOICES; i++) uiVoices.push(createVoice(ctx, uiOut, uiRoom.verb))
  graph = {
    ctx, channel: arcadeChannel, biome, out, uiOut, room: gameRoom, voices, uiVoices, uiRoom,
    lift: createVoice(ctx, out, gameRoom.verb), bed: [createVoice(ctx, out, gameRoom.verb), createVoice(ctx, out, gameRoom.verb)],
    ...createWind(ctx, out),
    roar: ROAR_BIOMES.includes(biome) ? createRoar(ctx, out) : null,
  }
  graphNodes += nodesOf(graph)
  return graph
}

/** The biome's impulse response, the same every time it is built. */
function roomBuffer(ctx: BaseAudioContext, room: BiomeReverb, biome: BiomeType): AudioBuffer {
  const channels = roomImpulse(room, ctx.sampleRate, createRng(hashString(`room:${biome}`)))
  const buffer = ctx.createBuffer(2, channels[0].length, ctx.sampleRate)
  channels.forEach((data, ch) => buffer.copyToChannel(data, ch))
  return buffer
}

const WIND_LOOP_S = 2

function createWind(ctx: BaseAudioContext, out: AudioNode) {
  const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * WIND_LOOP_S), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  const rng = createRng(hashString('wind'))
  for (let i = 0; i < data.length; i++) data[i] = rng() * 2 - 1
  const windAmp = ctx.createGain()
  windAmp.gain.value = 0
  const windBand = ctx.createBiquadFilter()
  windBand.type = 'bandpass'
  windBand.frequency.value = WIND.minHz
  windBand.Q.value = WIND.q
  const windSrc = ctx.createBufferSource()
  windSrc.buffer = buffer
  windSrc.loop = true
  windSrc.connect(windBand).connect(windAmp).connect(out)
  const rumbleAmp = ctx.createGain()
  rumbleAmp.gain.value = 0
  const rumbleBand = ctx.createBiquadFilter()
  rumbleBand.type = 'bandpass'
  rumbleBand.frequency.value = RUMBLE.minHz
  rumbleBand.Q.value = RUMBLE.q
  windSrc.connect(rumbleBand).connect(rumbleAmp).connect(out)
  const rainAmp = ctx.createGain()
  rainAmp.gain.value = 0
  const rainBand = ctx.createBiquadFilter()
  rainBand.type = 'bandpass'
  rainBand.frequency.value = RAIN.hz
  rainBand.Q.value = RAIN.q
  windSrc.connect(rainBand).connect(rainAmp).connect(out)
  windSrc.start()
  windRamp.speed = 0
  windRamp.at = -Infinity
  rainRamp.speed = 0
  rainRamp.at = -Infinity
  onRails = true
  return { windSrc, windBand, windAmp, rumbleBand, rumbleAmp, rainBand, rainAmp }
}

const windRamp: WindRamp = { speed: 0, at: -Infinity }
/** The rain's last level, on the wind's throttle. */
const rainRamp: WindRamp = { speed: 0, at: -Infinity }

/** Not a multiple of the wind's loop, nor of the LFOs' periods: no repeat lines up with another. */
const ROAR_LOOP_S = 4.7

/** A loop of brown noise, its drift tilted out so the end meets the start (no click at the seam), zero-mean, peak 1. */
function roarBuffer(ctx: BaseAudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * ROAR_LOOP_S), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  const rng = createRng(hashString('maelstrom'))
  let b = 0
  for (let i = 0; i < data.length; i++) {
    b = (b + 0.02 * (rng() * 2 - 1)) / 1.02
    data[i] = b
  }
  const last = data.length - 1
  const tilt = data[last] - data[0]
  let mean = 0
  for (let i = 0; i <= last; i++) {
    data[i] -= (tilt * i) / last
    mean += data[i] / data.length
  }
  let peak = 0
  for (let i = 0; i <= last; i++) {
    data[i] -= mean
    peak = Math.max(peak, Math.abs(data[i]))
  }
  for (let i = 0; i <= last; i++) data[i] /= peak
  return buffer
}

function createRoar(ctx: BaseAudioContext, out: AudioNode): Roar {
  const src = ctx.createBufferSource()
  src.buffer = roarBuffer(ctx)
  src.loop = true
  const body = ctx.createBiquadFilter()
  body.type = 'lowpass'
  body.frequency.value = ROAR.bodyMinHz
  body.Q.value = 0.7
  const wash = ctx.createBiquadFilter()
  wash.type = 'bandpass'
  wash.frequency.value = ROAR.washHz
  wash.Q.value = ROAR.washQ
  const washGain = ctx.createGain()
  washGain.gain.value = ROAR.washShare
  const churn = ctx.createGain()
  const amp = ctx.createGain()
  amp.gain.value = 0
  const pan = upmixPanner(ctx)
  src.connect(body).connect(churn)
  src.connect(wash).connect(washGain).connect(churn)
  churn.connect(amp).connect(pan).connect(out)
  const churnLfo = ctx.createOscillator()
  churnLfo.frequency.value = ROAR.churnHz
  const churnDepth = ctx.createGain()
  churnDepth.gain.value = ROAR.churnDepth
  churnLfo.connect(churnDepth).connect(churn.gain)
  const swirlLfo = ctx.createOscillator()
  swirlLfo.frequency.value = ROAR.swirlHz
  const swirlDepth = ctx.createGain()
  swirlDepth.gain.value = ROAR.swirlDepthHz
  swirlLfo.connect(swirlDepth).connect(body.frequency)
  for (const s of [src, churnLfo, swirlLfo]) s.start()
  roarAim.level = roarAim.pan = 0
  roarAim.at = -Infinity
  return { src, body, wash, washGain, churn, churnLfo, churnDepth, swirlLfo, swirlDepth, amp, pan }
}

const roarAim: RoarAim = { level: 0, pan: 0, at: -Infinity }

function setMaelstrom(level: number, pan: number) {
  const roar = graph?.roar
  if (!roar) return
  try {
    const t = clock()
    if (!roarUpdateDue(level, pan, t, roarAim)) return
    roar.amp.gain.setTargetAtTime(roarGain(level), t, ROAR.smoothS)
    roar.body.frequency.setTargetAtTime(roarHz(level), t, ROAR.smoothS)
    roar.pan.pan.setTargetAtTime(Math.max(-ROAR.panWidth, Math.min(ROAR.panWidth, pan)), t, ROAR.smoothS)
  } catch (e) {
    dropSound('maelstrom', e)
  }
}

function setRain(level: number) {
  if (!graph) return
  try {
    const t = clock()
    if (!windUpdateDue(level, t, rainRamp)) return
    graph.rainAmp.gain.setTargetAtTime(level * RAIN.maxGain, t, RAIN.smoothS)
  } catch (e) {
    dropSound('rain', e)
  }
}
let onRails = true

function setWind(speed: number, rails = true) {
  if (!graph) return
  try {
    const t = clock()
    const railsChanged = rails !== onRails
    onRails = rails
    if (!windUpdateDue(speed, t, windRamp) && !railsChanged) return
    graph.windBand.frequency.setTargetAtTime(windHz(speed), t, WIND.smoothS)
    graph.windAmp.gain.setTargetAtTime(windGain(speed), t, WIND.smoothS)
    graph.rumbleBand.frequency.setTargetAtTime(rumbleHz(speed), t, WIND.smoothS)
    graph.rumbleAmp.gain.setTargetAtTime(rails ? rumbleGain(speed) : 0, t, WIND.smoothS)
  } catch (e) {
    dropSound('wind', e)
  }
}

/** Audio time of the last clank scheduled; -Infinity while the chain is off. */
let lastClank = -Infinity
let clankVariant = 0

function setChain(rate: number) {
  if (!(rate > 0) || !graph) {
    lastClank = -Infinity
    return
  }
  const now = clock()
  for (let at = nextClankAt(lastClank, now, rate); at <= now + CHAIN.leadS; at = nextClankAt(lastClank, now, rate)) {
    clankVariant ^= 1
    play('rideChain', at, clankVariant, 0.97 + Math.random() * 0.06)
    lastClank = at
  }
}

const bed: AmbienceState = { on: false, frenzy: false, bossUntil: -Infinity }
/** The bed's gain last aimed at; -1 while it isn't playing. */
let bedAimed = -1
/** The playing bed's world's levels and schedule, from the bank that baked it. */
let bedSpec: AmbienceSpec | undefined
/** The bed's fades' time constant: a fade of `fadeS` is three of them. */
const BED_TAU = AMBIENCE_DUCK.fadeS / 3
const detail: AmbienceDetail = { at: Infinity, variant: 0, rate: 1, x: 0, z: 0 }
const detailPlace: Placement = { pan: 0, cutoffHz: 20000, wet: 1 }
let detailRng = createRng(1)

/** False until the level's bank has its bed: `ambience` asks again next frame. */
function startBed(g: Graph): boolean {
  const buffer = bank?.get('ambience')?.[0]
  const spec = bankSpec?.ambience?.spec
  if (!buffer || !spec) return false
  const t = clock()
  bedSpec = spec
  for (let i = 0; i < g.bed.length; i++) {
    const v = g.bed[i]
    // A Retry inside the old bed's fade would otherwise start a second loop on the same voice gain.
    v.src?.stop()
    v.src?.disconnect()
    const src = g.ctx.createBufferSource()
    src.buffer = buffer
    src.loop = true
    src.connect(v.gain)
    v.gain.gain.setValueAtTime(0, t)
    v.pan.pan.setValueAtTime(i ? spec.width : -spec.width, t)
    v.lp.frequency.setValueAtTime(20000, t)
    v.send.gain.setValueAtTime(ARCADE_SOUNDS.ambience.send, t)
    src.start(t, (i * buffer.duration) / 2)
    v.src = src
  }
  bedAimed = 0
  detailRng = createRng(hashString(`ambience:${g.biome}`))
  nextAmbienceDetail(spec, t, detailRng, detail)
  return true
}

function stopBed(g: Graph) {
  const t = clock()
  for (let i = 0; i < g.bed.length; i++) {
    const v = g.bed[i]
    if (!v.src) continue
    v.gain.gain.cancelScheduledValues(t)
    v.gain.gain.setTargetAtTime(0, t, BED_TAU)
    v.src.stop(t + AMBIENCE_DUCK.fadeS * 3)
  }
  bedAimed = -1
}

/** Every frame of a level (`LevelAudio`): starts the bed once the bank has it, aims its level and places the next detail. */
function setAmbience(on: boolean) {
  bed.on = on
  const g = graph
  if (!g || (!on && bedAimed < 0)) return
  try {
    if (!on) {
      stopBed(g)
      return
    }
    if (bedAimed < 0 && !startBed(g)) return
    const spec = bedSpec!
    const t = clock()
    const gain = ambienceGain(spec, bed, t)
    if (gain !== bedAimed) {
      for (const v of g.bed) v.gain.gain.setTargetAtTime(gain, t, BED_TAU)
      bedAimed = gain
    }
    if (t < detail.at) return
    // A ducked bed skips its details rather than queue them.
    if (!bed.frenzy && t >= bed.bossUntil) {
      // Placed around the rider at a typical 16:9 screen's half-width (`spatial`'s tan of half the horizontal fov, 1): details have no camera.
      play('ambience.detail', 0, detail.variant, detail.rate, spec.detailDb ?? 0, spatial(detail.x, detail.z, 1, detailPlace))
    }
    nextAmbienceDetail(spec, t, detailRng, detail)
  } catch (e) {
    dropSound('ambience', e)
  }
}

function duckBedForBoss() {
  if (isAudioReady()) bed.bossUntil = clock() + AMBIENCE_DUCK.bossHoldS
}

/** Fades out what still rings (a launch blip under a biome swap) instead of cutting it, then disconnects; another or a finished context's graph goes at once. */
function disposeGraph() {
  const g = graph
  if (!g) return
  graph = null
  liftOn = false
  bed.frenzy = false
  bedAimed = -1
  lastClank = -Infinity
  const fade = g.ctx === audioContext() && g.ctx.state !== 'closed'
  const t = fade ? clock() : 0
  const end = t + 2 * STEAL_FADE_S
  const voices = [...g.voices, ...g.uiVoices, g.lift, ...g.bed]
  for (const v of voices) {
    release(v.src)
    try {
      v.src?.stop(end)
    } catch {
      /* never started or already stopped */
    }
  }
  const disconnect = () => {
    for (const v of voices) for (const n of [v.src, v.gain, v.lp, v.pan, v.send]) n?.disconnect()
    for (const r of [g.room, g.uiRoom]) for (const n of [r.verb, r.tone, r.ret]) n.disconnect()
    for (const n of [g.windSrc, g.windBand, g.windAmp, g.rumbleBand, g.rumbleAmp, g.rainBand, g.rainAmp, g.out, g.uiOut]) n.disconnect()
    if (g.roar) for (const n of Object.values(g.roar)) n.disconnect()
    graphNodes -= nodesOf(g)
  }
  const roarSources = g.roar ? [g.roar.src, g.roar.churnLfo, g.roar.swirlLfo] : []
  if (fade) {
    for (const out of [g.out, g.uiOut]) out.gain.setTargetAtTime(0, t, STEAL_FADE_S / 3)
    for (const s of roarSources) s.stop(end)
    g.windSrc.onended = disconnect
    g.windSrc.stop(end)
  } else {
    for (const s of [...roarSources, g.windSrc]) s.stop()
    disconnect()
  }
}

/** `ambience`: the level's world's drawing (#1446), from its chunk (`World.ambience`): only that world downloads it. */
function bakeSpec(scoreId: string, levelBiome: BiomeType, level: string | null, ambience?: WorldAmbienceDraw): BakeSpec {
  const id = scoreIdFor(scoreId)
  const song = compile(SCORES[id])
  const section = barSection(song)!
  const config = level ? getLevelConfig(level) : undefined
  return {
    key: SCORE_KEYS[id],
    beats: section.beats,
    beatS: section.barDur / section.beats,
    biome: levelBiome,
    boss: !!config?.boss,
    fireworks: FIREWORK_BIOMES.includes(levelBiome),
    barker: !!config?.barkerCall,
    ambience: config && ambience ? ambience(AMBIENCE_KIT) : null,
    shelfBreak: !!config?.mechanics?.shelfBreak,
    overflow: !!config?.mechanics?.overflow,
    duneSlip: !!config?.enemies.some((w) => w.slip),
  }
}

/** `score:biome`, plus `:amb` for a level's bank baked with its world's ambience: a bank without it never satisfies a request for it. */
const bankKeyOf = (level: string | null, levelBiome: BiomeType, ambience?: WorldAmbienceDraw) =>
  `${scoreIdOf(level)}:${levelBiome}${level && ambience ? ':amb' : ''}`

const scoreIdOf = (level: string | null) => (level && SCORES[level] ? level : 'title')

function install(key: string, spec: BakeSpec, baked: Bank) {
  bank = baked
  bankKey = key
  bankSpec = spec
  if (isAudioReady()) ensureGraph()
}

/** Offline renders (`npm run audio:render -- --launch`): bakes a level's bank now, to land at a scripted moment of the render. */
export async function prebake(level: string, levelBiome: BiomeType, ambience?: WorldAmbienceDraw): Promise<() => void> {
  const key = bankKeyOf(level, levelBiome, ambience)
  const spec = bakeSpec(scoreIdOf(level), levelBiome, level, ambience)
  const baked = await bakeBank(spec, BAKE_RATE, hashString(key))
  return () => {
    wanted = key
    install(key, spec, baked)
  }
}

/** A bake installs only if it is still the one `wanted`: a menu's and a level's prepare can overlap. */
function prepare(level: string | null, levelBiome: BiomeType, ambience?: WorldAmbienceDraw): Promise<void> {
  const key = bankKeyOf(level, levelBiome, ambience)
  wanted = key
  if (bank && bankKey === key) {
    if (isAudioReady()) ensureGraph()
    return Promise.resolve()
  }
  if (baking?.key === key) return baking.promise
  const spec = bakeSpec(scoreIdOf(level), levelBiome, level, ambience)
  const promise = bakeBank(spec, isAudioReady() ? audioContext().sampleRate : BAKE_RATE, hashString(key))
    .then((baked) => {
      if (wanted === key) install(key, spec, baked)
    })
    .finally(() => {
      if (baking?.key === key) baking = null
    })
  baking = { key, promise }
  return promise
}

const NO_PLACE: Placement = { pan: 0, cutoffHz: 20000, wet: 1 }

/** Null before audio unlocks or the bank is baked, or when every voice plays something more important. */
function play(id: ArcadeSoundId, at = 0, variant = 0, rate = 1, db = 0, place: Placement | null = null, loopOffset = -1): Voice | null {
  const buffer = bank?.get(id)?.[variant]
  if (!buffer || !isAudioReady()) return null
  try {
    const g = ensureGraph()
    const now = clock()
    const def = ARCADE_SOUNDS[id]
    const loop = loopOffset >= 0
    const ui = def.bus === 'ui'
    let t = Math.max(at, now)
    let v: Voice
    if (loop) v = g.lift
    else {
      const pool = ui ? g.uiVoices : g.voices
      const i = pickVoice(pool, def.prio, t)
      if (i < 0) {
        if (!ui) stats.rejected++
        return null
      }
      v = pool[i]
    }
    release(v.src)
    if (v.src && v.endsAt > t) {
      if (!loop && !ui) stats.stolen++
      v.gain.gain.cancelScheduledValues(t)
      v.gain.gain.setTargetAtTime(0, t, STEAL_FADE_S / 3)
      t += STEAL_FADE_S
      v.src.stop(t)
    }
    const p = place ?? NO_PLACE
    v.gain.gain.setValueAtTime(Math.pow(10, (def.db + db) / 20) * (place ? panGain(p.pan) : 1), t)
    v.lp.frequency.setValueAtTime(p.cutoffHz, t)
    v.pan.pan.setValueAtTime(p.pan, t)
    v.send.gain.setValueAtTime(placedSend(def.send, p.wet), t)
    const src = g.ctx.createBufferSource()
    src.buffer = buffer
    src.playbackRate.value = rate
    src.connect(v.gain)
    if (loop) {
      src.loop = true
      src.start(t, loopOffset % buffer.duration)
    } else src.start(t)
    v.src = src
    v.prio = def.prio
    v.startedAt = t
    v.endsAt = loop ? Infinity : t + buffer.duration / rate
    if (ui) stats.ui++
    else if (!loop) {
      src.onended = onSourceEnded
      stats.played++
      stats.peak = Math.max(stats.peak, ++stats.live)
    }
    return v
  } catch (e) {
    dropSound(id, e)
    return null
  }
}

const beat = { t: 0, beatInBar: 0 }

/** Null with no score playing: the cue plays at once. */
function onBeat(): typeof beat | null {
  const grid = scrimPlayer()?.musicGrid()
  if (!grid) return null
  return nextBeat(clock(), grid.origin, grid.beatS, grid.beats, BEAT_LEAD_S, beat)
}

function playOnBeat(id: ArcadeSoundId, place: Placement | null = null) {
  play(id, onBeat()?.t ?? 0, 0, 1, 0, place)
}

function setLift(on: boolean) {
  if (on === liftOn) return
  if (on && !bank?.get('frenzyLift')) return
  liftOn = on
  bed.frenzy = on
  try {
    if (on) {
      // Starts on a beat, at that beat's place in the one-bar loop, so it stays on the score's bar.
      const b = onBeat()
      const v = play('frenzyLift', b?.t ?? 0, 0, 1, 0, null, b && bankSpec ? b.beatInBar * bankSpec.beatS : 0)
      if (!v) return
      const level = v.gain.gain
      const t = v.startedAt
      level.setValueAtTime(0, t)
      level.setTargetAtTime(Math.pow(10, ARCADE_SOUNDS.frenzyLift.db / 20), t, LIFT_FADE_S)
    } else if (graph?.lift.src) {
      const { lift } = graph
      const t = clock()
      lift.gain.gain.cancelScheduledValues(t)
      lift.gain.gain.setTargetAtTime(0, t, LIFT_FADE_S)
      lift.src!.stop(t + LIFT_FADE_S * 8)
      lift.src = null
      lift.endsAt = 0
    }
  } catch (e) {
    dropSound('frenzy lift', e)
  }
}

let killsPlayed = 0

function playKill(body: ArcadeSoundId, combo: number, at: Placement | null) {
  const db = bankSpec ? killKeyTrimDb(bankSpec.key) : 0
  if (play(body, 0, 0, killRate(combo), db, at)) killsPlayed++
  // The combo tier: 0 = the body (1×), 1 = + thump (2×), 2 = + ring (3×), 3 = + payout (5×).
  const tier = comboTierIndex(combo)
  if (tier >= 1) play('kill.thump', 0, 0, 1, db, at)
  if (tier >= 2) play('kill.ring', 0, 0, 1, db, at)
  if (tier >= 3) play('kill.payout', 0, 0, 1, db, at)
}

let fireVariant = 0

const UI_SOUNDS: Record<UiSound, ArcadeSoundId> = { select: 'uiSelect', back: 'uiBack', launch: 'uiLaunch', whoosh: 'uiWhoosh' }

export const arcadeSfx: SfxEngine = {
  prepare,
  fire(auto, weapon = 'blaster') {
    const db = auto ? AUTO_FIRE_DB : 0
    if (weapon !== 'blaster') {
      play(`fire.${weapon}`, 0, 0, 0.96 + Math.random() * 0.08, db, null)
      return
    }
    fireVariant = (fireVariant + 1) % 2
    play('fire', 0, fireVariant, 0.96 + Math.random() * 0.08, db, null)
  },
  pickup: () => void play('pickup'),
  hit: (combo, at) => void play('hit', 0, 0, hitRate(combo) * (0.97 + Math.random() * 0.06), 0, at),
  kill: (combo, sound, at) => playKill(`kill.${sound}`, combo, at),
  bossPart: (combo, partId, at) => {
    if (partId.startsWith('balloon')) play('goldenBalloon', 0, 0, 1, 0, at)
    else playKill('kill.crunch', combo, at)
  },
  comboBreak: () => void play('comboBreak'),
  penalty: (at) => void play('penalty', 0, 0, 1, 0, at),
  frenzy: () => playOnBeat('frenzy'),
  frenzyLift: setLift,
  waveIncoming: () => playOnBeat('waveTell'),
  bossArrival: (at) => {
    duckBedForBoss()
    playOnBeat('bossArrival', at)
  },
  bossHit: (hpFraction, at) => void play('bossHit', 0, 0, bossHitRate(hpFraction), 0, at),
  bossDefeat: (at) => {
    duckBedForBoss()
    play('bossDefeat', 0, 0, 1, 0, at)
  },
  fireworkWhistle(flightS, timeScale) {
    const s = fireworkWhistleS(flightS, timeScale)
    let v = 0
    for (let i = 1; i < WHISTLE_LENGTHS_S.length; i++) if (Math.abs(WHISTLE_LENGTHS_S[i] - s) < Math.abs(WHISTLE_LENGTHS_S[v] - s)) v = i
    play('fireworkWhistle', 0, v, WHISTLE_LENGTHS_S[v] / s)
  },
  fireworkPop: () => void play('fireworkPop'),
  shutter: () => void play('shutter'),
  starChime: (index) => void play(index <= 0 ? 'star1' : index === 1 ? 'star2' : 'star3'),
  ui: (sound) => void play(UI_SOUNDS[sound]),
  countdown: (go) => void play(go ? 'countGo' : 'countReady'),
  wind: setWind,
  chain: setChain,
  ambience: setAmbience,
  maelstrom: setMaelstrom,
  rideLaunch: () => void play('rideLaunch'),
  trackSwitch: () => void play('trackSwitch'),
  duneSlip: (at) => void play('duneSlip', 0, 0, 1, 0, at),
  striker: (puck, at) => void play('strikerThunk', 0, 0, strikerRate(puck), 0, at),
  bell: (at) => void play('bellClang', 0, 0, 1, 0, at),
  whaleSong: (at) => void play('whaleSong', 0, 0, 1, 0, at),
  whaleRam: (at) => void play('whaleRam', 0, 0, 1, 0, at),
  ropeBite: (at) => void play('ropeBite', 0, 0, 1, 0, at),
  cheer: (at) => void play('cheer', 0, 0, 1, 0, at),
  fireBell: () => void play('fireBell'),
  rain: setRain,
  barkerCall: () => void play('barkerBell'),
  templeHorn: (at) => void play('templeHorn', 0, 0, 1, 0, at),
  cloudTear: () => void play('cloudTear'),
  echoPing: () => void play('echoPing'),
  geodeHum: (at) => void play('geodeHum', 0, 0, 1, 0, at),
  geodeSing: (at) => void play('geodeSing', 0, 0, 1, 0, at),
  iceBreak: (at) => void play('iceBreak', 0, 0, 1, 0, at),
  rogueWave: () => void play('rogueWave'),
  overflowRumble: () => void play('overflowRumble'),
  jellyCharge: (charge: number) => void play('jellyCharge', 0, charge > 1 ? 1 : 0),
  jellyPop: () => void play('jellyPop'),
  nodeCount: () => graphNodes,
  killsPlayed: () => killsPlayed,
  voices: () => stats,
  dispose(level) {
    setLift(false)
    setAmbience(false)
    bed.bossUntil = -Infinity
    // A menu may already have asked for its own sounds: leave those alone, but silence the ride wind.
    if (level !== undefined && !wanted?.startsWith(`${scoreIdOf(level)}:`)) {
      setWind(0)
      setChain(0)
      setMaelstrom(0, 0)
      return
    }
    wanted = null
    disposeGraph()
    bank = null
    bankKey = null
    bankSpec = null
    baking = null
  },
}

/** e2e, before a burst. */
export function resetVoiceStats(): void {
  stats.peak = stats.live
  stats.played = stats.stolen = stats.rejected = 0
}
