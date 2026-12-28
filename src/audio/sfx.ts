/** Every SFX goes through here: the arcade engine (`arcade/`), a lazy chunk loaded by the first `prepare`. */
import * as THREE from 'three'
import type { RideVariant } from '@/types/game'
import type { BiomeType } from '@/types/level'
import { lazyChunk } from '@/core/staleBuild'
import type { WeaponType } from '@/combat/weapons/weaponTypes'
import type { WorldAmbienceDraw } from './arcade/ambience'
import { dropSound } from './soundGuard'
import type { KillSound } from './sfxDesign'
import { spatial } from './spatial'

/** Where a sound plays from (`spatial`): its pan, the low-pass of its distance and its reverb send's multiplier. */
export interface Placement {
  pan: number
  cutoffHz: number
  wet: number
}

export interface VoiceStats {
  budget: number
  live: number
  peak: number
  played: number
  stolen: number
  rejected: number
  /** The countdown and UI blips, on their own voices outside the budget. */
  ui: number
}

/** `whoosh`: PLAY on the title, under its fade to black. */
export type UiSound = 'select' | 'back' | 'launch' | 'whoosh'
/** The tow's moments (#1891): the hook's catch, the gondola's hatch, the hand-off at the tow's end and the beaten blimp's crash. */
export type TowCue = 'grapple' | 'hatchOpen' | 'hatchShut' | 'setDown' | 'release' | 'crash'

export interface SfxEngine {
  /** `level` null: the menus' sounds. `ambience`: the level's world's (`World.ambience`, #1446), none without it. `variant`: a Night Ride's cues keep its score's time (#2471). It ends once the sounds of a ride's first seconds can play, the rest following; `whole`: once all can (#2996). */
  prepare(level: string | null, biome: BiomeType, ambience?: WorldAmbienceDraw, variant?: RideVariant, whole?: boolean): Promise<void>
  fire(auto: boolean, sound?: WeaponType['sound']): void
  pickup(): void
  /** The ring held the world's prize gun (#2426). */
  prize(): void
  hit(combo: number, at: Placement | null): void
  /** A shot met the ground (#2657): the world's own, dropped when they come too fast (`MISS`) or the mix is full. */
  miss(at: Placement | null): void
  kill(combo: number, sound: KillSound, at: Placement | null): void
  bossPart(combo: number, partId: string, at: Placement | null): void
  comboBreak(): void
  /** A bystander shot (#518). */
  penalty(at: Placement | null): void
  frenzy(): void
  frenzyLift(on: boolean): void
  waveIncoming(): void
  /** The chain loaded a Showstopper (#2353). */
  showstopperLoaded(): void
  /** It is fired: the blast, then the world's band on a beat. Call it before the blast's hits, which it folds into itself. */
  showstopper(): void
  bossArrival(at: Placement | null): void
  bossHit(hpFraction: number, at: Placement | null): void
  bossDefeat(at: Placement | null): void
  fireworkWhistle(flightS: number, timeScale: number): void
  fireworkPop(): void
  /** The on-ride photo's flash (#701). */
  shutter(): void
  starChime(index: number): void
  ui(sound: UiSound): void
  countdown(go: boolean): void
  /**
   * The ride wind and rail rumble from the coaster's share of its top speed (0–1; 0 stops them), every frame; silent
   * without a level's sounds. `rails` false (the car off them: a jump's flight, a tow, #1426) silences the rumble alone.
   */
  wind(speed: number, rails?: boolean): void
  /** The lift's chain clanking, every frame: 0 off, else the clanks' rate (the game's time scale). */
  chain(rate: number): void
  /** Every frame of a level: its world's ambience bed while the run is on screen, gone on results (#1446). */
  ambience(on: boolean): void
  /**
   * The Maelstrom's roar (#1564), every frame: the funnel's open share (0 silences it), its fill round the risen Kraken,
   * the rider's distance to the eye (m) and the eye's pan; the engine turns them into a level (`roarLevel`). Silent off an
   * ocean graph. Passing the inputs, not the level, keeps `sfxDesign.ts` out of the ocean world's imports.
   */
  maelstrom(open: number, fill: number, distance: number, pan: number): void
  /** The car leaves the station: the launch whoosh. */
  rideLaunch(): void
  /** A junction's switch thrown (#702): the points clunk over. */
  trackSwitch(): void
  /** Level 2's dune slip shot (#1554): the cornice cracks and the sand pours down the dune for the slide's run. */
  duneSlip(at: Placement | null): void
  /** Ring the Bell (#1368): a hit on the High Striker's pad, its pitch rising with the puck (0 rest, 1 the bell). */
  striker(puck: number, at: Placement | null): void
  /** The High Striker's bell rung. */
  bell(at: Placement | null): void
  /** Free the Whale (#1380): the freed whale's song. */
  whaleSong(at: Placement | null): void
  /** The freed whale rams the Kraken (#1486). */
  whaleRam(at: Placement | null): void
  /** The catch (#1393): the rope bites as the quickdraw catches the falling climber. */
  ropeBite(at: Placement | null): void
  /** The gym's cheer for the caught climber. */
  cheer(at: Placement | null): void
  /** Level 6's fire alarm goes (#1475): the building's bell. */
  fireBell(): void
  /** Level 6's sprinklers' hiss, every frame: the rain's share (0–1; 0 stops it). */
  rain(level: number): void
  /** The barker calls a new colour (#1367): his hand bell. */
  barkerCall(): void
  /** Level 8's temple wakes (#1418, the Bloom): its low horn over the valleys and the jungle's rising rustle. */
  templeHorn(at: Placement | null): void
  /** The clouds part (#1400): the wind's roar as the cloud sea tears open, a pressure-drop rumble under it. */
  cloudTear(): void
  /** Echo (#1410): a shot in the mine's dark pings, and the dark pings back. */
  echoPing(): void
  /** The Ghost Shift (#1411): the shift bell as the drift opens into the cavern and the dead lanterns start catching. */
  shiftBell(): void
  /** The ore stamp's heads pounding the ore once a bar on the score's beat, heard near the stamp (`ghostShift.hot.ts`). */
  stampPound(): void
  /** The Singing Geode (#1413): its crystal's hum, swelling as the car comes down the straight at it. */
  geodeHum(at: Placement | null): void
  /** The Singing Geode shot: its deep note with a long tail, and the cavern's crystals ringing after it. */
  geodeSing(at: Placement | null): void
  /** The mine's rare canary, shot (#2561): a run of whistled notes and a trill. */
  canarySong(at: Placement | null): void
  /** Antarctica's ice shelf breaks under the airtime crest (#1384): a boom and the ice splitting. */
  iceBreak(at: Placement | null): void
  /** Ocean's Rogue Wave stands up (#1375): its roar, rising to the crest the car tops, and the lip's crash. */
  rogueWave(): void
  /** Inferno's Overflow (#1386): a deep rumble swelling under the music as the lava starts to rise over the plain. */
  overflowRumble(): void
  /** A jellyfish charged (#1374): its chime, a step higher at its second charge. */
  jellyCharge(charge: number): void
  /** A jellyfish popped at full charge (#1374). */
  jellyPop(): void
  /** The Golden Blimp's tow (#1891): the catch, the hatch, the set-down, the hook let go, the crash. */
  tow(cue: TowCue, at: Placement | null): void
  /** Every frame of a level: the cable's creak and strain while the car hangs on it (false stops it). */
  towStrain(on: boolean): void
  /** Long-lived nodes, the wind's, rumble's and roar's included: must not grow while playing. */
  nodeCount(): number
  /** e2e: kills since load that reached the audio engine (not throttled, not refused a voice). */
  killsPlayed(): number
  voices(): VoiceStats | null
  /** With `level`: only if no menu has asked for its own sounds since. */
  dispose(level?: string, variant?: RideVariant): void
}

type ArcadeModule = typeof import('./arcade/engine')
const importArcade = lazyChunk(() => import('./arcade/engine').then((m) => m.themesReady.then(() => m)))

/** Loaded on first use, after the first gesture; a failed load is tried again by the next `prepare` (#823). */
export function loadArcade(): Promise<ArcadeModule> {
  return importArcade().then((m) => {
    if (active === pendingArcade) active = m.arcadeSfx
    return m
  })
}

const silent = () => {}
/** An engine silent but for `own`: every other play function is a no-op. */
export const silentBut = (own: Partial<SfxEngine>): SfxEngine =>
  new Proxy({ nodeCount: () => 0, killsPlayed: () => 0, voices: () => null, ...own } as SfxEngine, { get: (e, id) => e[id as keyof SfxEngine] ?? (typeof id === 'string' && id !== 'then' ? silent : undefined) })
/** A mix render's music-only stem. */
export const silentSfx = silentBut({ prepare: () => Promise.resolve() })

/** Until the arcade chunk has loaded. */
const pendingArcade = silentBut({ prepare: (...args) => loadArcade().then((m) => m.arcadeSfx.prepare(...args)) })

let active: SfxEngine = pendingArcade

export function sfx(): SfxEngine {
  return active
}

/** A failed bake drops the level's sounds, never the page; the promise never rejects. */
export function prepareSfx(...args: Parameters<SfxEngine['prepare']>): Promise<void> {
  return active.prepare(...args).catch((e) => dropSound('sfx prepare', e))
}

let listener: THREE.Camera | null = null
let side = 1
const _local = new THREE.Vector3()
const _placement: Placement = { pan: 0, cutoffHz: 20000, wet: 1 }

/** `mirrored`: the rider sees the camera's view left for right (`combat/mirror.ts`), so a sound pans to its other side. */
export function setSfxListener(camera: THREE.Camera | null, mirrored = false): void {
  listener = camera
  side = mirrored ? -1 : 1
}

/** One shared object; null without a listener. */
export function placeSound(position: THREE.Vector3 | null | undefined): Placement | null {
  if (!position || !listener) return null
  _local.copy(position).applyMatrix4(listener.matrixWorldInverse)
  const persp = listener as THREE.PerspectiveCamera
  const tanHalfV = Math.tan(THREE.MathUtils.degToRad((persp.fov ?? 60) / 2))
  return spatial(side * _local.x, _local.z, tanHalfV * (persp.aspect ?? 1), _placement)
}
