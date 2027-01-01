# Score format

The plain-text score format the game's music engine plays (`src/audio/scrim/`). It is the
Scrimshaw format, ported from [Scrimshaw Jukebox](reference/README.md) (simonw/tools
`5fc8e8b`, Apache-2.0). The Sound designer owns this file and records every extension
here.

The original prompt, `reference/scrimshaw-llm-prompt.md`, is the full reference for the
syntax, and **everything in it holds unchanged**: settings, `voice` lines and options,
patterns, `from` / `mute`, melodic and drum bars, chords, dynamics, slides, `%` `_` `=`,
`play` / `loop` with `+N` / `*N`, and every instrument. The port's compiler is pinned to
the original by `src/audio/scrim/score.test.ts` (identical timelines for all six demo
scores, identical error messages). To compose a score for the game, give an LLM
`COMPOSER-PROMPT.md`.

## In one screen

```
title    Midway Rush
tempo    156          # BPM
beats    4            # beats per bar
steps    2            # steps per beat: every bar holds beats × steps = 8 steps
reverb   0.22

voice lead   organ     vol=0.75 pan=-0.1
voice skank  accordion vol=0.35 pan=0.3 center=A4 gate=0.5
voice tuba   tuba      vol=0.8  oct=1
voice kick   kick      vol=0.85

pattern A
lead  | C5 A4 C5 F5- E5 F5 A5 | G5- E5 C5- E5 G5 E5 |
skank | .- [F]- .- [F]- | .- [C]- .- [C]- |
tuba  | F2- C2- F2- C2- | C2- G1- C2- G1- |
kick  | x... x... | % |

play intro
loop A B
```

A note is a step plus one per dash (`D5---` is 4 steps), `.` is a rest, `[Dm7]` a chord
voiced around the voice's `center`, `x X o .` a drum lane. Every bar must add up to
`beats × steps`; the compiler names the line and the count of any bar that doesn't.

## What ShooterCoaster adds or changes

| What | Original | ShooterCoaster |
|---|---|---|
| Where scores live | pasted into the page | `src/audio/scores/<id>.scrim`: `title`, one per level id (`level1`…), `results-win` and `results-lose`. `scores/index.ts` lists the title and the results cuts; a level's score is in its world's chunk (`biomes/<biome>/scores.ts`, #2684) |
| Theme options | — | `scores/themes/<slot>.<name>.scrim`: candidate themes for a slot (none now; the folder is read by glob, so an option only adds files and their `SCORE_KEYS` rows). #1430 ended three-option rounds: a world's rescore replaces its default (level 10's, #1243, deleted #1178's `ghosttrain`, `canary` and `shaft`), so no new options are planned. `?theme=<name>[,<name>]` plays each named option in its slot's place (`themesFromQuery`, `scoreIdFor`; each option is a lazy chunk fetched only then, so it costs players nothing, #1229), arcade SFX included (each option has its own `SCORE_KEYS` entry); the default never changes. Render one with `--music <slot>.<name>`, or in a level's mix with `--mix <level> [--boss] --theme <name>` |
| Night takes | — | `scores/night.ts` (#2471): a Night Ride plays `<level>.night`, the day's score text with that level's `NIGHT_RULES` written in: tempo, swing and reverb, voices handed to another instrument, bars rewritten. Levels 1, 2 and 3 have one; any other world plays its day score at night. Render one with `--music <level>.night` or `--mix <level> --night` |
| Where it plays | its own `AudioContext`, to the speakers | the game's one `AudioContext` (`AudioEngine.ts`), into its own stereo music channel (`scoreChannel`): music volume, the slow-mo low-pass duck, the pause mix and the master limiter apply |
| Mix bus | `jukebox` voicing: master 0.72 → +2 dB low shelf @180 Hz → −2.5 dB high shelf @7.5 kHz → compressor (−15 dB, 3.2:1) → limiter (−3 dB) → out 1.0 (≈ −9.5 LUFS) | `game` voicing (`GAME_VOICING` in `synth.ts`): 24 dB/oct high-pass at 32 Hz first, the same EQ and compressor, then a −6 dB limiter and out 0.53, so a score lands at −18…−16 LUFS through the music channel with true peaks near −9 dBTP. Each voice's panner takes a mono voice up to stereo before panning (`upmixPanner`: no 3 dB centre dip), as the scores were mixed (#416) |
| Track changes | stop with a 60 ms fade | 1 s crossfade on a `musicBus` gain |
| Pause | — | a paused run holds its score where it is (`pauseScore`) and resumes from that song position |
| Results | — | the results screen crossfades to one of two results scores, picked by the run's stars when the phase starts (`scores/resultsCut.ts`, #792): `results-win` (a rising fanfare, then a full loop) for 2 or 3 stars, `results-lose` (a soft falling figure over a plagal minor cadence, then a sparse loop) for 0 or 1; Replay crossfades back to the level's |
| Loading | — | the engine and scores are a separate chunk, loaded after the first gesture unlocks audio |
| Plucked strings | built on demand, `warm()` in idle slices | the same; a track warms its whole score when it starts (the countdown, for a level) |
| Randomness | `Math.random` | the same in play; offline renders seed it (`createRng`), so the original page and the port render the same score near bit-identically (`renders/parity-*`) |
| Instruments | 38 melodic, 27 drums | the same, plus the arcade palette below (12 melodic, 7 drums) |
| Intensity layers | — | `layer=base\|drums\|lead\|frenzy` on a voice (untagged = `base`): the level's music follows the combo tier, then `chain25\|chain50\|chain75\|chain100` for a long chain (see below) |
| Boss section | — | `boss X Y` (a loop, like `loop`) and `sting S` (once, like `play`) on a level score (#598): on `boss:spawn` `LevelAudio` moves the score to the boss loop at its next bar line (`player.ts` `playSection`, the bar line past the scheduler's look-ahead, so nothing of the old section overlaps it), on `boss:defeated` to the sting (every layer, like the intro) and then the loop from its top; a restart goes back to the loop. The same voices play every section (declare the boss's extra ones, e.g. an `orchhit`, with the others); every level score needs both lines, on the loop's bar length, its boss loop layered like the loop and a 2-bar sting (`scores.test.ts`; `lintRanges` and `lintLayers` cover them). A score without a `boss` line (a theme option) just keeps playing. Hear it: `npm run audio:render -- --mix <level> --boss` (`renders/mix-level{1,4}-boss`) |

Not there yet (a later issue): beat-quantised stingers. It gets a row here when it lands.

## Intensity layers

A level's score reacts to play. Tag each voice with the layer it belongs to; the game sets
the intensity from the combo tier, and each voice sounds once its layer is in. **`base` is the
whole song as it renders, tune included; the layers only add energy on top of it** (#415): a run
opens on `base` alone, and a lost combo takes the layers away again, so a tune in a higher layer
goes missing for most of a run.

| Intensity | Combo tier | Plays |
|---|---|---|
| 0 | 1× (and the run's start) | `base` (every untagged voice): the whole song, melody included |
| 1 | 2× | + `drums` |
| 2 | 3× | + `lead`: an added line (a doubling, harmony or counter-melody), never the tune itself |
| 3 | 5× FRENZY | + `frenzy`, and the score's low-pass opens |

```
voice skank  accordion vol=0.35 center=A4 gate=0.5   # untagged: base
voice tuba   tuba      vol=0.8  oct=1
voice lead   organ     vol=0.75                       # the riff: base
voice kick   kick      vol=0.85 layer=drums
voice xylo   xylophone vol=0.45 layer=lead            # doubles the riff two octaves up
voice saw    supersaw  vol=0.42 oct=1 layer=frenzy    # doubles the riff an octave up
voice fhat   hat909    vol=0.42 pan=0.4 layer=frenzy  # fills the hats out to straight eighths
```

- **The intro plays every layer**, whatever the combo: it is the countdown's fanfare. The
  loop opens on the run's intensity.
- **Changes land on the loop's beat lines.** A voice's level ramps over 50 ms ending on the
  beat, so nothing clicks and a layer coming in has its downbeat. A rise lands on the next
  beat; a lost combo drops one layer on the next beat and each further layer a bar later,
  so a lost FRENZY winds down over three bars instead of cutting to the bare base.
- **The low-pass ("the filter opens")**: a score with any `layer=` gets a 12 dB/oct
  low-pass after its voices, at 7 kHz below FRENZY; FRENZY opens it to 20 kHz over about a
  beat. A score without tags gets no filter and plays exactly as before (the parity tests
  and `renderOffline` run every layer).
- Every voice keeps playing its notes when its layer is out (silently), so a layer that comes
  in mid-phrase picks the phrase up where it is. The layers are each voice's own level gain:
  no extra nodes; the low-pass is one more per track.
- **Writing for layers**: `base` must carry the loop alone: the tune, bass and a harmonic
  pulse (it plays in every bar, `scores.test.ts` checks it), `drums` the groove, `lead` what
  joins the tune at 3× (an octave doubling, a harmony, a counter-melody, stabs), and `frenzy`
  the lift: double-time hats, an extra lead an octave up or a counter-line. `lintLayers`
  (`scrim/lint.ts`, run on every score by `scores.test.ts`) fails a pitched voice in a higher
  layer that plays higher than every base voice (by its loop's mean top note) without doubling
  one base voice note for note.
  The compressor holds the music's loudness nearly level as layers come in (level1:
  −16.6 LUFS on base, −17 at FRENZY), so the layers add density and brightness, not volume.
- Hear them: `npm run audio:render -- --music level1 --layers <0..7>`
  holds one intensity; `--layers ramp` climbs to FRENZY and loses the combo
  (`renders/music-level1` is the ramp, `music-<id>-base` holds 0 for each level,
  `music-level1-{full,frenzy}` hold 2 and 3).

### A long chain (#2724)

FRENZY comes at 15 links, about 6 s into a good run. Past it, each milestone of the chain (`combat/comboMilestones.ts`)
is one more intensity step with a layer of its own:

| Intensity | Links | Plays | level1: the parade | level3: the beach | level7: the live band |
|---|---|---|---|---|---|
| 4 | 25 | + `chain25` | the crowd claps between the snares | rimshots down a long echo | a ride cymbal |
| 5 | 50 | + `chain50` | a brass counter-melody under the organ | backing singers on the two chords | a low clarinet line |
| 6 | 75 | + `chain75` | nothing | nothing | nothing |
| 7 | 100 | + `chain100` | a drum line: a snare and a timbale | a steel pan's arpeggios | trembling film strings |

```
voice claps  clap   vol=0.85 pan=0.15  layer=chain25
voice march  brass  vol=0.44 pan=-0.25 layer=chain50
```

- A rise lands on the next beat with the same 50 ms ramp as any layer. A lost chain drops every chain layer together
  with `frenzy` on the next beat, then winds down as a lost FRENZY does.
- A milestone a score has no part for changes nothing, and a score with no chain layer never steps past FRENZY.
- **Write chain parts in the loop only, in every bar of it**, so a milestone is heard at once and the intro, the boss
  section and the sting stay as they were: the peak has the stage to itself (`scores.test.ts` checks both). After the
  sting the loop comes back with whatever the chain has earned.
- Pitched chain parts stay under the tune (`lintLayers`). No two worlds grow the same way.
- A night take carries the day's chain parts, on its own instruments where `NIGHT_RULES` says so.
- Hear it: `--music <level> --layers chain` (FRENZY, then 25, 50 and 100 links, then the chain lost;
  `renders/music-level{1,3,7}-chain`, with `-before` as it was), or `--mix <level> --links 100` for the kills over it.

## Instruments

Every instrument the synth plays. `src/audio/scrim/palette.test.ts` checks this list
against the synth and the compiler both ways, and the ranges below against `lintRanges`.

`oboe`, `bassoon`, `rain`, `clave`, `guiro` and `tomhi` are in `src/audio/scrim/spareInstruments.ts`, which only
`npm run audio:render` loads: a game score that uses one moves it to `synth.ts` first (`scores.test.ts` checks).

From Scrimshaw, unchanged (`reference/scrimshaw-llm-prompt.md` says what each one is;
their ranges are in `scrim/lint.ts`):

- Melodic: `steeldrum` `marimba` `vibes` `celesta` `glock` `xylophone` `musicbox` `bell` `organ` `pipe` `harpsichord` `strings` `pizz` `fiddle` `harp` `guitar` `banjo` `upright` `flute` `clarinet` `oboe` `bassoon` `accordion` `trumpet` `brass` `horn` `tuba` `choir` `voices` `pad` `fretless` `synbass` `timpani` `chip` `sine` `square` `saw` `triangle`
- Drums: `kick` `snare` `rim` `hat` `ohat` `ride` `crash` `clap` `conga` `tumba` `bongo` `bongolo` `timbale` `bodhran` `shaker` `tamb` `clave` `block` `cowbell` `guiro` `tri` `tomlo` `tommid` `tomhi` `gong` `thunder` `surf`

### Arcade palette

ShooterCoaster's own electronic and orchestral instruments, added for the first arcade direction; the
world sound table in `SOUND-BIBLE.md` says which worlds use them, and lists the ones still missing. Pure
Web Audio synthesis, each note's nodes disconnected when it ends. Levels are calibrated
against the nearest original instrument (the arcade one sits 0–3 dB louder at the same
`vol`). Hear them in `renders/palette-melodic.mp3`, `palette-drums.mp3` and
`palette-groove.mp3` (scores in `palette/`; `npm run audio:render -- --score
docs/audio/palette/palette-groove.scrim --chain game` renders one through the game's music chain).

| Instrument | Kind | Range | What it is | Defaults and `bright` |
|---|---|---|---|---|
| `fmbass` | melodic | E1–D4 | 2-operator FM bass: sine carrier, sine modulator at 3× (harmonics 1, 2, 4, 5, 7…, no DC). The index jumps on the attack, more with velocity, and falls in ~55 ms: a slap, then a round tone. Write it in octaves 2–3 | reverb 0.05. `bright` scales the FM index and the 2.4 kHz low-pass |
| `supersaw` | melodic | C3–C7 | Seven saws (centre plus ±11, ±23, ±37 cents, the sides panned ±0.55) through a low-pass that snaps open in 20 ms and settles; 140 Hz high-pass; late vibrato. The lead of the title brief | reverb 0.3, attack 6 ms, release 0.18 s. `bright` scales the filter's peak and sustain |
| `distguitar` | melodic | B1–E5 | Saw + square into the voice's own amp: 110 Hz high-pass, asymmetric tanh drive (4× oversampled), 24 dB/oct high-pass at 56 Hz, under a drop-tuned B1 (#1513; no DC, no difference-tone rumble), then a cab (−4 dB at 520 Hz, +3 dB at 1.9 kHz, low-passes at 4.6 and 6.2 kHz). A voice's notes share one amp, so `E2+B2` is a real power chord. `gate=0.5` for chugs; a muted note (`'`) is low-passed at 650 Hz before the drive, a palm-muted chug | reverb 0.15. `bright` scales the cab low-passes |
| `orchhit` | melodic | C2–C6 | Orchestra stab: two brass saws, two string saws an octave up, a square an octave down and a bow-noise burst. Fixed ~0.5 s decay whatever the length; play chords (`E4+G4+B4`, `[Em]`) | reverb 0.4. `bright` scales the attack's filter |
| `synbrass` | melodic | E2–E6 | 90s synth brass: two saws (±7 cents) and a sub square, a 3% scoop into the pitch, a resonant filter that swells over 70 ms; late vibrato. Stabs and pads | reverb 0.25, attack 25 ms, release 0.14 s. `bright` scales the filter swell |
| `riser` | melodic | C3–C7 | Transition sweep as long as the written note: band-passed noise plus a saw climbing from half the note to 8× it, getting louder, cut at the end. `C6-------` is a one-bar riser at 8 steps | reverb 0.45. `bright` scales the top of the sweep |
| `downlifter` | melodic | C3–C7 | The riser backwards: starts loud at 8× the note and falls to half of it over the written length | reverb 0.45. `bright` scales the start of the sweep |
| `vocoder` | melodic | C3–C6 | Robot voice (#1053): a saw and a square, no vibrato, through four formant band-passes that glide "oo" → "ah" in the note's first 120 ms, plus a little high-passed buzz. A talking lead or stabs | reverb 0.18. `bright` raises the vowel it lands on and the buzz |
| `reese` | melodic | E1–E4 | Reese bass (#1053): two saws ±19 cents beating against each other under a low-pass that bites open on the attack, and a sine sub. Drum & bass; write it in octaves 1–2 | reverb 0.06. `bright` scales the filter's bite |
| `fmbell` | melodic | C4–C7 | Metallic FM bell (#1053): a sine carrier and a modulator at an inharmonic 3.5×, the index falling as it rings (~0.6 s at C5, longer lower down), and a 2.76× ping. Arpeggios, pings and a metallic lead | reverb 0.35. `bright` scales the index and the ping |
| `siren` | melodic | C4–C6 | City texture (#1053): a distant siren held for the written note, a triangle wailing from the note up a fourth and back every ~1.7 s, band-limited to 280 Hz–2.6 kHz and wet, fading in and out. One long note every few bars in base | reverb 0.5. `bright` scales the low-pass |
| `rain` | melodic | C4–C7 | City texture (#1053): rain hiss held for the written note, banded at 4–12× its pitch, with droplets ticking through it; fades in and out. Write it on the tonic (it counts toward the key) | reverb 0.4. `bright` scales the top of the band |
| `bigkick` | drum | — | Sine diving 210 → 60 Hz in 45 ms and settling at 50 Hz, damped by 0.3 s, with a knock and a click. Bigger than `kick`; keep the bass off its notes' lowest octave | reverb 0.04 |
| `gatesnare` | drum | — | Snare with a gated-reverb tail: dense noise held ~220 ms, then shut. Has its own room, so keep `rev` low | reverb 0.08 |
| `hat909` | drum | — | Tight, bright 909-style closed hat: more noise than ring | reverb 0.08 |
| `ohat909` | drum | — | The open version, ~0.6 s. There is no choke group: a closed hat doesn't cut it | reverb 0.12 |
| `clap909` | drum | — | Four quick taps and a short tail around 1.2 kHz | reverb 0.2 |
| `kick808` | drum | — | 808-style kick (#1053): a sine diving 150 → 52 Hz and booming at 48 Hz for ~0.45 s, with a click. Keep the bass off its notes | reverb 0.03 |
| `glitch` | drum | — | Bitcrushed glitch hit (#1053): a square chirp jumping octaves and a noise burst through a 3-bit staircase, ~70 ms | reverb 0.1 |

### World palette

The instruments the world sound table (`SOUND-BIBLE.md`, "What the table needs that the synth lacks")
asked for, built for levels 2–6 (#1435). Built like the arcade palette: pure Web Audio, every note's nodes
disconnected when its last source ends. Levels are calibrated against the nearest original instrument
(named in each row). Hear each one alone in `renders/palette/<name>.mp3` (scores in `palette/world/`,
`npm run audio:render -- --score docs/audio/palette/world/<name>.scrim --name <name> --out docs/audio/renders/palette`).
Drums read their lane's velocity: `o` (0.42), `x` (0.8) and `X` (1.05) can be different strokes, as below.

| Instrument | Kind | Range | What it is | Defaults and `bright` |
|---|---|---|---|---|
| `twang` | melodic | B1–E5 | Baritone guitar (level 2): a Karplus-Strong pluck, brighter-picked than `guitar`, a 1.3 kHz twang peak, through an amp tremolo (5.2 Hz, ±30 %) and the voice's own **spring tank** (both channel inserts, the tremolo running free across notes like an amp's; the tank: four dispersive all-passes in a 37 ms feedback loop, damped at 3.6 kHz). Calibrated against `guitar` | reverb 0.1 (the tank is its room). `bright` scales the pick and the low-pass |
| `whistle` | melodic | C5–C7 | A whistled lead (level 2): a sine scooping up 6 % into each note in 60 ms (not after a `~` slide), breath noise banded on its pitch, a slow wide vibrato (4.6 Hz, ±22 cents, after 0.25 s). Calibrated against `flute` | reverb 0.35, attack 40 ms. `bright` scales the breath |
| `melodica` | melodic | F3–E6 | Melodica (level 3): a 30 % pulse, a nasal +7 dB formant at 1.2 kHz, a breathy attack and a 1.5 % scoop into the note; a slight late vibrato. Calibrated against `accordion` | reverb 0.25, attack 25 ms. `bright` scales the 4.2 kHz low-pass |
| `glass` | melodic | C4–C7 | Glass harmonica (level 4): sine partials at 1, 2.01 and 3.02 swelling in over 80 ms, a twin 1.3 Hz above the fundamental beating against it, a long 0.5 s release. Hold its notes. Calibrated against `celesta` | reverb 0.5, attack 80 ms, release 0.5 s |
| `castanet` | drum | — | Castanets (level 2): wooden clicks (4 kHz band-passed noise and a 2.1 kHz knock, high-passed at 500 Hz so the onsets carry no sub) 4–9 ms apart: `o` two, `x` three, `X` a four-click roll over ~60 ms. Calibrated against `clave` | reverb 0.2 |
| `brush` | drum | — | Brushes on a snare (level 4, level 7's fills): `x` a swish (noise at 2–8 kHz, a 60 ms attack), `X` a brushed tap with a little body, `o` a stir sweeping up and back over ~350 ms. Calibrated against `shaker` | reverb 0.2 |
| `sleighbells` | drum | — | Sleigh bells (level 4): five inharmonic squares (2.6–5.5 kHz) and noise, high-passed at 4 kHz, shaken as four tiny hits over 56 ms and ringing ~0.3 s. Calibrated against `tamb` | reverb 0.3 |
| `anvil` | drum | — | Anvil (level 5, level 10): partials at 1, 2.76, 5.4 and 8.9 × 1.1 kHz (the lowest rings ~0.8 s), a hard hammer transient; `X` rings brighter. Calibrated against `cowbell` | reverb 0.3 |
| `syntomlo` | drum | — | Simmons-style synth tom (level 6): a triangle diving an octave onto 98 Hz over 150 ms, a noise burst and a touch of ring. Calibrated against `tomlo` | reverb 0.15 |
| `syntommid` | drum | — | The same onto 140 Hz. Calibrated against `tommid` | reverb 0.15 |
| `syntomhi` | drum | — | The same onto 196 Hz. Calibrated against `tomhi` | reverb 0.15 |
| `epiano` | melodic | E2–C6 | Rhodes (level 7, #1513): an FM tine (a 1:1 sine modulator whose index jumps with velocity, the bark, and falls in ~80 ms), a 14:1 bell ping on the attack, a long decay to 30 %; the voice's own autopan (3.1 Hz, ±0.5), a channel insert | reverb 0.2. `bright` scales the index and the ping |
| `mutetrumpet` | melodic | E3–C6 | Harmon-muted trumpet (level 7): the `trumpet`'s saw and opening low-pass, a 450 Hz high-pass, a narrow +9 dB cup at 1.5 kHz and a buzz on the attack. Made for `\` falls and `>` throws | reverb 0.25, attack 15 ms. `bright` scales the filter's peak |
| `vinyl` | melodic | C4–C7 | A record's surface (level 7), held for the written note (write it on the tonic): band-passed hiss wowing at 0.55 Hz, ~7 random clicks a second and the odd low pop | reverb 0.1, attack 50 ms. `bright` scales the 6 kHz low-pass |
| `logdrum` | melodic | C2–C5 | Slit log drum (level 8): a sine (a 3 % strike bend) and a 2.3× partial, gone in ~200 ms, a woody knock on the attack. Struck: the written length doesn't hold it | reverb 0.2. `bright` scales the partial and the knock |
| `talkingdrum` | melodic | C2–C4 | Talking drum (level 8): a membrane bent down 12 % onto each note in 40 ms, a 1.5× skin partial and a noise thump, held while the note is (squeezed), damped 40 ms after. A `~` slide bends it from the last note (`glide=` sets how fast) | reverb 0.2. `bright` scales the stick's slap |
| `drone` | melodic | C1–C4 | Dark-ambient drone (level 10): three saws (−9, 0, +8 cents) through a resonant low-pass drifting on a 0.05–0.2 Hz LFO; attack up to 1.5 s (30 % of the note), 1.2 s release. One long note per phrase | reverb 0.45. `bright` scales the low-pass and its drift |
| `scratch` | drum | — | A record scratched (level 7): a saw and noise band-passed together, swept up and back in pitch: `o` a push only (150 ms), `x` push and pull, `X` two quick strokes | reverb 0.1 |
| `shout` | drum | — | A shouted syllable (level 8, level 6's count): a saw (pitch varying ±3 % a hit, falling 15 %) and breath through two formants: `o` "ho", `x` "hey", `X` a louder, brighter "HEY". A gang is several `shout` voices panned apart | reverb 0.25 |
| `stomp` | drum | — | A foot on a wooden deck (built for level 9's jig, unused since #1757): a thud bending onto 95 Hz, low noise and a 1.1 kHz board knock | reverb 0.2 |
| `drip` | drum | — | A cave drip (level 10): a sine blip rising an octave in 20 ms (`o` ~800 Hz, `x` ~1.1 kHz, `X` ~1.5 kHz, ±10 % a hit), its tail left to the room | reverb 0.7 |
| `heartbeat` | drum | — | Lub-dub (level 10): soft thumps at 64 Hz, then 54 Hz 120 ms later, each with its octave so a phone speaker hears it | reverb 0.1 |
| `whip` | drum | — | Whip (level 2's turnarounds and sting): a ~3 ms high-passed crack, then noise band-passed from 8 kHz sweeping down two octaves in 50 ms, high-passed at 1.2 kHz so it carries no low end; ~80 ms in all. `o` a flick (no crack, from 5 kHz), `x` a crack, `X` a full crack with a longer tail. Calibrated against `snare` (same true peak at the same `vol`) | reverb 0.25 |

#1513's rows are levelled by their demos' renders through the game's chain (`renders/palette/`), not against an
original instrument.

### Articulations and channel effects (#1513)

Marks a melodic note takes after its name, before or after its dashes (`D5/---`, `C5---'`), with `!` and `?`:

| Mark | What it does |
|---|---|
| `'` | **Mute**: the note cut to 110 ms, half as bright, over a low thud. On `distguitar` a palm mute (low-passed before the drive), on `guitar` and `twang` a dead chop (the string damped at once) |
| `/` | **Scoop**: the note starts three semitones under and rises in 80 ms |
| `\` | **Fall**: from 40 % of the note, the pitch drops toward an octave below by its end (a trumpet fall; a whammy dip on `twang`). On a short note it waits for the pitch to settle (60 ms, an instrument's attack bend, or a scoop or slide's glide), and starts by 80 % of the note at the latest |
| `>` | **Echo throw**: the voice's echo send opens fully for the note (a dub engineer's throw); the voice gets an echo even without `echo=` |

Plucked instruments take falls and scoops on `twang` and `guitar`; `guitar` never takes a `~` glide, as in the original
(a slide into a muted, falling or plain `guitar` note plays without it). Instruments that build their own oscillators follow falls and scoops. Drums take none of the marks: write
a thrown drum hit in a voice of its own with `echo=`.

Voice options for a channel effect, each built only when written:

| Option | What it does |
|---|---|
| `echo=0..1` | A tempo-synced echo send, post the inserts below and before the voice's level (so layers fade it too); its loop is band-limited (300 Hz – 2.8 kHz), like a tape echo |
| `delay=` | The echo's time in steps (default 3: a dotted eighth at `steps 4`), of the section playing: a pattern, boss loop or sting at another `tempo=` or `steps=` re-times the echo at its first note on that voice (the delay glides there in ~30 ms, like a tape motor) |
| `fb=0..0.85` | The echo's feedback (default 0.45) |
| `trem=<Hz>` | Amplitude tremolo; `tremdepth=0..1` (default 0.4) |
| `spring=0..1` | A spring tank (`twang`'s, #1435) on the voice: its wet level |
| `crush=2..12` | Lo-fi: a staircase of that many bits and a 4.5 kHz low-pass. It doesn't reduce the sample rate (no AudioWorklet), so there is no aliasing |

Inserts run in order: the instrument's own (`distguitar`'s amp, `twang`'s tremolo and tank, `epiano`'s autopan), then `crush`,
`trem`, `spring`; each stops and disconnects with the session.

Endings that slow to a stop (#1532), written on the `sting` line (or the `play` line: a section played once, never on a
looped `loop` or `boss` line), after its patterns: `sting S tapestop=3`.

| Option | What it does |
|---|---|
| `tapestop=<beats>` | **Tape stop** (level 7's sting): over the line's last `<beats>` beats the reels brake evenly to a halt. The notes' spacing stretches and their pitch falls with the speed, each note bending down through its length; drum hits fade with it. Half of the window's music is played: what the stopped tape never reaches is not |
| `windown=<beats>` | **Wind-down** (level 10's sting): a music box's spring running out. The speed eases off to half (an octave down), slowly at first, and five sixths of the window is played. Only the melodic voices wind down: drums (a heartbeat, a drip) keep their time |

Beats are the last section's (`beats 7` `steps 2` counts eighths). The section keeps its length, so the sting still ends on
its bar line and the loop comes back on time; a note under the slowing tape is played at its speed (`ScoreEvent.w`, the pitch
ratio at its start and end, which the synth follows like a fall). Instruments that bend falls bend with the tape; the
struck ones (`musicbox`, `marimba`…) step down note by note. Write the last notes you want heard into the window's first
half (a tape stop) or five sixths (a wind-down). A note that starts before the window and is held into it keeps its
full pitch while the rest slows: start a held pad inside the window if it should bend too. Demos: `palette/world/tapestop.scrim`, `windown.scrim`, rendered with
`npm run audio:render -- --score docs/audio/palette/world/<name>.scrim --chain game --sting --seconds 18 --name <name> --out docs/audio/renders/palette`
(`--sting` asks for the sting near the end, as a boss's defeat does).

## House rules for game scores

These are not enforced by the compiler; `src/audio/scores/scores.test.ts` checks the first two.

- **Compiles clean and in range.** No errors, and every note inside its instrument's
  useful range (`lintRanges` in `scrim/lint.ts`).
- **Intro once, then a loop.** Every score has a `play` intro and a `loop`.
- **Bass in octaves 2–3.** Write the line in octave 1–2 with `oct=1` on the voice, or
  write it an octave up. Anything under ~45 Hz costs headroom and reads as mud under the
  SFX; the game voicing cuts below 32 Hz anyway.
- **Leave the mids for SFX.** The gun and kill sounds live at 300 Hz–3 kHz.
- **Measure, don't guess:** `npm run audio:render -- --music <id>`
  renders a score through the game's chain and checks it against the sound bible's targets.

## Hearing and rendering it

- In the game: every score plays by default (title, levels, results), with the arcade SFX.
  Add `?theme=<name>` for a theme option during a listening round, comma-separated for
  options in different slots (`?theme=<name>,<name>`); with no options in
  `scores/themes/`, it does nothing.
- `npm run audio:render -- --music <title|level1..5|results-win|results-lose|<slot>.<name>>`: a score
  through the game's music chain (`docs/audio/renders/music-*`). Add `--seam` to start
  10 s before the first loop seam, so the render crosses it (a 32-bar loop is longer than a
  30 s render). A seam render starts inside the loop, which opens on intensity 0, so a score
  with `layer=` tags plays its base alone there: add `--layers 3` to hear every layer cross the seam.
- `npm run audio:render -- --score <file.scrim | vendored:1..6> [--engine port|original]
  [--voicing jukebox|game]`: one score alone through the port, or through the original
  page for comparison. Add `--chain game` to play a score file through the game's music
  chain instead, measured like a level's score (`--seam` works here too, and `--sting` asks for its sting near the end,
  then the loop again).
