/**
 * Score variety (#1434, steering #1430): a fingerprint of a compiled score and a distance between two, so a level score
 * that is another world's twin fails a test (`scores/variety.test.ts`, baseline `scores/variety.baseline.json`) instead
 * of the worlds drifting into one song again. Pure: symbolic, from the compiled events; loudness and spectra are
 * `audio:check`'s.
 *
 * The fingerprint reads the loop (what plays for most of a run) plus the boss section's instruments:
 * - tempo and feel: the written BPM, halved when the backbeat lands on beat 3 rather than on 2 and 4 (half-time);
 * - meter: beats a bar, the beat's subdivision (duple or triplet: `steps` 2 and 4 are one 4/4) and the swing;
 * - lead: the base layer's melody (layers only add, #415, so the tune is in base): its highest mostly-single-note voice;
 * - kit: the drum voices' instruments, and a per-bar onset histogram of the kick, snare and hats on a 12-per-beat grid;
 * - bass: the base layer's lowest single-note voice, as onsets per beat;
 * - form: the loop's sections, lettered by first appearance, with their bar counts;
 * - boss: the instruments the boss section plays.
 *
 * The distance is 1 − a weighted similarity (`WEIGHTS`, summing to 1). Tempo counts fully at the same BPM and nothing
 * 12 BPM apart, so "within 6 BPM" is worth half of it. Meter is all or nothing, and two meters share no bar grid, so a
 * 3/4 waltz or a 12/8 percussion piece is at least 0.45 (meter 0.2 + grid 0.25) from any 4/4 score whatever else it
 * shares: always over the line. The kit and the boss are Jaccard overlaps of instrument sets, the bass a ratio of
 * densities. `TWIN_DISTANCE` 0.35 pairs today's 4/4 ~150 BPM scores (levels 3, 5, 9, 10 and level10's canary option:
 * one meter, a 4-BPM band, one kick-snare grid and the same 8-section form, at 0.26–0.32) even with different leads,
 * and leaves pairs that differ in tempo by 8 BPM or more, or in lead and grid too, over it (level2 / level6 at 0.36,
 * level1 / title at 0.38; `npm run audio:variety` prints them all).
 */
import type { CompiledSong, Timeline } from './score'

export type KitClass = 'kick' | 'snare' | 'hats'
const KIT_CLASSES: readonly KitClass[] = ['kick', 'snare', 'hats']
const CLASS_OF: Readonly<Record<string, KitClass>> = {
  kick: 'kick', bigkick: 'kick', kick808: 'kick',
  snare: 'snare', gatesnare: 'snare', clap: 'snare', clap909: 'snare', rim: 'snare',
  hat: 'hats', ohat: 'hats', hat909: 'hats', ohat909: 'hats', ride: 'hats', shaker: 'hats', tamb: 'hats',
}
/** One drum sound by any of its kit's names: a 909 hat is still a hat. */
const CANONICAL: Readonly<Record<string, string>> = {
  bigkick: 'kick', kick808: 'kick', gatesnare: 'snare', hat909: 'hat', ohat909: 'ohat', clap909: 'clap',
}
/** Grid bins per beat: holds 2, 3, 4, 6 and 12 steps a beat exactly. */
export const BINS_PER_BEAT = 12
/** Pitched voices that never carry a tune or a bass line: sweeps, stabs and effects. */
const NOT_A_LINE = new Set(['riser', 'downlifter', 'orchhit', 'siren', 'rain'])
/** A line voice plays one note at a time at least this often (chords and pads don't). */
const MONO_SHARE = 0.7
/** A bass line's mean pitch is under G3 (MIDI). */
const BASS_BELOW = 55

export interface Fingerprint {
  /** Effective BPM: the written tempo, halved in half-time. */
  tempo: number
  halfTime: boolean
  /** Beats a bar and the beat's subdivision: `4/duple` (2 or 4 steps a beat), `4/triplet` (3 or 6: 12/8), `3/duple` (a waltz). */
  meter: string
  swing: number
  /** The base layer's melody instrument; null without one. */
  lead: string | null
  /** Drum instruments, sorted, by their plain names (`hat909` is `hat`). */
  kit: string[]
  /** Mean onsets per bar in each grid bin (`beats × BINS_PER_BEAT` bins), per kit class. */
  grid: Record<KitClass, number[]>
  /** Bass onsets per beat; 0 without a bass line. */
  bassDensity: number
  /** The loop's sections lettered by first appearance with their bars: `a8 b4 a8`. */
  form: string
  /** Instruments the boss section plays, sorted; empty without one. */
  boss: string[]
}

export const WEIGHTS = { tempo: 0.2, meter: 0.2, lead: 0.15, grid: 0.25, kit: 0.05, bass: 0.05, form: 0.05, boss: 0.05 } as const
export type Component = keyof typeof WEIGHTS
/** A pair closer than this is a twin. */
export const TWIN_DISTANCE = 0.35
/** Tempo similarity falls to 0 this many BPM apart. */
const TEMPO_SPAN = 12

const sorted = (xs: Iterable<string>) => [...new Set(xs)].sort()

/** Base-layer pitched voices that play in `timeline`, with their mean pitch and whether they play one note at a time. */
function linesOf(song: CompiledSong, timeline: Timeline) {
  return song.voices.flatMap((voice, v) => {
    if (voice.drum || (voice.layer ?? 'base') !== 'base' || NOT_A_LINE.has(voice.inst)) return []
    const events = timeline.events.filter((e) => e.v === v && e.m?.length)
    if (!events.length) return []
    const mono = events.filter((e) => e.m!.length === 1).length / events.length >= MONO_SHARE
    const pitch = events.reduce((sum, e) => sum + e.m!.reduce((a, b) => a + b, 0) / e.m!.length, 0) / events.length
    return [{ voice, events, pitch, mono }]
  }).sort((a, b) => b.pitch - a.pitch)
}

/** Per kit class, mean onsets per bar in each bin of the loop's bar grid. */
function kitGrid(song: CompiledSong, loop: Timeline, beats: number): Record<KitClass, number[]> {
  const bins = beats * BINS_PER_BEAT
  const grid = { kick: new Array<number>(bins).fill(0), snare: new Array<number>(bins).fill(0), hats: new Array<number>(bins).fill(0) }
  const bars = loop.sections.reduce((n, s) => n + s.bars, 0) || 1
  for (const e of loop.events) {
    const voice = song.voices[e.v]
    const cls = voice.drum ? CLASS_OF[voice.inst] : undefined
    if (!cls) continue
    const sec = loop.sections[e.s]
    const inBar = ((e.t - sec.start) % sec.barDur) / (sec.barDur / sec.beats)
    grid[cls][Math.round(inBar * BINS_PER_BEAT) % bins] += 1 / bars
  }
  return grid
}

/** The swing the loop plays with, read off its events (the compiler keeps it nowhere else): how far an off step lands late, in steps. */
function swingOf(loop: Timeline): number {
  let late = 0
  for (const e of loop.events) {
    const sec = loop.sections[e.s]
    const at = (e.t - sec.start) / (sec.barDur / (sec.beats * sec.steps))
    late = Math.max(late, Math.round((at - Math.floor(at + 1e-6)) * 100) / 100)
  }
  return late
}

function lettered(loop: Timeline): string {
  const letters = new Map<string, string>()
  return loop.sections.map((s) => {
    if (!letters.has(s.name)) letters.set(s.name, String.fromCharCode(97 + letters.size))
    return `${letters.get(s.name)}${s.bars}`
  }).join(' ')
}

export function fingerprint(song: CompiledSong): Fingerprint {
  const loop = song.loop.dur ? song.loop : song.intro
  const sec = loop.sections[0]
  const beats = sec?.beats ?? song.beats
  const grid = kitGrid(song, loop, beats)
  // Half-time: in a 4/4 bar, the snare lands on beat 3 more than on the backbeats, 2 and 4.
  const onBeat = (b: number) => grid.snare[b * BINS_PER_BEAT]
  const halfTime = beats === 4 && onBeat(2) > onBeat(1) + onBeat(3)
  const written = sec?.tempo ?? song.tempo
  const lines = linesOf(song, loop)
  const bass = [...lines].reverse().find((l) => l.mono && l.pitch < BASS_BELOW)
  const others = lines.filter((l) => l !== bass)
  const lead = others.find((l) => l.mono) ?? others[0]
  const loopBeats = loop.sections.reduce((n, s) => n + s.bars * s.beats, 0) || 1
  return {
    tempo: halfTime ? written / 2 : written,
    halfTime,
    meter: `${beats}/${(sec?.steps ?? song.steps) % 3 === 0 ? 'triplet' : 'duple'}`,
    swing: swingOf(loop),
    lead: lead?.voice.inst ?? null,
    kit: sorted(song.voices.filter((v) => v.drum).map((v) => CANONICAL[v.inst] ?? v.inst)),
    grid,
    bassDensity: bass ? bass.events.length / loopBeats : 0,
    form: lettered(loop),
    boss: sorted(song.boss.events.map((e) => song.voices[e.v].inst)),
  }
}

const jaccard = (a: readonly string[], b: readonly string[]) => {
  const union = new Set([...a, ...b]).size
  return union ? a.filter((x) => b.includes(x)).length / union : 1
}

function cosine(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length) return 0
  let dot = 0, na = 0, nb = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  if (!na && !nb) return 1
  return na && nb ? dot / Math.sqrt(na * nb) : 0
}

export interface Comparison {
  distance: number
  /** Each component's similarity, 0 (unlike) to 1 (the same). */
  similarity: Record<Component, number>
  /** What the two share, in words, most telling first: why they are twins. */
  reasons: string[]
}

export function compare(a: Fingerprint, b: Fingerprint): Comparison {
  const dTempo = Math.abs(a.tempo - b.tempo)
  const gridSims = KIT_CLASSES.map((c) => cosine(a.grid[c], b.grid[c]))
  const busier = Math.max(a.bassDensity, b.bassDensity)
  const similarity: Record<Component, number> = {
    tempo: Math.max(0, 1 - dTempo / TEMPO_SPAN),
    meter: a.meter === b.meter && Math.abs(a.swing - b.swing) < 0.05 ? 1 : 0,
    lead: a.lead !== null && a.lead === b.lead ? 1 : 0,
    grid: gridSims.reduce((s, x) => s + x, 0) / gridSims.length,
    kit: jaccard(a.kit, b.kit),
    bass: busier ? 1 - Math.abs(a.bassDensity - b.bassDensity) / busier : 1,
    form: a.form === b.form ? 1 : 0,
    boss: jaccard(a.boss, b.boss),
  }
  const score = (Object.keys(WEIGHTS) as Component[]).reduce((s, k) => s + WEIGHTS[k] * similarity[k], 0)
  const reasons: string[] = []
  if (similarity.lead) reasons.push(`same lead instrument (${a.lead})`)
  if (dTempo <= 6) reasons.push(`tempo within ${Math.round(dTempo)} BPM (${a.tempo} / ${b.tempo}${a.halfTime || b.halfTime ? ', half-time read' : ''})`)
  if (similarity.meter) reasons.push(`same meter (${a.meter}${a.swing ? `, swing ${a.swing}` : ''})`)
  if ((gridSims[0] + gridSims[1]) / 2 >= 0.85) reasons.push('same kick-snare grid')
  if (similarity.kit >= 0.8) reasons.push('same kit')
  if (similarity.bass >= 0.9 && busier) reasons.push('bass as busy')
  if (similarity.form) reasons.push('same form')
  if (similarity.boss >= 0.9 && a.boss.length) reasons.push('same boss recipe')
  return { distance: Math.max(0, Math.round((1 - score) * 1e6) / 1e6), similarity, reasons }
}

/** A score id's slot: `level10.canary` is an option for `level10`. */
export const slotOf = (id: string) => id.split('.')[0]

/** A baseline key: the two ids, sorted, joined by `|`. */
export const pairKey = (a: string, b: string) => [a, b].sort().join('|')

export interface Pair extends Comparison {
  a: string
  b: string
}

/** Every pair of scores, closest first, except two for one slot: a theme option replaces its slot's score and never plays beside another option. */
export function pairs(prints: Readonly<Record<string, Fingerprint>>): Pair[] {
  const ids = Object.keys(prints).sort()
  const out: Pair[] = []
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    if (slotOf(ids[i]) === slotOf(ids[j])) continue
    out.push({ a: ids[i], b: ids[j], ...compare(prints[ids[i]], prints[ids[j]]) })
  }
  return out.sort((x, y) => x.distance - y.distance || pairKey(x.a, x.b).localeCompare(pairKey(y.a, y.b)))
}

/** The twins among `pairs`. */
export const twins = (all: readonly Pair[]) => all.filter((p) => p.distance < TWIN_DISTANCE)

/** One line on a pair, for a failure or the matrix: `level1 / level3: 0.21 (same lead instrument (organ), ...)`. */
export const describePair = (p: Pair) => `${p.a} / ${p.b}: ${p.distance.toFixed(2)} (${p.reasons.join(', ') || 'nothing in common'})`

/** The distance matrix as a text table, then the `top` closest pairs. */
export function formatMatrix(prints: Readonly<Record<string, Fingerprint>>, top = 5): string {
  const ids = Object.keys(prints).sort((x, y) => x.localeCompare(y, 'en', { numeric: true }))
  const w = Math.max(...ids.map((id, i) => `#${i + 1} ${id}`.length)) + 1
  const cell = (s: string) => s.padStart(6)
  const rows = [' '.repeat(w) + ids.map((_, i) => cell(`#${i + 1}`)).join('')]
  ids.forEach((a, i) => {
    rows.push(`#${i + 1} ${a}`.padEnd(w) + ids.map((b, j) => {
      if (i === j) return cell('-')
      if (slotOf(a) === slotOf(b)) return cell('opt')
      const d = compare(prints[a], prints[b]).distance
      return cell(d < TWIN_DISTANCE ? `*${d.toFixed(2)}` : d.toFixed(2))
    }).join(''))
  })
  const list = ids.map((id, i) => `#${i + 1} ${id}: ${prints[id].tempo} BPM${prints[id].halfTime ? ' (half-time)' : ''}, ${prints[id].meter}, lead ${prints[id].lead ?? 'none'}`)
  const closest = pairs(prints).slice(0, top).map((p, i) => `${i + 1}. ${describePair(p)}`)
  return [...list, '', ...rows, `(* under the twin line, ${TWIN_DISTANCE}; opt: options for one slot, never compared)`, '', `Closest ${top}:`, ...closest].join('\n')
}
