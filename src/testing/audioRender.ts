/** `npm run audio:render`'s renders of the game's own music and SFX code, and of any score through the score engine. */
import { renderOffline, type OfflineRenderScope } from '@/audio/offlineRender'
import { setMusicDucked, setPauseMix } from '@/audio/AudioEngine'
import { ENEMY_HIT_FLASH_MS } from '@/combat/hitFeedback'
import { loadArcade, silentBut, type Placement, type SfxEngine } from '@/audio/sfx'
import type { KillSound } from '@/audio/sfxDesign'
import type { WorldAmbienceDraw } from '@/audio/arcade/ambience'
import { spatial } from '@/audio/spatial'
import { COMBO_TIERS, FRENZY, TOP_TIER, frenzyTimeScale } from '@/combat/comboTiers'
import { WEAPONS } from '@/combat/weapons/weaponTypes'
import { applyCombatMix, type CombatMixTargets } from '@/audio/combatMix'
import { getLevelConfig } from '@/levels/LevelRegistry'
import type { RideVariant } from '@/types/game'
import type { BiomeType } from '@/types/level'
import { loadLevelScene } from '@/canvas/loadLevelScene'
import { FRENZY_INTENSITY, MAX_INTENSITY } from '@/audio/scrim/layers'
import { lintInstruments } from '@/audio/scrim/lint'
import { barSection, compile, type CompiledSong, type ScoreEvent, type Section } from '@/audio/scrim/score'
import { addSpareInstruments } from '@/audio/scrim/spareInstruments'
import { createCore, createSynth, toolbox, type Bus, type SynthCore, type SynthOptions } from '@/audio/scrim/synth'
import { createRng } from '@/utils/rng'
import { THEME_OPTIONS, loadThemes } from '@/audio/scores'
import { daySlot, scoreSlot } from '@/audio/scores/scoreSlot'

addSpareInstruments()

/** A mix render's music-only stem. */
const silentSfx = silentBut({ prepare: () => Promise.resolve() })

/** `jukebox` is the original mix bus, `game` the one that sits under the SFX. */
type Voicing = 'jukebox' | 'game'

/** The bus a render asks for: the game's, the original's, or (`raw`) a measurement chain with rough K-weighting and no compression. */
function voicingOf({ voicing = 'jukebox', raw = false }: { voicing?: Voicing; raw?: boolean }): SynthOptions {
  if (voicing === 'game' && !raw) return {}
  return {
    ...(voicing !== 'game' && { panner: (ctx: BaseAudioContext) => ctx.createStereoPanner() }),
    route(S: SynthCore, { master, lowShelf, highShelf, comp, limiter, out, dest }: Bus) {
      if (voicing !== 'game') {
        out.gain.value = 1
        limiter.threshold.value = -3
      }
      if (!raw) {
        master.connect(lowShelf).connect(highShelf).connect(comp).connect(limiter).connect(out).connect(dest)
        return []
      }
      const hp = toolbox.F(S, 'highpass', 60, .7), hs = toolbox.F(S, 'highshelf', 1500, .7, 4)
      master.connect(hp).connect(hs).connect(out).connect(dest)
      return [hp, hs]
    },
  }
}

/** Renders a compiled song offline, scheduling in small chunks like the live player (the original's `renderOffline`; here, not in `synth.ts`, so players never download it). */
async function renderScoreOffline(
  song: CompiledSong,
  seconds: number,
  sampleRate = 44100,
  opts: { raw?: boolean; chunk?: number; voicing?: Voicing } = {},
): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate)
  const syn = createSynth(createCore(ctx), ctx.destination, voicingOf(opts))
  const sess = syn.session(song)
  const all: [ScoreEvent, number, Section][] = song.intro.events.map((e) => [e, e.t + 0.05, song.intro.sections[e.s]])
  let off = song.intro.dur
  while (song.loop.dur > 0 && off < seconds) {
    for (const e of song.loop.events) all.push([e, e.t + off + 0.05, song.loop.sections[e.s]])
    off += song.loop.dur
  }
  all.sort((a, b) => a[1] - b[1])
  const chunk = opts.chunk || 0.25
  let idx = 0
  const feed = (until: number) => {
    while (idx < all.length && all[idx][1] < until) {
      if (all[idx][1] < seconds) sess.play(all[idx][0], all[idx][1], all[idx][2])
      idx++
    }
  }
  feed(chunk * 2)
  for (let t = chunk; t < seconds - chunk; t += chunk) {
    const tt = t
    ctx.suspend(tt).then(() => { feed(tt + chunk * 2); ctx.resume() })
  }
  return ctx.startRendering()
}

/** Song times of the loop seams before `until`, the intro's end, and the loop's bar length (offline renders). */
function loopSeams(song: CompiledSong, until: number): { seams: number[]; introS: number; barS: number | null } {
  const { intro, loop } = song
  const seams: number[] = []
  if (loop.dur > 0) for (let t = intro.dur + loop.dur; t < until; t += loop.dur) seams.push(t)
  return { seams, introS: intro.dur, barS: barSection(song)?.barDur ?? null }
}

export type AudioRenderRequest =
  /**
    /**
     * `track`: 'title', a level id, its night take (`level1.night`), a results cut ('results-win' / 'results-lose') or a theme option (`<slot>.<name>`). `layers`: the score's intensity
     * layers 0–7 held from the start, 'ramp' (`LAYER_RAMP`: up through FRENZY, then a lost combo winding down) or 'chain'
     * (`CHAIN_RAMP`: the same from FRENZY through a long chain's milestones).
     * `seam`: start `SEAM_LEAD_S` before the first loop seam instead of at the top.
     */
  | { kind: 'music'; track: string; layers?: number | 'ramp' | 'chain'; seconds?: number; seam?: boolean }
  /**
   * Every arcade SFX (`audio/arcade/`) alone, in its own slot; `kills`: the world's guns and hit, then the kill sounds, which the
   * main sheet leaves out; `tow`: the blimp tow's sounds (#1891), in the order a tow plays them; `cues`: the world's cue set (#1447)
   * alone, each with room to ring out; `gun`: the world's prize gun (#2426) after the guns it stands beside, its held trigger and its ring;
   * `miss`: the world's hit, then a miss (#2657) ahead, left, right and far off, and the rapid gun held on the ground.
   */
  | { kind: 'sfxSheet'; level?: string; kills?: boolean; tow?: boolean; cues?: boolean; gun?: boolean; miss?: boolean }
  /**
   * `stem: 'music'`: the same mix without SFX or wind, to measure the kills against; `'bed'`: the music with the beds
   * a kill must still read over, the ride wind and (level 3) the Maelstrom's roar. `boss`: the boss arrives at
   * `BOSS_MIX.arriveS` and falls `BOSS_MIX.defeatBeforeEndS` before the end, as `LevelAudio` plays them (#598); the
   * section switches are the render's seams. `showstopper`: one is loaded in FRENZY and fired into `BLAST_MIX.kills` enemies (#2367).
   * `gun`: the ring is taken as the trigger goes down, and the world's prize gun fires all through. `night`: a Night Ride's score and cues (#2471).
   * `miss`: the rapid gun is held on the ground all through (#2657). `links`: the chain the kills start from, e.g. 100 to hear them over a long chain's music (#2724).
   */
  | { kind: 'mix'; level: string; seconds?: number; stem?: 'music' | 'bed'; boss?: boolean; showstopper?: boolean; gun?: boolean; night?: boolean; miss?: boolean; links?: number }
  /**
   * Score text through the ported engine alone (`renderScoreOffline`, no game chain): parity with the original page.
   * `chain: 'game'` plays it through the game's music chain instead, exactly like `music`; with `sting`, the score's
   * sting is asked for near the end, as a boss's defeat asks for it, and the loop comes back after it (`withSting`).
   */
  | { kind: 'score'; text: string; seconds?: number; voicing?: Voicing; chain?: 'game'; seam?: boolean; sting?: boolean }
  /** The ride's own sounds (#697): GO's launch whoosh, a crawl, a chain lift, then the drop's wind and rumble up to top speed. */
  | { kind: 'ride'; level: string }
  /** The world's ambience bed and its details alone (#1446), as a run plays them: ducked by a boss cue, then gone with the results. */
  | { kind: 'ambience'; level: string; seconds?: number }
  /** Level select's launch blip for `level`, its bank and room landing under the blip's ring (#246), then the countdown and a kill. */
  | { kind: 'launch'; level: string }
  /**
   * A paused run resuming (#650): the resume Ready / GO under the pause gate, which opens at GO as the run plays again.
   * `unpaused`: the same sounds with no pause, the reference a resume should match (nothing of the countdown's swells in).
   */
  | { kind: 'resume'; level: string; unpaused?: boolean }

export interface AudioRenderResult {
  sampleRate: number
  seconds: number
  /** Interleaved stereo float32, little-endian, base64. */
  pcm: string
  events: { t: number; name: string }[]
  seams: number[]
  bar: { startS: number; barS: number } | null
  /** Moments to check for a click (`clickDb`). */
  clicks?: number[]
}

interface Plan {
  seconds: number
  events: { t: number; name: string }[]
  seams: number[]
  bar: AudioRenderResult['bar']
  clicks?: number[]
  script: (scope: OfflineRenderScope) => void
}

/** A held trigger's cadence: the blaster's, as `useShooting` auto-fires it. */
const AUTOFIRE_S = WEAPONS.blaster.fireIntervalMs / 1000

/** The level has a dune slip (#1364): its sheet and mix play the slip's sound (#1554). */
const hasDuneSlip = (level: string) => !!getLevelConfig(level)?.enemies.some((w) => w.slip)
/** The Theme Park's tow (#1891): its sounds bake for its levels (`recipes.ts`). */
const hasTow = (level: string) => biomeOf(level) === 'themePark'

const variantOf = (mix: { night?: boolean }): RideVariant => (mix.night ? 'night' : 'day')

function biomeOf(level: string): BiomeType {
  const biome = getLevelConfig(level)?.biome
  if (!biome) throw new Error(`unknown level ${level}`)
  return biome
}

type ScrimPlayer = typeof import('@/audio/scrim/player')
/** Loaded by `renderAudio` before a plan. */
let scrim: ScrimPlayer
/** The render in progress's SFX engine. */
let sfx: SfxEngine
/** The rendered level's world ambience: a plan's `prepare` passes it, or its bank key (`:amb`) misses the baked bank and the bed never starts. */
let worldAmbience: WorldAmbienceDraw | undefined

function stopAll() {
  sfx.dispose()
  setMusicDucked(false, true)
  scrim.disposeScores()
  scrim.driveScoresManually(false)
}

/** A `seam` render starts this long before the first loop seam, so the seam lands in its middle. */
const SEAM_LEAD_S = 10

/** Seconds into the loop and the intensity asked for from then: off the beat on purpose, so the render shows the quantising. */
const LAYER_RAMP: [number, number][] = [[0, 0], [3.3, 1], [7.1, 2], [11.7, 3], [19.4, 0]]
/** The same for a long chain (`--layers chain`): FRENZY, then 25, 50 and 100 links, then the chain lost. */
const CHAIN_RAMP: [number, number][] = [[0, FRENZY_INTENSITY], [3.9, 4], [8.6, 5], [13.7, MAX_INTENSITY], [19.2, 0]]

/**
 * Score-engine music from song time `from` at render time 0, ticked (and asked for `intensity(t)`, like `LevelAudio`)
 * every 50 ms of render time, well inside its 0.3 s look-ahead.
 */
function scrimScript(p: ScrimPlayer, id: string, seconds: number, from = 0, intensity?: (t: number) => number) {
  return ({ at }: OfflineRenderScope) => {
    p.driveScoresManually(true)
    p.playScore(id, from)
    for (let t = 0.05; t < seconds; t += 0.05)
      at(t, () => {
        if (intensity) p.setIntensity(intensity(t))
        p.tickScores()
      })
  }
}

function musicPlan(p: ScrimPlayer, track: string, seconds = 30, seam = false, layers?: number | 'ramp' | 'chain'): Plan {
  const ramp = layers === 'ramp' ? LAYER_RAMP : layers === 'chain' ? CHAIN_RAMP : null
  if (seam && ramp) throw new Error(`--layers ${layers} starts at the top: not with --seam`)
  const start = p.SCORE_START_DELAY_S
  const song = p.songFor(track)
  const from = seam ? Math.max(0, song.intro.dur + song.loop.dur - SEAM_LEAD_S) : 0
  const { seams, introS, barS } = loopSeams(song, from + seconds - 0.5 - start)
  // Render time of song time s: start + s - from. A seam render's bar grid starts at its first bar line after `start`.
  const at = (s: number) => start + s - from
  const loopAt = at(introS)
  const firstBar = barS ? loopAt + Math.max(0, Math.ceil((from - introS) / barS)) * barS : 0
  const events = from
    ? [{ t: start, name: `${track} score from ${from.toFixed(2)} s` }]
    : [{ t: start, name: `${track} score` }, { t: loopAt, name: 'loop starts' }]
  let intensity: ((t: number) => number) | undefined
  if (ramp) {
    for (const [s, i] of ramp) if (s > 0) events.push({ t: loopAt + s, name: `intensity ${i} asked` })
    intensity = (t) => {
      let i = 0
      for (const [s, n] of ramp) if (t >= loopAt + s) i = n
      return i
    }
  } else if (typeof layers === 'number') {
    events.push({ t: start, name: `intensity ${layers}` })
    intensity = () => layers
  }
  return {
    seconds,
    events,
    seams: seams.filter((s) => s > from).map(at),
    bar: barS ? { startS: firstBar, barS } : null,
    script: scrimScript(p, track, seconds, from, intensity),
  }
}

interface SheetEntry {
  name: string
  slotS: number
  play: () => void
  /** Plays again every `everyS` (AUTOFIRE_S). */
  repeat?: number
  everyS?: number
  /** Stops a held sound this long after it starts. */
  holdS?: number
  stop?: () => void
}

/** The kill sound the combo-tier slots play. */
const COMBO_SOUND: KillSound = 'pop'

/**
 * The world's combat set (#1445): its guns and hit tick, the combo tiers, then each other kill sound in `KILL_SOUNDS`
 * once, so a new one is in the sheet without an edit here. Its own sheet (`kills`) keeps both under the 30 s render cap
 * as kill sounds are added (#525).
 */
function killSheet(): SheetEntry[] {
  return [
    { name: 'fire (single shot)', slotS: 0.35, play: () => sfx.fire(false) },
    { name: 'autofire burst (6 shots, 100 ms apart)', slotS: 0.8, play: () => sfx.fire(true), repeat: 6 },
    { name: 'rapid pickup burst (8 shots, 100 ms apart)', slotS: 0.9, play: () => sfx.fire(true, 'rapid'), repeat: 8 },
    { name: 'fire (spread pickup)', slotS: 0.35, play: () => sfx.fire(false, 'spread') },
    { name: 'fire (piercing pickup)', slotS: 0.4, play: () => sfx.fire(false, 'piercing') },
    { name: 'hit tick', slotS: 0.3, play: () => sfx.hit(0, null) },
    { name: 'kill 1x', slotS: 0.5, play: () => sfx.kill(COMBO_TIERS[0].minCount, COMBO_SOUND, null) },
    { name: 'kill 2x (+ thump)', slotS: 0.7, play: () => sfx.kill(COMBO_TIERS[1].minCount, COMBO_SOUND, null) },
    { name: 'kill 3x (+ ring)', slotS: 0.8, play: () => sfx.kill(COMBO_TIERS[2].minCount, COMBO_SOUND, null) },
    { name: 'kill 5x (+ payout)', slotS: 1.1, play: () => sfx.kill(COMBO_TIERS[TOP_TIER].minCount, COMBO_SOUND, null) },
    ...design.KILL_SOUNDS.filter((sound) => sound !== COMBO_SOUND).map((sound) => ({
      name: `kill 1x (${sound})`,
      slotS: 0.45,
      play: () => sfx.kill(1, sound, null),
    })),
  ]
}

/** The tow's sounds (#1891) in the order a tow plays them, the cable's strain held 3 s (one loop seam in it). */
function towSheet(): SheetEntry[] {
  return [
    { name: 'tow: the hook catches (clank, cable twang)', slotS: 1.2, play: () => sfx.tow('grapple', null) },
    { name: 'tow: the cable strains (held 3 s)', slotS: 3.4, play: () => sfx.towStrain(true), holdS: 3, stop: () => sfx.towStrain(false) },
    { name: 'tow: the hatch opens (ratchet, bell)', slotS: 0.9, play: () => sfx.tow('hatchOpen', null) },
    { name: 'tow: the hatch shuts (ratchet, latch)', slotS: 0.5, play: () => sfx.tow('hatchShut', null) },
    { name: 'tow: the car set down on the rails', slotS: 0.9, play: () => sfx.tow('setDown', null) },
    { name: 'tow: the hook let go (spring, line whip)', slotS: 0.9, play: () => sfx.tow('release', null) },
    { name: 'tow: the Golden Blimp crashes', slotS: 2.9, play: () => sfx.tow('crash', null) },
  ]
}

/** A Showstopper in a mix (#2367): loaded in FRENZY, then fired between two of the script's kills into `kills` enemies at once. */
const BLAST_MIX = { loadS: 13.5, fireS: 16.3, kills: 10 }

/** A blast's `BLAST_MIX.kills` kills, all in one instant. */
function blastKills(s: SfxEngine, combo: number) {
  for (let n = 1; n <= BLAST_MIX.kills; n++) s.kill(combo + n, COMBO_SOUND, null)
}

/** The world's prize gun (#2426) beside its other guns, then held as `useShooting` auto-fires it, a kill over it, and its ring taken. */
function gunSheet(): SheetEntry[] {
  return [
    { name: 'fire (single shot)', slotS: 0.4, play: () => sfx.fire(false) },
    { name: 'beside it: spread pickup', slotS: 0.4, play: () => sfx.fire(false, 'spread') },
    { name: 'beside it: rapid pickup', slotS: 0.4, play: () => sfx.fire(false, 'rapid') },
    { name: 'beside it: piercing pickup', slotS: 0.6, play: () => sfx.fire(false, 'piercing') },
    { name: 'fire (prize gun)', slotS: 0.6, play: () => sfx.fire(false, 'prize') },
    { name: 'prize gun held (1 s)', slotS: 1.6, play: () => sfx.fire(true, 'prize'), repeat: Math.round(1 / AUTOFIRE_S) },
    { name: 'kill 1x', slotS: 0.8, play: () => sfx.kill(1, COMBO_SOUND, null) },
    { name: 'prize ring taken', slotS: 2.2, play: () => sfx.prize() },
  ]
}

/** The moments that punctuate a run, in the world's own voice (#1447): wave tell, FRENZY and its lift, the boss, pickup, stars. */
function cueSheet(): SheetEntry[] {
  return [
    { name: 'wave tell', slotS: 2.2, play: () => sfx.waveIncoming() },
    { name: 'FRENZY sting', slotS: 2.4, play: () => sfx.frenzy() },
    { name: 'FRENZY lift (held 3.6 s)', slotS: 4.2, play: () => sfx.frenzyLift(true), holdS: 3.6, stop: () => sfx.frenzyLift(false) },
    { name: 'Showstopper loaded', slotS: 1.1, play: () => sfx.showstopperLoaded() },
    { name: 'Showstopper: the blast, then the band', slotS: 3.4, play: () => sfx.showstopper() },
    { name: `Showstopper into ${BLAST_MIX.kills} kills at 5x`, slotS: 3.4, play: () => { sfx.showstopper(); blastKills(sfx, COMBO_TIERS[TOP_TIER].minCount) } },
    { name: 'boss arrival', slotS: 3.2, play: () => sfx.bossArrival(null) },
    { name: 'boss hit (full hp)', slotS: 0.5, play: () => sfx.bossHit(1, null) },
    { name: 'boss hit (low hp)', slotS: 0.5, play: () => sfx.bossHit(0.2, null) },
    { name: 'boss defeat', slotS: 3.3, play: () => sfx.bossDefeat(null) },
    { name: 'pickup chime', slotS: 1.2, play: () => sfx.pickup() },
    { name: 'star chime 1', slotS: 0.8, play: () => sfx.starChime(0) },
    { name: 'star chime 2', slotS: 0.8, play: () => sfx.starChime(1) },
    { name: 'star chime 3', slotS: 1.7, play: () => sfx.starChime(2) },
  ]
}

const RAPID_S = WEAPONS.rapid.fireIntervalMs / 1000

/** A miss (#2657) beside the world's hit, which it stays 6 dB under. */
function missSheet(): SheetEntry[] {
  const place: Placement = { pan: 0, cutoffHz: 20000, wet: 1 }
  const held = { slotS: 0.75, repeat: Math.round(0.6 / RAPID_S), everyS: RAPID_S }
  return [
    { name: 'hit', slotS: 0.4, play: () => sfx.hit(0, placeAhead(0, 25, place)) },
    { name: 'miss', slotS: 0.4, play: () => sfx.miss(placeAhead(0, 25, place)) },
    { name: 'miss, left', slotS: 0.3, play: () => sfx.miss(placeAhead(-0.8, 25, place)) },
    { name: 'miss, right', slotS: 0.3, play: () => sfx.miss(placeAhead(0.8, 25, place)) },
    { name: 'miss, far', slotS: 0.4, play: () => sfx.miss(placeAhead(0, 250, place)) },
    { name: 'misses held (0.6 s)', ...held, play: () => sfx.miss(placeAhead(0, 60, place)) },
    { name: 'rapid gun on the ground', ...held, play: () => {
      sfx.fire(true, 'rapid')
      sfx.miss(placeAhead(0, 60, place))
    } },
  ]
}

function sfxSheetPlan(level = 'level1', kills = false, tow = false, cues = false, gun = false, miss = false): Plan {
  const biome = biomeOf(level)
  const s = sfx
  // Each sound alone in its own slot.
  const sheet: SheetEntry[] = tow ? towSheet() : kills ? killSheet() : cues ? cueSheet() : gun ? gunSheet() : miss ? missSheet() : [
    { name: 'fire (single shot)', slotS: 0.35, play: () => s.fire(false) },
    { name: 'fire (auto, held trigger)', slotS: 0.35, play: () => s.fire(true) },
    { name: 'autofire burst (6 shots, 100 ms apart)', slotS: 0.8, play: () => s.fire(true), repeat: 6 },
    { name: 'fire (spread pickup)', slotS: 0.35, play: () => s.fire(false, 'spread') },
    { name: 'rapid pickup burst (8 shots, 100 ms apart)', slotS: 0.9, play: () => s.fire(true, 'rapid'), repeat: 8 },
    { name: 'fire (piercing pickup)', slotS: 0.4, play: () => s.fire(false, 'piercing') },
    { name: 'pickup chime', slotS: 1.0, play: () => s.pickup() },
    { name: 'hit tick', slotS: 0.3, play: () => s.hit(0, null) },
    { name: 'combo break', slotS: 0.65, play: () => s.comboBreak() },
    { name: 'bystander penalty', slotS: 0.6, play: () => s.penalty(null) },
    { name: 'wave tell', slotS: 1.5, play: () => s.waveIncoming() },
    { name: 'boss arrival', slotS: 2.0, play: () => s.bossArrival(null) },
    { name: 'boss hit (full hp)', slotS: 0.45, play: () => s.bossHit(1, null) },
    { name: 'boss hit (low hp)', slotS: 0.45, play: () => s.bossHit(0.2, null) },
    { name: 'boss defeat', slotS: 2.2, play: () => s.bossDefeat(null) },
    ...(design.FIREWORK_BIOMES.includes(biome)
      ? [
          { name: 'firework whistle', slotS: 1.6, play: () => s.fireworkWhistle(1.2, 1) },
          { name: 'firework pop', slotS: 0.8, play: () => s.fireworkPop() },
        ]
      : []),
    ...(hasDuneSlip(level) ? [{ name: 'dune slip (crack, then the pour)', slotS: 3.6, play: () => s.duneSlip(null) }] : []),
    ...(biome === 'gym' ? [{ name: 'fire alarm bell', slotS: 6, play: () => s.fireBell() }] : []),
    { name: 'photo shutter', slotS: 0.6, play: () => s.shutter() },
    { name: 'star chime 1', slotS: 0.7, play: () => s.starChime(0) },
    { name: 'star chime 2', slotS: 0.7, play: () => s.starChime(1) },
    { name: 'star chime 3', slotS: 1.5, play: () => s.starChime(2) },
    { name: 'golden balloon', slotS: 1.0, play: () => s.bossPart(1, 'balloon-0', null) },
    { name: 'FRENZY sting', slotS: 1.6, play: () => s.frenzy() },
    { name: 'FRENZY lift (held 1.5 s)', slotS: 1.9, play: () => s.frenzyLift(true), holdS: 1.5, stop: () => s.frenzyLift(false) },
    { name: 'ui select', slotS: 0.25, play: () => s.ui('select') },
    { name: 'ui back', slotS: 0.3, play: () => s.ui('back') },
    { name: 'ui launch', slotS: 0.6, play: () => s.ui('launch') },
    { name: 'title PLAY whoosh', slotS: 0.6, play: () => s.ui('whoosh') },
    { name: 'countdown Ready', slotS: 0.4, play: () => s.countdown(false) },
    { name: 'countdown GO', slotS: 0.8, play: () => s.countdown(true) },
  ]
  const events: Plan['events'] = []
  let t = 0.3
  for (const e of sheet) {
    events.push({ t, name: e.name })
    t = Math.round((t + e.slotS) * 1000) / 1000
  }
  return {
    seconds: Math.ceil(t * 10) / 10,
    events,
    seams: [],
    bar: null,
    script: ({ at }) => {
      void s.prepare(level, biome, worldAmbience)
      sheet.forEach((e, i) => {
        for (let k = 0; k < (e.repeat ?? 1); k++) at(events[i].t + k * (e.everyS ?? AUTOFIRE_S), e.play)
        if (e.stop) at(events[i].t + (e.holdS ?? 0), e.stop)
      })
    },
  }
}

const KILL_EVERY_S = 0.75
/** A 60 Hz frame, as often as `LevelAudio` applies the combat mix. */
const FRAME_S = 1 / 60

/** tan(half the horizontal field of view): a 60° vertical one at 16:9. */
const TAN_HALF_HFOV = Math.tan(Math.PI / 6) * (16 / 9)

/** A placement `ahead` metres in front of the camera, at `screenX` of the half-width (-1 the left edge, 1 the right). */
function placeAhead(screenX: number, ahead: number, out: Placement): Placement {
  return spatial(screenX * ahead * TAN_HALF_HFOV, -ahead, TAN_HALF_HFOV, out)
}

/** Kill `n`'s enemy (and the hits on it) around the stereo field, near and (every third) far. */
function killPlacement(n: number, out: Placement): Placement {
  return placeAhead(0.8 * Math.sin(n * 2.1), n % 3 === 2 ? 150 : 25, out)
}

/** A level with a dune slip: when its crack is shot in the mix, and where the dune stands (`DUNE_SLIP.lead` ahead, right of the ride). */
const SLIP_MIX = { atS: 9, screenX: 0.45, ahead: 1000 }
/** Level 6's fire alarm in a mix (#1475): the bell, then the sprinklers' hiss opening as `fireAlarm.hot.ts` opens them. */
const ALARM_MIX = { atS: 8, rainDelayS: 0.6, rainOpenS: 1.5 }

/** A `boss` mix: when the boss arrives and how long before the end it falls (the sting and the loop after it), and where it is. */
const BOSS_MIX = { arriveS: 6, defeatBeforeEndS: 9, arrive: { screenX: 0.4, ahead: 120 }, defeat: { screenX: -0.25, ahead: 70 } }
/**
 * A boss mix on a level with a tow (#1891), as level 1 plays it: the hook catches after the boss arrives, the gondola's hatch
 * opens and shuts on its beat (a boss hit on each opening), the beaten blimp holds the car to the tow's end, sets it down
 * and lets go, then crashes off to the side. Each clear of a section switch's seam window, which is judged on the stem.
 * No wave is in the air while the beaten blimp comes down, so no kill lands in the crash's first `crashQuietS` (#1978).
 */
const TOW_MIX = { grappleS: 8.6, hatchS: [10, 12.5, 14.5, 17, 19] as const, setDownS: 22.3, releaseS: 22.9, crashS: 25.5, crashQuietS: 1, crash: { screenX: -0.35, ahead: 220 } }

/**
 * A mix on a level with a Maelstrom (#1564): it opens over `openS` while the rider closes from `fromM` to `nearM`, then
 * the rider swings between `nearM` and `farM` with the eye panning across; with `--boss` the Kraken rises out of it on
 * arrival and the eye fills round it, settling the roar under the fight.
 */
const MAELSTROM_MIX = {
  openS: [0.5, 4.5], fromM: 700, nearM: 230, farM: 420, closeS: 8, swingS: 9,
  /** `FUNNEL.fillSeconds`: imported here, `ocean/maelstrom.ts` would split out of the ocean world's chunk. */
  fillS: 1.5,
} as const

function maelstromScript({ at }: OfflineRenderScope, s: SfxEngine, seconds: number, risesAt: number) {
  const m = MAELSTROM_MIX
  for (let t = 0.1; t < seconds; t += 0.1) {
    const u = Math.min(1, Math.max(0, (t - m.openS[0]) / (m.openS[1] - m.openS[0])))
    const swing = 0.5 - 0.5 * Math.cos((2 * Math.PI * Math.max(0, t - m.closeS)) / m.swingS)
    const distance = t < m.closeS ? m.fromM + (m.nearM - m.fromM) * (t / m.closeS) : m.nearM + (m.farM - m.nearM) * swing
    const fill = Math.min(1, Math.max(0, (t - risesAt) / m.fillS))
    at(t, () => s.maelstrom(u * u * (3 - 2 * u), fill, distance, 0.6 * Math.sin(t * 0.35)))
  }
}

/** Only the beds of `engine`: what a kill must read over besides the music. */
function bedOf(engine: SfxEngine): SfxEngine {
  return silentBut({
    prepare: (...args) => engine.prepare(...args),
    wind: (speed) => engine.wind(speed),
    maelstrom: (open, fill, distance, pan) => engine.maelstrom(open, fill, distance, pan),
  })
}

function mixPlan(level: string, seconds = 20, stem?: 'music' | 'bed', boss = false, showstopper = false, gun = false, variant: RideVariant = 'day', miss = false, links = 0): Plan {
  const biome = biomeOf(level)
  const score = scoreSlot(level, variant)
  const p = scrim
  const maelstrom = getLevelConfig(level)?.mechanics?.maelstrom != null
  const events: Plan['events'] = [{ t: p.SCORE_START_DELAY_S, name: `${level} music + wind${maelstrom ? ' + the Maelstrom opening' : ''}` }]
  const s = stem === 'music' ? silentSfx : stem === 'bed' ? bedOf(sfx) : sfx
  // A stem leaves out the FRENZY lift and the boss cues, not the duck they put on the bed (#1978).
  const duckBed = stem ? design.bedDuckOnly : null
  const place: Placement = { pan: 0, cutoffHz: 20000, wet: 1 }
  const bossAt: Placement = { pan: 0, cutoffHz: 20000, wet: 1 }
  const seams: number[] = []
  const song = p.songFor(score)
  const barS = barSection(song)!.barDur
  /** Asks for `section` at render time `t`, as `LevelAudio` does on the boss event, and records where it lands. */
  const switchAt = ({ at }: OfflineRenderScope, t: number, section: 'boss' | 'sting', cue: () => void, name: string) => {
    events.push({ t, name })
    at(t, () => {
      cue()
      p.playSection(score, section)
      const { tracks } = p.scrimState()
      const landsAt = tracks[tracks.length - 1]?.switchAt
      if (landsAt == null) return
      seams.push(landsAt)
      if (section === 'sting') seams.push(landsAt + song.sting.dur)
    })
  }
  return {
    seconds,
    events,
    seams,
    bar: boss ? { startS: p.SCORE_START_DELAY_S, barS } : null,
    script: (scope) => {
      if (boss) {
        switchAt(scope, BOSS_MIX.arriveS, 'boss', () => {
          s.bossArrival(placeAhead(BOSS_MIX.arrive.screenX, BOSS_MIX.arrive.ahead, bossAt))
          duckBed?.boss()
        }, 'boss:spawn: boss arrival + the boss section on the next bar')
        switchAt(scope, seconds - BOSS_MIX.defeatBeforeEndS, 'sting', () => {
          s.bossDefeat(placeAhead(BOSS_MIX.defeat.screenX, BOSS_MIX.defeat.ahead, bossAt))
          duckBed?.boss()
        }, 'boss:defeated: boss defeat + the sting on the next bar, then the loop')
      }
      const { at } = scope
      let kills = links
      /** Render time the FRENZY slow-mo starts. */
      let frenzyAt = Infinity
      const mix: CombatMixTargets = {
        duck: (on) => setMusicDucked(on),
        frenzyLift: (on) => {
          s.frenzyLift(on)
          duckBed?.frenzy(on)
        },
        intensity: (n) => p.setIntensity(n),
      }
      scrimScript(p, score, seconds)(scope)
      // LevelAudio's frames: the combo and the slow-mo drive the music by the game's own rule, and the world's ambience plays
      // under it (in the music stem too: the kills are measured against the music and the bed, #1446).
      for (let t = FRAME_S; t < seconds; t += FRAME_S) {
        at(t, () => {
          applyCombatMix(mix, kills, frenzyTimeScale(t - frenzyAt), true)
          sfx.ambience(true)
        })
      }
      void s.prepare(level, biome, worldAmbience, variant)
      if (maelstrom) maelstromScript(scope, s, seconds, boss ? BOSS_MIX.arriveS : Infinity)
      for (let t = 0.2; t < seconds; t += 0.5) {
        // A share of top speed, around a level's median (CoasterCamera).
        const speed = 0.45 + 0.15 * Math.sin(t * 0.8)
        at(t, () => s.wind(speed))
      }
      if (boss && hasTow(level)) {
        // The tow plays in the music stem too (`sfx`, not `s`), so each kill is measured over it.
        const { grappleS, hatchS, setDownS, releaseS, crashS, crash } = TOW_MIX
        const towAt = (t: number, name: string, play: () => void) => {
          events.push({ t, name })
          at(t, play)
        }
        towAt(grappleS, 'tow: the hook catches, the cable strains', () => sfx.tow('grapple', null))
        for (let t = grappleS; t < seconds; t += FRAME_S) at(t, () => sfx.towStrain(t < setDownS))
        hatchS.forEach((t, i) => {
          const open = i % 2 === 0
          towAt(t, `tow: the hatch ${open ? 'opens' : 'shuts'}`, () => sfx.tow(open ? 'hatchOpen' : 'hatchShut', null))
          if (open) for (const dt of [0.5, 1.1]) at(t + dt, () => s.bossHit(0.5, placeAhead(BOSS_MIX.arrive.screenX, BOSS_MIX.arrive.ahead, bossAt)))
        })
        towAt(setDownS, 'tow: the car set down', () => sfx.tow('setDown', null))
        towAt(releaseS, 'tow: the hook let go', () => sfx.tow('release', null))
        towAt(crashS, 'tow: the Golden Blimp crashes', () => sfx.tow('crash', placeAhead(crash.screenX, crash.ahead, bossAt)))
      }
      if (showstopper) {
        events.push({ t: BLAST_MIX.loadS, name: 'Showstopper loaded' }, { t: BLAST_MIX.fireS, name: `Showstopper fired into ${BLAST_MIX.kills} enemies` })
        at(BLAST_MIX.loadS, () => s.showstopperLoaded())
        at(BLAST_MIX.fireS, () => {
          s.showstopper()
          duckBed?.blast()
        })
        at(BLAST_MIX.fireS + ENEMY_HIT_FLASH_MS / 1000, () => blastKills(s, kills))
      }
      events.push({ t: 1, name: `${gun ? 'prize ring taken, its ' : ''}autofire starts (held trigger${miss ? ', the rapid gun on the ground' : ''})` })
      if (gun) at(1, () => s.prize())
      if (miss) {
        for (let t = 1; t < seconds - 0.5; t += RAPID_S) {
          at(t, () => {
            s.fire(true, 'rapid')
            s.miss(placeAhead(0.5 * Math.sin(t), 60, place))
          })
        }
      } else for (let t = 1; t < seconds - 0.5; t += AUTOFIRE_S) at(t, () => s.fire(true, gun ? 'prize' : 'blaster'))
      const wave = 4
      events.push({ t: wave, name: 'wave tell' })
      at(wave, () => s.waveIncoming())
      if (!boss && hasDuneSlip(level)) {
        events.push({ t: SLIP_MIX.atS, name: 'dune slip: the crack shot, the sand pours' })
        at(SLIP_MIX.atS, () => s.duneSlip(placeAhead(SLIP_MIX.screenX, SLIP_MIX.ahead, bossAt)))
      }
      if (!boss && biome === 'gym') {
        events.push({ t: ALARM_MIX.atS, name: 'fire alarm: the bell, then the sprinklers' })
        at(ALARM_MIX.atS, () => s.fireBell())
        for (let t = ALARM_MIX.atS; t < seconds; t += FRAME_S) {
          const rain = Math.min(1, Math.max(0, (t - ALARM_MIX.atS - ALARM_MIX.rainDelayS) / ALARM_MIX.rainOpenS))
          at(t, () => s.rain(rain))
        }
      }
      // The 5× tier starts the slow-mo, which ducks the music.
      let combo = links
      const towCrash = boss && hasTow(level)
      for (let t = 1.6; t < seconds - 0.5; t += KILL_EVERY_S) {
        if (towCrash && t + 0.08 >= TOW_MIX.crashS && t + 0.08 < TOW_MIX.crashS + TOW_MIX.crashQuietS) continue
        const n = ++combo
        // Hits are placed at the enemy they strike, as `LevelAudio` places them: the killing shot on kill n's, the
        // mid-gap one on the next target's.
        at(t, () => s.hit(n - 1, killPlacement(n, place)))
        events.push({ t: Math.round((t + 0.08) * 1000) / 1000, name: `kill ${n}` })
        at(t + 0.08, () => {
          kills = n
          s.kill(n, 'pop', killPlacement(n, place))
          duckBed?.kill()
        })
        at(t + KILL_EVERY_S / 2, () => s.hit(n, killPlacement(n + 1, place)))
        if (n === COMBO_TIERS[TOP_TIER].minCount) {
          events.push({ t, name: `FRENZY (kill ${n}): slow-mo ducks the music for ${FRENZY.durationS} s` })
          at(t + 0.08, () => {
            s.frenzy()
            frenzyAt = t + 0.08
          })
        }
      }
      events.push({ t: 1.6, name: `kills every ${KILL_EVERY_S} s, combo climbing` })
      events.sort((a, b) => a.t - b.t)
    },
  }
}

/** The ride render's script (seconds): `speed` is the share of top speed `CoasterCamera` gives `wind`. */
const RIDE = { readyS: 0.5, goS: 2.5, liftS: 5, crestS: 9, dropS: 9.6, topS: 11.1, easeS: 12.6, seconds: 15, crawl: 0.2, cruise: 0.6 }

function rideSpeed(t: number): number {
  const r = RIDE
  if (t < r.goS) return 0
  if (t < r.dropS) return r.crawl
  if (t < r.topS) return r.crawl + ((1 - r.crawl) * (t - r.dropS)) / (r.topS - r.dropS)
  if (t < r.easeS) return 1
  return Math.max(r.cruise, 1 - ((1 - r.cruise) * (t - r.easeS)) / 1.5)
}

function ridePlan(level: string): Plan {
  const s = sfx
  const r = RIDE
  const events = [
    { t: r.readyS, name: 'countdown Ready' },
    { t: r.goS, name: 'countdown GO + launch whoosh: wind and rumble at the crawl' },
    { t: r.liftS, name: 'chain lift: clanking at the crawl' },
    { t: r.crestS, name: 'crest: chain off' },
    { t: r.dropS, name: 'drop: wind and rumble up to top speed' },
    { t: r.easeS, name: 'easing to a cruise' },
  ]
  return {
    seconds: r.seconds,
    events,
    seams: [],
    bar: null,
    script: ({ at }) => {
      void s.prepare(level, biomeOf(level), worldAmbience)
      at(r.readyS, () => s.countdown(false))
      at(r.readyS + 1, () => s.countdown(false))
      at(r.goS, () => {
        s.countdown(true)
        s.rideLaunch()
      })
      // As CoasterCamera does, every 60 fps frame.
      for (let t = 0; t < r.seconds; t += 1 / 60) {
        at(t, () => {
          s.wind(rideSpeed(t))
          s.chain(t >= r.liftS && t < r.crestS ? 1 : 0)
        })
      }
    },
  }
}

/** The ambience render's results come in this long before its end: the bed fades out. */
const AMBIENCE_OFF_BEFORE_END_S = 3

/** The bed and its details as `LevelAudio` plays them every frame, the bed's loop seam every `AMBIENCE_LOOP_S`. */
function ambiencePlan(level: string, seconds = 30): Plan {
  const s = sfx
  const offS = seconds - AMBIENCE_OFF_BEFORE_END_S
  // The two voices play the loop half a loop apart: one of them wraps every half loop.
  const seams: number[] = []
  for (let t = design.AMBIENCE_LOOP_S / 2; t < offS; t += design.AMBIENCE_LOOP_S / 2) seams.push(t)
  return {
    seconds,
    events: [
      { t: 0, name: `${level} ambience bed + details` },
      { t: offS, name: 'results: the bed fades out' },
    ],
    // A noise bed swells and its details land anywhere: its seams are checked for a click, not a level jump.
    seams: [],
    clicks: seams,
    bar: null,
    script: ({ at }) => {
      void s.prepare(level, biomeOf(level), worldAmbience)
      for (let t = 0; t < seconds; t += FRAME_S) at(t, () => s.ambience(t < offS))
    },
  }
}

const LAUNCH = { blipS: 0.3, landS: 0.42, readyS: 1.0, goS: 1.6, killS: 2.4, seconds: 3.4 }

/** Run after `prepare(null, …)` (the menus' bank) and `prebake(level)`, whose install `land` is. */
function launchPlan(level: string, land: () => void): Plan {
  const s = sfx
  const events = [
    { t: LAUNCH.blipS, name: 'ui launch (menus\' bank and room)' },
    { t: LAUNCH.landS, name: `${level}'s bank and room land: the menus' graph fades out` },
    { t: LAUNCH.readyS, name: 'countdown Ready' },
    { t: LAUNCH.goS, name: 'countdown GO' },
    { t: LAUNCH.killS, name: 'kill 1x' },
  ]
  return {
    seconds: LAUNCH.seconds,
    events,
    seams: [],
    bar: null,
    clicks: [LAUNCH.landS],
    script: ({ at }) => {
      at(LAUNCH.blipS, () => s.ui('launch'))
      at(LAUNCH.landS, land)
      at(LAUNCH.readyS, () => s.countdown(false))
      at(LAUNCH.goS, () => s.countdown(true))
      at(LAUNCH.killS, () => s.kill(1, 'pop', null))
    },
  }
}

const RESUME = { pauseS: 0.2, readyS: 0.5, goS: 1.6, seconds: 4 }

/** The countdown's timing is `Countdown.tsx`'s resume mode: Ready, GO 1.1 s later, `playing` at GO. */
function resumePlan(level: string, unpaused = false): Plan {
  const s = sfx
  const r = RESUME
  return {
    seconds: r.seconds,
    events: [
      ...(unpaused ? [] : [{ t: r.pauseS, name: 'paused' }]),
      { t: r.readyS, name: 'countdown Ready' },
      { t: r.goS, name: unpaused ? 'countdown GO' : 'countdown GO: the pause gate opens' },
    ],
    seams: [],
    bar: null,
    script: ({ at }) => {
      void s.prepare(level, biomeOf(level), worldAmbience)
      if (!unpaused) at(r.pauseS, () => setPauseMix(true, true))
      at(r.readyS, () => s.countdown(false))
      at(r.goS, () => {
        s.countdown(true)
        setPauseMix(false)
      })
    },
  }
}

type GamePlanRequest = Exclude<AudioRenderRequest, { kind: 'score' | 'launch' }>

const RENDERS: { [K in GamePlanRequest['kind']]: (req: Extract<GamePlanRequest, { kind: K }>) => Plan } = {
  music: (r) => musicPlan(scrim, r.track, r.seconds, r.seam, r.layers),
  sfxSheet: (r) => sfxSheetPlan(r.level, r.kills, r.tow, r.cues, r.gun, r.miss),
  mix: (r) => mixPlan(r.level, r.seconds, r.stem, r.boss, r.showstopper, r.gun, variantOf(r), r.miss, r.links),
  ride: (r) => ridePlan(r.level),
  ambience: (r) => ambiencePlan(r.level, r.seconds),
  resume: (r) => resumePlan(r.level, r.unpaused),
}

function toBase64(buffer: AudioBuffer): string {
  const l = buffer.getChannelData(0)
  const r = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : l
  const pcm = new Float32Array(l.length * 2)
  for (let i = 0; i < l.length; i++) {
    pcm[2 * i] = l[i]
    pcm[2 * i + 1] = r[i]
  }
  const bytes = new Uint8Array(pcm.buffer)
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

function compileOrThrow(text: string): CompiledSong {
  const song = compile(text)
  const unknown = lintInstruments(song)
  if (unknown.length) throw new Error(unknown.join('\n'))
  if (song.errors.length) throw new Error(`score errors:\n${song.errors.map((e) => `line ${e.line}: ${e.msg}`).join('\n')}`)
  return song
}

/** The port on its own, seeded like the original page's render in `scripts/audio/render.mjs` (same PRNG, same call order). */
async function renderScore(req: Extract<AudioRenderRequest, { kind: 'score' }>, seed: number): Promise<AudioRenderResult> {
  const song = compileOrThrow(req.text)
  const seconds = req.seconds ?? 20
  const random = Math.random
  Math.random = createRng(seed)
  let buffer: AudioBuffer
  try {
    buffer = await renderScoreOffline(song, seconds, 44100, { voicing: req.voicing })
  } finally {
    Math.random = random
  }
  const start = 0.05 // the original's render offset
  const { seams, introS, barS } = loopSeams(song, seconds - 0.5 - start)
  return {
    sampleRate: buffer.sampleRate, seconds, pcm: toBase64(buffer),
    events: [{ t: start, name: song.title }], seams: seams.map((s) => start + s), bar: barS ? { startS: start + introS, barS } : null,
  }
}

/** Render seconds left after a `--sting` render's sting: the loop coming back after it. */
const STING_TAIL_S = 2.5

/** `plan` asking for the sting a bar, its length and `STING_TAIL_S` before the render ends: it lands on the next bar line. */
function withSting(p: ScrimPlayer, id: string, song: CompiledSong, plan: Plan): Plan {
  if (!song.sting.dur || !song.boss.dur) throw new Error('--sting needs a score with a boss and a sting line')
  const barS = barSection(song)!.barDur
  const askS = Math.max(p.SCORE_START_DELAY_S + 0.5, plan.seconds - STING_TAIL_S - song.sting.dur - barS)
  const seams: number[] = []
  return {
    ...plan,
    events: [...plan.events, { t: askS, name: 'sting asked: it plays from the next bar line, then the loop' }],
    seams,
    script: (scope) => {
      plan.script(scope)
      scope.at(askS, () => {
        p.playSection(id, 'sting')
        const { tracks } = p.scrimState()
        const landsAt = tracks[tracks.length - 1]?.switchAt
        if (landsAt != null) seams.push(landsAt, landsAt + song.sting.dur)
      })
    },
  }
}

/** `sfxDesign.ts`'s tables and the bed's ducks, through the loaded engine: an import of its own here would split it out of the engine's chunk. */
let design: Pick<Awaited<ReturnType<typeof loadArcade>>, 'AMBIENCE_LOOP_S' | 'FIREWORK_BIOMES' | 'KILL_SOUNDS' | 'bedDuckOnly'>

/** The player plays the text like a game score for the length of one render. */
async function renderScoreInGame(req: Extract<AudioRenderRequest, { kind: 'score' }>, seed: number): Promise<AudioRenderResult> {
  const song = compileOrThrow(req.text)
  scrim = await import('@/audio/scrim/player')
  sfx = (await loadArcade()).arcadeSfx
  const id = 'render'
  scrim.registerSong(id, song)
  try {
    const loopPlan = musicPlan(scrim, id, req.seconds ?? 20, req.seam)
    const plan = req.sting ? withSting(scrim, id, song, loopPlan) : loopPlan
    const buffer = await renderOffline({ seconds: plan.seconds, seed }, plan.script, stopAll)
    return { sampleRate: buffer.sampleRate, seconds: plan.seconds, pcm: toBase64(buffer), events: plan.events, seams: plan.seams, bar: plan.bar }
  } finally {
    scrim.unregisterSong(id)
  }
}

export async function renderAudio(req: AudioRenderRequest, seed = 1): Promise<AudioRenderResult> {
  if (req.kind === 'score') return req.chain === 'game' ? renderScoreInGame(req, seed) : renderScore(req, seed)
  // A theme option alone (`--music <slot>.<name>`) is a lazy chunk only `?theme=` fetches by itself.
  if (req.kind === 'music' && THEME_OPTIONS.includes(req.track)) await loadThemes([req.track])
  // A level's score, and its night take, come with its world (`World.scores`, #1682).
  if (req.kind === 'music' && /^level\d+$/.test(daySlot(req.track))) await (await loadLevelScene()).loadWorld(biomeOf(daySlot(req.track)))
  scrim = await import('@/audio/scrim/player')
  const arcade = await loadArcade()
  sfx = arcade.arcadeSfx
  design = arcade
  // The arcade bake is async, so it runs before the render.
  let plan: Plan
  // A level's bank carries its world's ambience, which its world's chunk draws (as `LevelAudio` passes it). Through the
  // level core's `loadWorld`, as the loading screen fetches it: a dynamic import of `worlds.ts` from this chunk split it
  // out of the level core, +0.6 KB of shared JS for every player.
  const ambienceOf = async (level: string) => (await (await loadLevelScene()).loadWorld(biomeOf(level))).ambience
  worldAmbience = undefined
  if (req.kind === 'launch') {
    await sfx.prepare(null, 'themePark')
    worldAmbience = await ambienceOf(req.level)
    plan = launchPlan(req.level, await arcade.prebake(req.level, biomeOf(req.level), worldAmbience))
  } else {
    if (req.kind !== 'music') {
      const level = req.level ?? 'level1'
      worldAmbience = await ambienceOf(level)
      await sfx.prepare(level, biomeOf(level), worldAmbience, req.kind === 'mix' ? variantOf(req) : undefined, true)
    }
    plan = (RENDERS[req.kind] as (r: GamePlanRequest) => Plan)(req)
  }
  const buffer = await renderOffline({ seconds: plan.seconds, seed }, plan.script, stopAll)
  return {
    sampleRate: buffer.sampleRate, seconds: plan.seconds, pcm: toBase64(buffer), events: plan.events, seams: plan.seams, bar: plan.bar,
    clicks: plan.clicks,
  }
}
