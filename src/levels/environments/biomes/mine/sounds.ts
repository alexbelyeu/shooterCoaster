import type { AmbienceKit } from '@/audio/arcade/ambience'
import type { Recipe } from '@/audio/arcade/recipes'

const fixed = (s: number) => () => s

/** The mine's own SFX (`WorldAmbience.sounds`): drawn in its world's chunk, not the engine's `recipes.ts`, so the shared JS doesn't carry them. */
export function sounds({ partial, noise, hitDrum, playInstrument, note, tone, hiss, miss }: AmbienceKit): readonly Recipe[] {
  return [
    // A miss (#2657). Rock: a chip knocked off, two bits skittering after it.
    miss(hiss('bandpass', 2600, 2.5, 0.0005, 0.006, 0.9), tone('triangle', 610, 0.0005, 0.008, 0.5), hiss('bandpass', 3300, 5, 0.0005, 0.004, 0.6, 0.042), hiss('bandpass', 3900, 5, 0.0005, 0.004, 0.4, 0.071)),
    // Echo (#1410): a sonar ping, a high sine with a quick bloom, and its faint return off the rock.
    { id: 'echoPing', lengthS: fixed(1.1), render(S, out, t) {
      partial(S, out, t, 1660, { a: 0.003, tau: 0.2, peak: 0.7 })
      partial(S, out, t + 0.36, 1620, { a: 0.02, tau: 0.25, peak: 0.16 })
    } },
    // The Singing Geode's hum (#1413): a low drone on the crystal's note and its fifth, swelling as the car comes down the straight.
    { id: 'geodeHum', lengthS: fixed(3.4), render(S, out, t) {
      partial(S, out, t, 98, { type: 'triangle', a: 2.2, tau: 0.5, peak: 0.6 })
      partial(S, out, t, 147, { a: 2.4, tau: 0.45, peak: 0.25 })
      partial(S, out, t + 0.4, 784, { a: 1.8, tau: 0.4, peak: 0.06 })
    } },
    // The geode sings (#1413): a deep resonant note with a long tail, then the crystals down the walls ringing after it, high
    // glassy partials coming in one after another as the wave runs out across the cavern.
    { id: 'geodeSing', lengthS: fixed(5.5), render(S, out, t) {
      partial(S, out, t, 49, { type: 'triangle', a: 0.02, tau: 1.8, peak: 0.8 })
      partial(S, out, t, 98, { a: 0.01, tau: 1.6, peak: 0.55 })
      partial(S, out, t, 196, { a: 0.01, tau: 1.2, peak: 0.25 })
      partial(S, out, t, 271, { a: 0.005, tau: 0.7, peak: 0.12 })
      noise(S, out, t, { type: 'lowpass', f: 180, q: 0.8, a: 0.01, tau: 0.5, peak: 0.3 })
      const RING = [1568, 2349, 1976, 2637, 1760, 3136, 2093, 2794]
      for (let i = 0; i < RING.length; i++) {
        const at = t + 0.25 + i * 0.28
        partial(S, out, at, RING[i], { a: 0.002, tau: 0.6, peak: 0.12 * (1 - i * 0.07) })
        partial(S, out, at, RING[i] * 2.76, { a: 0.002, tau: 0.25, peak: 0.03 })
      }
    } },
    // The rare canary (#2561): a quick run of whistled notes and a trill.
    { id: 'canarySong', lengthS: fixed(2), render(S, out, t) {
      const SONG = [2093, 2637, 3136, 2637, 3520, 3136, 3520, 3136, 3520, 4186]
      SONG.forEach((f, i) => partial(S, out, t + i * 0.13, f, { a: 0.02, tau: 0.09, peak: 0.5 }))
    } },
    // The Ghost Shift (#1411): the shift bell, three slow strokes on the tonic down low, each a struck iron bell's hum and its inharmonic ring.
    { id: 'shiftBell', lengthS: fixed(4.4), render(S, out, t, b) {
      for (let i = 0; i < 3; i++) {
        const at = t + i * 1.15
        playInstrument(S, out, 'bell', at, 0.9, note(b, 0, -1), 0.9 - i * 0.1)
        partial(S, out, at, 196, { a: 0.002, tau: 1.1, peak: 0.45 })
        partial(S, out, at, 523, { a: 0.001, tau: 0.5, peak: 0.2 })
        noise(S, out, at, { type: 'bandpass', f: 1800, q: 2, a: 0.0005, tau: 0.02, peak: 0.25 })
      }
    } },
    // The ore stamp lands (#1411): a heavy iron shoe on rock, a kick and a low tom under a short crunch of grit.
    { id: 'stampPound', lengthS: fixed(0.5), render(S, out, t) {
      hitDrum(S, out, 'kick', t, 0.9)
      hitDrum(S, out, 'tomlo', t + 0.01, 0.5)
      noise(S, out, t, { type: 'lowpass', f: 900, q: 0.7, a: 0.001, tau: 0.06, peak: 0.5 })
    } },
  ]
}
