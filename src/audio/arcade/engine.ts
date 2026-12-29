/** Arcade SFX: baked one-shots, each a fresh buffer source on a fixed, priority-stolen voice pool (decision 2026-10-31-217). */
import type { RideVariant } from '@/types/game'
import type { BiomeType } from '@/types/level'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { createRng, hashString } from '@/utils/rng'
import { comboTierIndex } from '@/combat/comboTiers'
import { arcadeChannel, arcadeUiChannel, audioContext, audioNow as clock, dipMusic, isAudioReady } from '../AudioEngine'
import { scrimPlayer } from '../musicEngine'
import { dropSound } from '../soundGuard'
import { barSection, compile } from '../scrim/score'
import { upmixPanner } from '../scrim/synth'
import { SCORES, scoreIdFor } from '../scores'
import { daySlot, scoreSlot } from '../scores/scoreSlot'
import {
  ARCADE_SOUNDS, AUTO_FIRE_DB, BLAST, MISS, BIOME_REVERB, FIREWORK_BIOMES, STEAL_FADE_S, VOICE_BUDGET, WHISTLE_LENGTHS_S, SCORE_KEYS,
  blastImpactAt, CHAIN, RAIN, ROAR, ROAR_BIOMES, RUMBLE, WIND, bossHitRate, strikerRate, fireworkWhistleS, hitRate, killKeyTrimDb, killRate, nextBeat, nextClankAt, panGain, pickVoice, placedSend, roomImpulse,
  roarGain, roarHz, roarLevel, roarUpdateDue, rumbleGain, rumbleHz, windGain, windHz, windUpdateDue,
  type ArcadeSoundId, type BiomeReverb, type RoarAim, type VoiceState, type WindRamp,
} from '../sfxDesign'
import { AMBIENCE_DUCK, ambienceGain, nextAmbienceDetail, type AmbienceDetail, type AmbienceSpec, type AmbienceState } from '../ambience'
import type { Placement, SfxEngine, TowCue, UiSound, VoiceStats } from '../sfx'
import { AMBIENCE_KIT, type WorldAmbienceDraw } from './ambience'
import { bakeBank, type Bank } from './bake'
import { spatial } from '../spatial'
import { isOpeningSound, isUiSound, type BakeSpec } from './recipes'

/** Its loader (`musicEngine.ts` / `sfx.ts`) waits on it: `?theme=` options are lazy chunks of their own. */
export { themesReady } from '../scores'
/** For the offline render (`testing/audioRender.ts`): imported there, `sfxDesign.ts` would split out of this chunk into one of its own. */
export { FIREWORK_BIOMES, KILL_SOUNDS } from '../sfxDesign'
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
  /** The tow cable's strain (#1891): a loop on its own voice, never stolen. */
  strain: Voice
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

/**
 * Brown noise (the wind's loop, integrated) → high-pass floor → low-pass body + band-passed wash → churn (swelled by one LFO)
 * → gain → kill duck → pan; another LFO sweeps the body. `setMaelstrom` aims `body`, `amp` and `pan`, each kill dips `duck`;
 * `sources` stop and `nodes` (all of them) disconnect with the graph.
 */
interface Roar {
  body: BiquadFilterNode
  amp: GainNode
  duck: GainNode
  pan: StereoPannerNode
  sources: AudioScheduledSourceNode[]
  nodes: AudioNode[]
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
/** `opening` ends with the bank installed, `whole` with its later sounds in it too. */
let baking: { key: string; opening: Promise<void>; whole: Promise<void> } | null = null
let liftOn = false
let strainOn = false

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
  // Silent until a sound sets its level: at 1, a loop started mid-waveform (the tow's strain) let one sample through at
  // full gain before its first gain event, a −2.5 dBFS click (#1962).
  const gain = new GainNode(ctx, { gain: 0 })
  const lp = new BiquadFilterNode(ctx, { type: 'lowpass', Q: 0.5 })
  const pan = upmixPanner(ctx)
  const send = new GainNode(ctx, { gain: 0 })
  gain.connect(lp).connect(pan).connect(out)
  lp.connect(send).connect(verbIn)
  return { gain, lp, pan, send, src: null, prio: 0, startedAt: 0, endsAt: 0 }
}

const UI_VOICES = 2
const VOICE_NODES = 4
const ROOM_NODES = 3
const BUS_NODES = 2 + 2 * ROOM_NODES
const WIND_NODES = 7
const nodesOf = (g: Graph) => BUS_NODES + WIND_NODES + (g.roar?.nodes.length ?? 0) + VOICE_NODES * (g.voices.length + g.uiVoices.length + g.bed.length + 2)

interface Room {
  verb: ConvolverNode
  tone: BiquadFilterNode
  ret: GainNode
}

/** The biome's convolver → tone → return into `out`. */
function createRoom(ctx: BaseAudioContext, ir: AudioBuffer, room: BiomeReverb, out: AudioNode): Room {
  const verb = new ConvolverNode(ctx, { buffer: ir })
  const tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: room.toneHz })
  const ret = new GainNode(ctx, { gain: room.level })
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
  const wind = createWind(ctx, out)
  graph = {
    ctx, channel: arcadeChannel, biome, out, uiOut, room: gameRoom, voices, uiVoices, uiRoom,
    lift: createVoice(ctx, out, gameRoom.verb), strain: createVoice(ctx, out, gameRoom.verb), bed: [createVoice(ctx, out, gameRoom.verb), createVoice(ctx, out, gameRoom.verb)],
    ...wind,
    roar: ROAR_BIOMES.includes(biome) ? createRoar(ctx, wind.windSrc, out) : null,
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
  const windAmp = new GainNode(ctx, { gain: 0 })
  const windBand = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: WIND.minHz, Q: WIND.q })
  const windSrc = new AudioBufferSourceNode(ctx, { buffer, loop: true })
  windSrc.connect(windBand).connect(windAmp).connect(out)
  const rumbleAmp = new GainNode(ctx, { gain: 0 })
  const rumbleBand = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: RUMBLE.minHz, Q: RUMBLE.q })
  windSrc.connect(rumbleBand).connect(rumbleAmp).connect(out)
  const rainAmp = new GainNode(ctx, { gain: 0 })
  const rainBand = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: RAIN.hz, Q: RAIN.q })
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

/**
 * The roar's brown noise: the wind's white loop through the leaky integrator `b = (b + 0.02·x) / 1.02` (a one-pole
 * low-pass near 150 Hz, -6 dB an octave above it), times `ROAR_BROWN_GAIN`, which brings its peak to about 1.
 */
const ROAR_BROWN_GAIN = 4

function createRoar(ctx: BaseAudioContext, noise: AudioNode, out: AudioNode): Roar {
  const brown = new IIRFilterNode(ctx, { feedforward: [(ROAR_BROWN_GAIN * 0.02) / 1.02], feedback: [1, -1 / 1.02] })
  // Brown noise is loudest at DC: the floor keeps the roar off the sub below 30 Hz, as the rumble is.
  const floor = new BiquadFilterNode(ctx, { type: 'highpass', frequency: ROAR.floorHz, Q: 0.7 })
  noise.connect(brown).connect(floor)
  const body = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: ROAR.bodyMinHz, Q: 0.7 })
  const wash = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: ROAR.washHz, Q: ROAR.washQ })
  const washGain = new GainNode(ctx, { gain: ROAR.washShare })
  const churn = new GainNode(ctx)
  const amp = new GainNode(ctx, { gain: 0 })
  const duck = new GainNode(ctx)
  const pan = upmixPanner(ctx)
  floor.connect(body).connect(churn)
  floor.connect(wash).connect(washGain).connect(churn)
  churn.connect(amp).connect(duck).connect(pan).connect(out)
  const churnLfo = new OscillatorNode(ctx, { frequency: ROAR.churnHz })
  const churnDepth = new GainNode(ctx, { gain: ROAR.churnDepth })
  churnLfo.connect(churnDepth).connect(churn.gain)
  const swirlLfo = new OscillatorNode(ctx, { frequency: ROAR.swirlHz })
  const swirlDepth = new GainNode(ctx, { gain: ROAR.swirlDepthHz })
  swirlLfo.connect(swirlDepth).connect(body.frequency)
  const sources = [churnLfo, swirlLfo]
  for (const s of sources) s.start()
  roarAim.level = roarAim.pan = 0
  roarAim.at = -Infinity
  return { body, amp, duck, pan, sources, nodes: [...sources, brown, floor, body, wash, washGain, churn, churnDepth, swirlDepth, amp, duck, pan] }
}

const roarAim: RoarAim = { level: 0, pan: 0, at: -Infinity }

function setMaelstrom(open: number, fill: number, distance: number, pan: number) {
  const roar = graph?.roar
  if (!roar) return
  try {
    const t = clock()
    const level = roarLevel(open, fill, distance)
    if (!roarUpdateDue(level, pan, t, roarAim)) return
    roar.amp.gain.setTargetAtTime(roarGain(level), t, ROAR.smoothS)
    roar.body.frequency.setTargetAtTime(roarHz(level), t, ROAR.smoothS)
    roar.pan.pan.setTargetAtTime(Math.max(-ROAR.panWidth, Math.min(ROAR.panWidth, pan)), t, ROAR.smoothS)
  } catch (e) {
    dropSound('maelstrom', e)
  }
}

/** A kill dips the roar (#1968): it is noise across the kill's low and mid, and only the music is ducked otherwise. */
function duckRoarForKill() {
  const roar = graph?.roar
  if (!roar) return
  const t = clock()
  const { gain, attackS, holdS, releaseS } = ROAR.killDuck
  roar.duck.gain.cancelScheduledValues(t).setTargetAtTime(gain, t, attackS).setTargetAtTime(1, t + holdS, releaseS)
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
    const src = new AudioBufferSourceNode(g.ctx, { buffer, loop: true })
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

function duckForBlast() {
  if (!isAudioReady()) return
  dipMusic()
  duckBedForBoss()
  duckRoarForKill()
}

/**
 * The bed's ducks without the sounds that set them (#1978): an offline render's music and bed stems leave out the FRENZY
 * lift, the boss cues and the kills but keep the duck they put on the beds, so each kill is measured against the bed the mix hears.
 */
export const bedDuckOnly = {
  frenzy(on: boolean) {
    bed.frenzy = on
  },
  boss: duckBedForBoss,
  blast: duckForBlast,
  kill: duckRoarForKill,
}

/** Fades out what still rings (a launch blip under a biome swap) instead of cutting it, then disconnects; another or a finished context's graph goes at once. */
function disposeGraph() {
  const g = graph
  if (!g) return
  graph = null
  liftOn = false
  strainOn = false
  bed.frenzy = false
  bedAimed = -1
  lastClank = -Infinity
  const fade = g.ctx === audioContext() && g.ctx.state !== 'closed'
  const t = fade ? clock() : 0
  const end = t + 2 * STEAL_FADE_S
  const voices = [...g.voices, ...g.uiVoices, g.lift, g.strain, ...g.bed]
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
    for (const n of g.roar?.nodes ?? []) n.disconnect()
    graphNodes -= nodesOf(g)
  }
  const roarSources = g.roar?.sources ?? []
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
function bakeSpec(id: string, levelBiome: BiomeType, level: string | null, ambience?: WorldAmbienceDraw): BakeSpec {
  const song = compile(SCORES[id])
  const section = barSection(song)!
  const config = level ? getLevelConfig(level) : undefined
  return {
    key: SCORE_KEYS[daySlot(id)],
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
const bankKeyOf = (id: string, levelBiome: BiomeType, level: string | null, ambience?: WorldAmbienceDraw) =>
  `${id}:${levelBiome}${level && ambience ? ':amb' : ''}`

const scoreIdOf = (level: string | null, variant: RideVariant = 'day') => scoreIdFor(level && SCORES[level] ? scoreSlot(level, variant) : 'title')

function install(key: string, spec: BakeSpec, baked: Bank) {
  bank = baked
  bankKey = key
  bankSpec = spec
  if (isAudioReady()) ensureGraph()
}

const bakeOpening = (key: string, spec: BakeSpec, rate: number) => bakeBank(spec, rate, hashString(key), isOpeningSound)

/** The rest of a level's sounds, added to the `bank` its opening ones are in. */
async function bakeLater(key: string, spec: BakeSpec, rate: number, into: Bank): Promise<void> {
  const later = await bakeBank(spec, rate, hashString(`${key}:later`), (id) => !isOpeningSound(id))
  for (const [id, buffers] of later) into.set(id, buffers)
}

/** Offline renders (`npm run audio:render -- --launch`): bakes a level's bank now, to land at a scripted moment of the render. */
export async function prebake(level: string, levelBiome: BiomeType, ambience?: WorldAmbienceDraw): Promise<() => void> {
  const id = scoreIdOf(level)
  const key = bankKeyOf(id, levelBiome, level, ambience)
  const spec = bakeSpec(id, levelBiome, level, ambience)
  const baked = await bakeOpening(key, spec, BAKE_RATE)
  await bakeLater(key, spec, BAKE_RATE, baked)
  return () => {
    wanted = key
    install(key, spec, baked)
  }
}

/**
 * A level is baked in two parts so the loading screen waits only for the opening one (#2996); `whole` waits for both.
 * A bake installs only if it is still the one `wanted`: a menu's and a level's prepare can overlap.
 */
function prepare(level: string | null, levelBiome: BiomeType, ambience?: WorldAmbienceDraw, variant?: RideVariant, whole = false): Promise<void> {
  const id = scoreIdOf(level, variant)
  const key = bankKeyOf(id, levelBiome, level, ambience)
  wanted = key
  const installed = bank !== null && bankKey === key
  if (installed && isAudioReady()) ensureGraph()
  if (baking?.key === key) return whole ? baking.whole : baking.opening
  if (installed) return Promise.resolve()
  const spec = bakeSpec(id, levelBiome, level, ambience)
  const rate = isAudioReady() ? audioContext().sampleRate : BAKE_RATE
  const first = level === null ? bakeBank(spec, rate, hashString(key), isUiSound) : bakeOpening(key, spec, rate)
  const opening = first.then((baked) => {
    if (wanted === key) install(key, spec, baked)
  })
  const later = async () => {
    await opening
    const baked = await first
    if (level !== null && bank === baked) await bakeLater(key, spec, rate, baked)
  }
  const mine = { key, opening, whole: later().finally(() => {
    if (baking === mine) baking = null
  }) }
  mine.whole.catch((e) => dropSound('sfx later bake', e))
  baking = mine
  return whole ? mine.whole : opening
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
    if (loop) v = id === 'towStrain' ? g.strain : g.lift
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
    const src = new AudioBufferSourceNode(g.ctx, { buffer, playbackRate: rate })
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
function onBeat(leadS = BEAT_LEAD_S): typeof beat | null {
  const grid = scrimPlayer()?.musicGrid()
  if (!grid) return null
  return nextBeat(clock(), grid.origin, grid.beatS, grid.beats, leadS, beat)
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
    } else if (graph) fadeOutLoop(graph.lift)
  } catch (e) {
    dropSound('frenzy lift', e)
  }
}

/** A held loop's voice (the lift's, the strain's) fades out and stops. */
function fadeOutLoop(v: Voice) {
  if (!v.src) return
  const t = clock()
  v.gain.gain.cancelScheduledValues(t)
  v.gain.gain.setTargetAtTime(0, t, LIFT_FADE_S)
  v.src.stop(t + LIFT_FADE_S * 8)
  v.src = null
  v.endsAt = 0
}

/** The tow cable's strain (#1891), every frame of a level: on while the car hangs on the line. */
function setStrain(on: boolean) {
  if (on === strainOn) return
  if (on && !bank?.get('towStrain')) return
  try {
    if (on) {
      const v = play('towStrain', 0, 0, 1, 0, null, 0)
      if (!v) return
      strainOn = true
      v.gain.gain.setValueAtTime(0, v.startedAt)
      v.gain.gain.setTargetAtTime(Math.pow(10, ARCADE_SOUNDS.towStrain.db / 20), v.startedAt, LIFT_FADE_S)
    } else {
      strainOn = false
      if (graph) fadeOutLoop(graph.strain)
    }
  } catch (e) {
    dropSound('tow strain', e)
  }
}

const TOW_SOUNDS: Record<TowCue, [ArcadeSoundId, number]> = {
  grapple: ['towGrapple', 0],
  hatchOpen: ['towHatch', 0],
  hatchShut: ['towHatch', 1],
  setDown: ['towSetDown', 0],
  release: ['towRelease', 0],
  crash: ['blimpCrash', 0],
}

let blastAt = -Infinity
let blastImpacts = 0
let impactAt = 0
const inBlast = () => clock() - blastAt < BLAST.foldS

/** A kill or a boss hit, folded into a Showstopper it lands with (`BLAST`). False when nothing sounds. */
function playImpact(id: ArcadeSoundId, rate: number, db: number, at: Placement | null): boolean {
  if (!inBlast()) return !!play(id, 0, 0, rate, db, at)
  const t = blastImpactAt(blastImpacts++, impactAt, clock())
  if (t < 0) return false
  impactAt = t
  return !!play(id, t, 0, rate, db + BLAST.db, at)
}

let killsPlayed = 0

function playKill(body: ArcadeSoundId, combo: number, at: Placement | null) {
  const db = bankSpec ? killKeyTrimDb(bankSpec.key) : 0
  if (playImpact(body, killRate(combo), db, at)) killsPlayed++
  if (inBlast()) return
  duckRoarForKill()
  // The combo tier: 0 = the body (1×), 1 = + thump (2×), 2 = + ring (3×), 3 = + payout (5×).
  const tier = comboTierIndex(combo)
  if (tier >= 1) play('kill.thump', 0, 0, 1, db, at)
  if (tier >= 2) play('kill.ring', 0, 0, 1, db, at)
  if (tier >= 3) play('kill.payout', 0, 0, 1, db, at)
}

let missAt = -Infinity

let fireVariant = 0

const UI_SOUNDS: Record<UiSound, ArcadeSoundId> = { select: 'uiSelect', back: 'uiBack', launch: 'uiLaunch', whoosh: 'uiWhoosh' }

/** The engine's plain one-shots: `once` at the rider, `placed` where the thing is. */
const once = (id: ArcadeSoundId) => () => void play(id)
const placed = (id: ArcadeSoundId) => (at: Placement | null) => void play(id, 0, 0, 1, 0, at)

export const arcadeSfx: SfxEngine = {
  prepare,
  fire(auto, sound = 'blaster') {
    const db = auto ? AUTO_FIRE_DB : 0
    if (sound !== 'blaster') {
      play(`fire.${sound}`, 0, 0, 0.96 + Math.random() * 0.08, db, null)
      return
    }
    fireVariant = (fireVariant + 1) % 2
    play('fire', 0, fireVariant, 0.96 + Math.random() * 0.08, db, null)
  },
  pickup: once('pickup'),
  prize: once('prize'),
  hit: (combo, at) => void (inBlast() || play('hit', 0, 0, hitRate(combo) * (0.97 + Math.random() * 0.06), 0, at)),
  miss(at) {
    const now = clock()
    // `abs`: an offline render's clock starts again from 0.
    if (inBlast() || Math.abs(now - missAt) < MISS.gapS) return
    if (play('miss', 0, 0, 0.9 + Math.random() * 0.2, 0, at)) missAt = now
  },
  kill: (combo, sound, at) => playKill(`kill.${sound}`, combo, at),
  bossPart: (combo, partId, at) => {
    if (partId.startsWith('balloon')) playImpact('goldenBalloon', 1, 0, at)
    else playKill('kill.crunch', combo, at)
  },
  comboBreak: once('comboBreak'),
  penalty: placed('penalty'),
  frenzy: () => playOnBeat('frenzy'),
  frenzyLift: setLift,
  waveIncoming: () => playOnBeat('waveTell'),
  showstopperLoaded: () => playOnBeat('showstopperLoad'),
  showstopper() {
    if (!play('showstopper')) return
    blastAt = impactAt = clock()
    blastImpacts = 0
    duckForBlast()
    play('showstopperSting', onBeat(BLAST.answerS)?.t ?? blastAt + BLAST.answerS)
  },
  bossArrival: (at) => {
    duckBedForBoss()
    playOnBeat('bossArrival', at)
  },
  bossHit: (hpFraction, at) => void playImpact('bossHit', bossHitRate(hpFraction), 0, at),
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
  fireworkPop: once('fireworkPop'),
  shutter: once('shutter'),
  starChime: (index) => void play(index <= 0 ? 'star1' : index === 1 ? 'star2' : 'star3'),
  ui: (sound) => void play(UI_SOUNDS[sound]),
  countdown: (go) => void play(go ? 'countGo' : 'countReady'),
  wind: setWind,
  chain: setChain,
  ambience: setAmbience,
  maelstrom: setMaelstrom,
  rideLaunch: once('rideLaunch'),
  trackSwitch: once('trackSwitch'),
  duneSlip: placed('duneSlip'),
  striker: (puck, at) => void play('strikerThunk', 0, 0, strikerRate(puck), 0, at),
  bell: placed('bellClang'),
  whaleSong: placed('whaleSong'),
  whaleRam: placed('whaleRam'),
  ropeBite: placed('ropeBite'),
  cheer: placed('cheer'),
  fireBell: once('fireBell'),
  rain: setRain,
  barkerCall: once('barkerBell'),
  templeHorn: placed('templeHorn'),
  cloudTear: once('cloudTear'),
  echoPing: once('echoPing'),
  shiftBell: once('shiftBell'),
  stampPound: once('stampPound'),
  geodeHum: placed('geodeHum'),
  geodeSing: placed('geodeSing'),
  canarySong: placed('canarySong'),
  iceBreak: placed('iceBreak'),
  rogueWave: once('rogueWave'),
  overflowRumble: once('overflowRumble'),
  jellyCharge: (charge: number) => void play('jellyCharge', 0, charge > 1 ? 1 : 0),
  jellyPop: once('jellyPop'),
  tow: (cue, at) => void play(TOW_SOUNDS[cue][0], 0, TOW_SOUNDS[cue][1], 1, 0, at),
  towStrain: setStrain,
  nodeCount: () => graphNodes,
  killsPlayed: () => killsPlayed,
  voices: () => stats,
  dispose(level, variant) {
    setLift(false)
    setStrain(false)
    setAmbience(false)
    bed.bossUntil = -Infinity
    // A menu may already have asked for its own sounds: leave those alone, but silence the ride wind.
    if (level !== undefined && !wanted?.startsWith(`${scoreIdOf(level, variant)}:`)) {
      setWind(0)
      setChain(0)
      setMaelstrom(0, 0, 0, 0)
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
