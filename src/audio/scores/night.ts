/**
 * The Night Rides' scores (#2471): each world's own record played after hours. A night take is an arrangement, never a new
 * song: `NIGHT_RULES` holds what changes, and `nightScore` writes it into the day's score text, so tune, harmony, form, key,
 * layers, boss section and sting are the day's by construction. A new world's night is one more entry here.
 */
import { scoreSlot } from './scoreSlot'

export interface NightRule {
  /** Score settings, in place of the day's. */
  settings: { tempo: number; swing: number; reverb: number }
  /** Per voice, the instrument that takes its part and the options that change; its other options, `layer=` among them, stay. */
  voices: Readonly<Record<string, string>>
  /** Per voice, the bars that change: the day's bar without its spaces and the holds and rests it ends on → the night's, wherever it plays it. */
  bars: Readonly<Record<string, Readonly<Record<string, string>>>>
}

export const NIGHT_RULES: Readonly<Record<string, NightRule>> = {
  // The fair after closing: the accordion takes the organ's riff over a slow half-time shuffle, the organ the offbeats.
  level1: {
    settings: { tempo: 116, swing: 0.3, reverb: 0.36 },
    voices: {
      lead: 'accordion vol=0.8 bright=0.6',
      skank: 'organ vol=0.25 bright=0.6',
      hit: 'orchhit vol=0.25 bright=0.6',
      kick: 'kick vol=0.68',
      snare: 'rim vol=0.55',
      crash: 'crash vol=0.26',
      timp: 'timpani vol=0.34',
      xylo: 'vibes vol=0.34 oct=-1',
      saw: 'supersaw vol=0.28 bright=0.6',
      line: 'brush',
    },
    bars: {
      kick: { 'x...x': 'x.......', 'x...x.x': 'x.....x.', 'x...x.xx': 'x.....x.', 'x.x.x.x': 'x.....x.', 'x.x.xxXX': 'x...x...' },
      snare: { '..x.XXXX': '....o.xx', '..x...x': '....x...', '..x..xXX': '....x.oo', '..x.xxXX': '....x.xx' },
      hat: { '.x.x.x.x': 'x.xox.xo' },
      hit: { '[C]!-.-[C]!-[C]!': '[C]!- .- [C]!- .-', '[C7]!-.-[C7]!-[C7]!': '[C7]!- .- [C7]!- .-' },
    },
  },
  // The campfire: a nylon guitar picks the riff, the twang only strums, shaking; the gallop slows to a walk.
  level2: {
    settings: { tempo: 84, swing: 0.33, reverb: 0.24 },
    voices: {
      twang: 'guitar vol=0.85 echo=0.2 delay=3 fb=0.35',
      gtr: 'twang vol=0.3 gate=1 trem=5 tremdepth=0.6 bright=0.7',
      whistle: 'whistle vol=0.6 rev=0.45 echo=0.3 delay=3 fb=0.45',
      tp1: 'mutetrumpet',
      tp2: 'mutetrumpet',
    },
    bars: {
      tom: { 'X.o.x.o': 'X.....o.', 'X.o.x.xx': 'X...x..x' },
      rim: { '.x.x.x.x': '....x...', '.x.x.xx': '....x.o.' },
    },
  },
  // The boat with its lights down: a dark horn sings the tune, the melodica answers; one skank a bar, deep in the tank.
  level3: {
    settings: { tempo: 68, swing: 0.2, reverb: 0.34 },
    voices: {
      mel: 'brass vol=0.65 bright=0.75 echo=0.3 fb=0.55',
      horns: 'melodica vol=0.45 echo=0.35',
      mthrow: 'brass vol=0.45 bright=0.6',
      skank: 'guitar spring=0.7 echo=0.3 fb=0.55',
      bass: 'fretless vol=0.82 bright=0.5',
    },
    bars: {
      skank: {
        ".---[Am7]'.--.---[Am7]'": ".------- .--- [Am7]' .--",
        ".---[D]'.--.---[D]'": ".------- .--- [D]' .--",
      },
      hat: { 'x.oxx.oxx.oxx.ox': 'x...x...x...x..o' },
    },
  },
}

/** The voices a score's night rule names. */
export const nightVoices = (level: string): string[] => {
  const rule = NIGHT_RULES[level]
  return rule ? [...Object.keys(rule.voices), ...Object.keys(rule.bars)] : []
}

/** A bar as the rules name it: neither its spaces nor the holds and rests it ends on, which shipped scores leave out (scripts/scrimStrip.mjs). */
export const bare = (bar: string) => bar.replace(/\s+/g, '').replace(/[-.]+$/, '')

/** The day's `voice` line under the night's instrument and options. */
function nightVoice(line: string, change: string): string {
  const [, name, , ...options] = line.trim().split(/\s+/)
  const [instrument, ...changed] = change.split(' ')
  const key = (option: string) => option.split('=')[0]
  const kept = options.filter((option) => !changed.some((c) => key(c) === key(option)))
  return ['voice', name, instrument, ...kept, ...changed].join(' ')
}

export function nightScore(day: string, { settings, voices, bars }: NightRule): string {
  const lines = day.split('\n').flatMap((line) => {
    const word = /^\w+/.exec(line)?.[0] ?? ''
    if (word in settings) return []
    if (word === 'voice') {
      const name = line.split(/\s+/)[1]
      return voices[name] ? nightVoice(line, voices[name]) : line
    }
    const changed = line.includes('|') ? bars[word] : undefined
    return changed ? line.split('|').map((bar, i) => (i ? (changed[bare(bar)] ?? bar) : bar)).join('|') : line
  })
  return [...Object.entries(settings).map(([key, value]) => `${key} ${value}`), ...lines].join('\n')
}

/** The night takes of the scores in `days` that have a rule, by slot (`level1.night`). */
export const nightScores = (days: Readonly<Record<string, string>>): Record<string, string> =>
  Object.fromEntries(
    Object.entries(days).flatMap(([id, day]) => (NIGHT_RULES[id] ? [[scoreSlot(id, 'night'), nightScore(day, NIGHT_RULES[id])]] : [])),
  )
