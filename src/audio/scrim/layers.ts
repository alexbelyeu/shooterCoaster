/**
 * Intensity layers of a score (`layer=` on a voice; docs/audio/SCORE-FORMAT.md): intensity 0 plays the base layer,
 * 1 adds drums, 2 the lead, 3 (FRENZY) the frenzy layer and opens the score's low-pass, 4–7 what a chain of 25, 50, 75 and
 * 100 brings (#2724). Pure: the player asks `nextLayerStep` when to move, the synth ramps each voice's level gain there.
 */

export const LAYERS = ['base', 'drums', 'lead', 'frenzy', 'chain25', 'chain50', 'chain75', 'chain100'] as const
export type Layer = (typeof LAYERS)[number]
export const MAX_INTENSITY = LAYERS.length - 1
export const FRENZY_INTENSITY = LAYERS.indexOf('frenzy')

/** A layer change ramps over this long, ending on its beat line, so nothing clicks. */
export const LAYER_RAMP_S = 0.05
/** The low-pass of a layered score: closed below FRENZY, open at it; it opens over ~a beat (time constant). */
export const LIFT = { closedHz: 7000, openHz: 20000, q: 0.707, timeConstantS: 0.12 } as const

export function isLayer(name: string): name is Layer {
  return (LAYERS as readonly string[]).includes(name)
}

/** The intensity a layer comes in at; an untagged voice is `base`. */
export function layerIntensity(layer: Layer | undefined): number {
  return LAYERS.indexOf(layer ?? 'base')
}

export function layerSounds(layer: Layer | undefined, intensity: number): boolean {
  return layerIntensity(layer) <= intensity
}

export function liftHz(intensity: number): number {
  return intensity >= FRENZY_INTENSITY ? LIFT.openHz : LIFT.closedHz
}

/**
 * The combo tier's index (`combat/comboTiers.ts`: 1× 2× 3× 5×), then a step per milestone the chain has passed
 * (`combat/comboMilestones.ts` `milestoneRank`, 0 below the first, which is past the top tier).
 */
export function intensityForCombo(tier: number, rank: number): number {
  return Math.min(MAX_INTENSITY, tier + rank)
}

export interface LayerGrid {
  /** Song time the loop starts: the intro plays every layer, the loop's beat lines count from here. */
  introS: number
  beatS: number
  barS: number
  /** The highest intensity that changes anything: FRENZY, or the score's last chain layer. */
  top: number
}

export interface LayerStep {
  intensity: number
  /** Song time of the beat line it lands on. */
  at: number
}

/** A change closer than this to its beat line waits for the next one: the ramp needs the time. */
const MIN_LEAD_S = LAYER_RAMP_S

function beatLineAtOrAfter(t: number, g: LayerGrid): number {
  return g.introS + Math.ceil((t - g.introS) / g.beatS - 1e-9) * g.beatS
}

/**
 * Where the layers go next, from `applied` (the last scheduled intensity, landing at song time `appliedAt`) toward
 * `asked`, at song position `pos`; null when they are already there. During the intro, straight to the target at the
 * loop's start. After it a rise lands on the next beat line; a fall drops one layer there, and each further layer a bar
 * after the last change (asked for once that change has landed), so a lost FRENZY winds down instead of cutting to the
 * bare base. The chain layers go with the FRENZY layer in that first drop, so a lost chain winds down no slower.
 */
export function nextLayerStep(applied: number, appliedAt: number, asked: number, pos: number, g: LayerGrid): LayerStep | null {
  const target = Math.min(asked, g.top)
  if (target === applied) return null
  if (pos + MIN_LEAD_S <= g.introS) return { intensity: target, at: g.introS }
  const next = beatLineAtOrAfter(pos + MIN_LEAD_S, g)
  if (target > applied) return { intensity: target, at: next }
  if (appliedAt > pos) return null
  return { intensity: Math.max(target, Math.min(applied, FRENZY_INTENSITY) - 1), at: Math.max(next, beatLineAtOrAfter(appliedAt + g.barS, g)) }
}

/** A track's layers: `intensity` was last scheduled, landing at song time `at`; `before` plays until it lands. */
export interface LayerState {
  before: number
  intensity: number
  at: number
}

export function layerState(intensity: number): LayerState {
  return { before: intensity, intensity, at: 0 }
}

export function recordLayerStep(s: LayerState, step: LayerStep, pos: number): void {
  if (s.at <= pos) s.before = s.intensity
  s.intensity = step.intensity
  s.at = step.at
}

/** Where a session resumed at song time `from` opens, and the step still to land on its beat line (null once it has). */
export function resumeLayers(s: LayerState, from: number): { open: number; pending: LayerStep | null } {
  if (from < s.at) return { open: s.before, pending: { intensity: s.intensity, at: s.at } }
  return { open: s.intensity, pending: null }
}
