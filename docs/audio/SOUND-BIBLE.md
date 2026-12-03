# Sound bible

What ShooterCoaster should sound like, and how we check it. The **Sound designer** owns
this file (`.claude/agents/sound-designer.md`). Direction comes from Alex
(29 Oct 2026). Rewrite it as the game's sound takes shape, but only Alex changes the
direction.

## Direction: arcade rail-shooter

Aim for late-90s Sega arcade cabinet energy (House of the Dead, Virtua Cop, Time Crisis;
OutRun for the driving feel). It should be punchy, melodic and confident, mixed so you
could hear it across a loud arcade. Every sound tells the player something.

- **Score:** hooky lead melodies you'd hum after one ride. Driving tempos (roughly 130–175
  BPM). Real chord progressions, with a key change or a lift every 16–32 bars. Big drums.
  Each level has one signature instrument colour.
- **SFX:** loud, short, satisfying and readable under the music. Shooting a target should
  feel like a pinball machine paying out.
- **Never:** muddy pads under everything, polite volume, random beeps, or anything that
  fights the player's attention.
- **Originality:** write *in the spirit of* the references. Never reproduce a real
  game's or song's melody, hook or chord-for-chord progression. That's a copyright problem,
  and hard rule 5 covers sound too: everything is our own synthesis.

## Per level (starting briefs: the sound designer turns these into demos for Alex)

**What the first round (#301) taught us.** Alex picked the most direct option in each slot: "Neon
Marquee" for the title (a supersaw hook in bar 1 over four-on-the-floor electronic drums), and he
kept "Midway Rush" for level1 (one fairground instrument on the riff, a skank and a bass that each
do one job, a rock beat). He passed on the grander fanfare and the gentler shuffle. So every level
option leads with its hook in the first bars of the loop, keeps one signature instrument on it,
drives at 134–176 BPM and lifts for its last 8 bars. The variety goes into the idea, not the polish.
Every option is also written in intensity layers, so the pick drops in as the level's score as it is.
**Layers only add (#415).** A level's `base` layer is the whole song as it renders, melody
included; `drums`, `lead` and `frenzy` add energy on top (the kit, a doubling or counter-line at
3×, the FRENZY lift) and never take the tune away. A run opens on `base` alone and a lost combo
falls back to it, so a melody tagged `lead` is silent for most of a run (level1's organ riff was,
until #415). `lintLayers` in `scores.test.ts` holds every score to it.

**Level 2–5 picks (#391).** Alex picked one of three options per world, and they are now
`src/audio/scores/level2…5.scrim`: level2 "Dune Rider" (F minor, 168, desert trance: harpsichord
ostinato through the Phrygian ♭II, supersaw hook), level3 "Lagoon Run" (G major, 150, steel-drum
calypso over marimba and a tumbao bass), level4 "Aurora" (D minor, 134, vibraphone over pizzicato and
choir, timpani), level5 "Hellgate" (C minor, 150, string ostinato, brass and horns in octaves, gong).
He took the most Neon-like, the sunniest, the calmest and the most "final boss" option, and passed
on both options marked closest to their brief (`sidewinder`, `glacier`): a level's theme can lean on
mood as much as on its biome's instruments.
Each keeps its hook in `base`: the doubling or stabs come in at 3×.

| Level | Biome | Brief | Signature colour |
|---|---|---|---|
| Title | Theme park at night | Attract-mode theme: the game's main hook inside the first 4 bars, a 1–2 bar intro that says "press start", then a 32-bar loop (≈ 45–50 s) with a lift. Gated snare and big electronic drums | supersaw lead + gated snare |
| level1 | Theme Park | Carnival meets arcade rock. Major key, bouncy, bright: a fairground instrument carries the riff (calliope pipe, drawbar organ, xylophone), rock drums and FM bass drive it, and the loop lifts for its last 8 bars | calliope/organ riffs over rock drums |
| level2 | Desert | Driving, sun-bleached. Harmonic minor (the ♭6 to leading-tone step, a major V) or a Phrygian ♭II. A darbuka rhythm (maqsum, saidi) on tumba doum and bongo tek sits in the base layer, over a straight kick | twangy guitar or a reed (oboe), darbuka-style percussion |
| level3 | Ocean | Fast, open, surf-rock energy with a sparkling top. Wet guitars (high `rev`), a `surf` wave every 4–8 bars in the base layer, offbeat strums, and a bright top line (tremolo picking, steel drum, glockenspiel) | spring-reverb guitar, steel drum, sea wash |
| level4 | Antarctica | Glassy and tense but still driving. Minor key, crystalline: mallets an octave or two up, pads quiet and high (they fill the SFX mids fast), and a hard bigkick so it never floats | bells, celesta, icy pads with a hard kick |
| level5 | Inferno | Heaviest level, the boss-rush mood. Low and fast, but with gaps in the low end: the bass follows the guitar's chug rhythm instead of droning, and double-kick sixteenths stay in fills, or kick, bass and chug blur into one wall below 250 Hz | distorted guitar, choir stabs, timpani, orchestra hits |
| level6 | Climbing Gym | Alex's own climbing gym in New York (#513): urban, a little grimy and funny, arcade-bright. Rats, spotted lanternflies and dust bunnies to shoot, climbers not to; the Medusa of the Starr for the finale. Faster than the Desert, less sinister than the Inferno; bouncy and percussive (909 claps and kit), a plucky hook that could be chalk-slapping hands; leave room for a boss section later | a plucky supersaw, FM-bass or mallet hook over 909 claps |
| level7 | Neon Metropolis | A futuristic neon city at night, from the first bar (#1053): skyscrapers, traffic far below, hover drones and billboard bots, a police helicopter for the finale (its boss section chops like a rotor). Sixteenth-note sequenced arpeggios, machine-tight basslines, robotic and electro sounds (formant stabs, metallic FM bells and pings, glitchy bitcrushed hits) and city texture in base (a distant siren, rain hiss). **Never the title's signature**: no supersaw lead, gated-snare backbeat or four-on-the-floor bigkick under a big synth hook | vocoder, FM bells, reese or FM bass, 808 and glitch kit, siren and rain |
| level8 | Jungle Ruins | An arcade jungle adventure (#1182): deep greens, wet stone, a stepped temple, a waterfall, rope bridges; toucans, spider swarms and carnivorous plants, a stone temple guardian for the finale. Hand drums (conga, tumba, bongo, woodblock) and marimba over a driving bass, a heroic brass line for the temple, layers that build. Minor and modal, never level3's sunny calypso (its steel drum, major key and tumbao). The boss section is heavy, stone and ritual: timpani, low toms, a gong, orchestra hits and a choir, the hook turned Phrygian | marimba and hand drums, heroic brass, timpani and gong for the guardian |
| level9 | Sky Harbour | A harbour of floating islands above a sea of cloud at dawn (#1170, #1177): brass-and-timber piers, mooring masts and airships, a lighthouse, windmills, waterfalls pouring off the islands; kite raiders and storm puffs, the Storm Roc rising out of the cloud sea for the finale. Bright and soaring, wind and brass, a harbour's sea-shanty swing at arcade tempo; a riser gust of wind in base. Never level8's flute and 12/8 or level3's steel drum. The boss section is a storm: thunder, timpani, orchestra hits and a choir, the hook turned Phrygian | picked: "Lighthouse Gale" (#1230), an oboe hook over driving strings and a galloping tom, thunder for the Roc |
| level10 | Haunted Mine | A runaway mine train through a haunted mine (#1171, #1178): lantern-lit shafts, timber trestles, a crystal cavern and an underground lake; bats, ghost lanterns and skeleton miners on carts, the Mine Wyrm bursting out of the cavern wall for the finale. The game's dark ride: minor key, an organ or harpsichord over a driving rail rhythm (the wheels on the joints), a music-box motif, clanking percussion (anvil, pickaxe, chains) and ghostly wails. Never level5's distorted guitar wall or level8's 12/8. The boss section is rock and ritual: timpani, low toms, a gong, orchestra hits and a choir, the hook turned Phrygian | organ or harpsichord, a music box, rail clatter and anvil clanks |
| FRENZY (5× combo) | any | The level's track lifts: double-time hats, extra lead layer, filter opens (the score's `frenzy` layer: `SCORE-FORMAT.md`, "Intensity layers") | same as the level, brighter |
| Boss / finale | any | A variation of the level theme, darker and louder | the level's colour + orchestra hits |
| Results | any | 3–6 s jingle: rising for 2–3★ (`results-win`), flatter for 0–1★ (`results-lose`, #792), then a calm loop | bells + brass |

**Climbing Gym pick (#565).** Alex picked "Uptown Local" (`subway`) from the three options of #456, now
`src/audio/scores/level6.scrim`: street funk in E minor at 172, an FM slap-bass riff with a chromatic rat run carries the
hook under synth-brass stabs and a guiro scratch over a broken beat; a square wave doubles the riff two octaves up at 3×,
and the last 8 bars lift a minor third. He took the grimiest and darkest option, and passed on the most Neon-like
(`chalkup`) and the funniest (`lanternfly`). Its Medusa boss section turns the riff E Phrygian (F natural, a B♭ tritone)
under E minor / F major stabs, orchestra hits in base and a hissing guiro, with the brass taking a line of its own in its
second half; the sting is an E major chord (#566).

**Every level's score sounds like its own world (#900).** Alex turned down all three options of the first Neon Metropolis round (#868: a supersaw night drive, a synth-brass rock hook, a square-wave house tune): *"they all sound similar to the theme song… Songs for levels need to adapt to what the level is about."* The brief had asked for the title's own colours, so every option came out a variation on "Neon Marquee". A level's theme follows the house rules (hook first, 134–176 BPM, a lift, layers, a boss section) but takes its genre, lead instrument, kit and texture from its world, and none leads with the title's signature (a supersaw hook over a four-on-the-floor bigkick, gated snare and FM bass).

**Neon Metropolis pick (#1066).** Alex picked "Neon Noir" (`noir`) from round 2 (#1053), now `src/audio/scores/level7.scrim` (#901): a dark sequencer piece in G minor at 152, a metallic FM-bell hook over a sixteenth saw arpeggio and a galloping synth bass, rain hissing under the whole loop, a siren far off in the B section and a half-time kit; the last 8 bars lift a semitone. He passed on the electro robot funk (`robot`) and the drum & bass (`undercity`): the darkest, most cinematic option again, as with level6. Its police-helicopter boss section turns the hook G Phrygian (A flat) over a chopped bass rotor, a tom rotor and orchestra hits, the siren every other bar; the sting is a G major chord. The round's city voices (`vocoder`, `reese`, `fmbell`, `siren`, `rain`, `kick808`, `glitch`: `SCORE-FORMAT.md` "Arcade palette") stay in the palette for later scores.

**Jungle Ruins pick (#1198).** Alex picked "Stone Idol" (`idol`) from the three options of #1182, now `src/audio/scores/level8.scrim` (#1199), so Jungle Ruins no longer borrows the Ocean's score: a ritual gallop in 12/8, F-sharp minor at 138 dotted quarters, a wooden flute hook over rolling triplet marimba, a galloping synth bass and a 12/8 bell pattern on woodblock with tumba, congas and shaker; a horn answers the flute in the B section, brass chord stabs come in at 3x and the last 8 bars lift a tone. He passed on the adventure-film march (`expedition`) and the marimba chase (`canopy`): the darkest, most ancient-sounding option, as with level6 and level7, and the only triplet feel in the game. Its temple-guardian boss section turns the hook F-sharp Phrygian (G natural) under timpani, a low-tom ritual beat, orchestra hits, a gong and a choir; the sting is an F-sharp major chord.

**Sky Harbour pick (#1230).** Alex picked "Lighthouse Gale" (`gale`) from the three options of #1177, now `src/audio/scores/level9.scrim` (#1231), so Sky Harbour no longer borrows level1's score: a windswept chase, B minor at 148, an oboe carrying the hook in long soaring phrases over sixteenth-note driving strings, a synth bass, a galloping low tom and a shaker, a high choir far behind and a wind gust every eight bars; the B section climbs with the oboe an octave up, a horn doubles it at 3x and the last 8 bars lift a tone, to C-sharp minor. He passed on the sea shanty (`shanty`) and the trumpet march (`armada`). Its key sits an octave low (`SCORE_KEYS` tonic 59, B3) on purpose: at a higher tonic the kills baked above the music by more than the mix wants (#1177, #1229). The Storm Roc's boss section turns the hook B Phrygian (C natural) under thunder, timpani and orchestra hits; the sting is a B major chord.

**Picked themes (#301):** the title is "Neon Marquee" (A minor, 160, supersaw hook over a
four-on-the-floor bigkick, gated snare and FM bass; the lift replays the hook a tone up). level1
stays "Midway Rush" (F major, 156): keep its character (organ riff, accordion skank, oom-pah tuba
over a rock beat) in any polish. Levels 2–5 get their own listening round.

## Mix targets (starting numbers: tune with a decision entry)

These are measured on offline renders, at default settings, with nothing else playing:

| What | Target |
|---|---|
| Music bus alone, integrated | −18 to −16 LUFS (it sits under SFX) |
| Full game mix in a busy combat moment, short-term max | ≈ −14 LUFS |
| True peak, master | ≤ −1.0 dBTP; no clipped samples |
| Single SFX (gun, kill) | peak ≥ 6 dB above the music around it (each kill of a `--mix` render against the same mix rendered without SFX, ±0.3 s); gun ≤ 150 ms to silence (−60 dB) |
| Low end | nothing below 30 Hz; kick and bass don't mask each other (check the spectrogram) |
| Stereo | lead and kick centred; pads, hats and percussion spread; mono-compatible |
| Loop seams | no click, gap or level jump at the loop point (render across it and check) |
| Cuts (a stolen voice, a graph swapped for a new level's room) | no click: the level drops at most 15 dB in any 1 ms (`clickMax`; `audio:render -- --launch <level>` checks the launch blip under the bank swap) |

## Rules for SFX

- Each weapon has its own identity: a transient (click/crack), a body (pitched thump or
  noise) and a tail. Auto-fire stays readable at its fire rate and doesn't smear.
- Hits and kills escalate with the combo tier (see `src/audio/sfxDesign.ts`).
  FRENZY gets its own entry sting and a looping lift.
- Musical SFX (stingers, results jingle, wave tell) play in the current key, quantised to
  the beat or bar.
- Ducking: big moments (boss entry, FRENZY, the results reveal) briefly duck the music.
  Gunfire never does.
- Keep a voice budget with priority stealing; no sound may grow the node count without
  bound. The smoke test checks the node count on the phone run, and the arcade engine's
  budget under `audioBurst(64, 32)`.
- The arcade engine (`src/audio/arcade/`, the only SFX engine since #416) bakes every one-shot from the score
  engine's own instruments when a level starts, so SFX and music share one palette and key.
  Positional: kills and hits pan with the enemy's place on screen and dull with distance (their louder channel keeps
  its level wherever they pan, so a kill at the crosshair is not 3 dB down: `panGain`); so do the
  boss's arrival, hits and defeat. A far sound is wetter (`SPATIAL.farWet`). Each biome has its own
  room on the SFX send (`BIOME_REVERB`): the desert's slapback off the dunes, the open sea's air with
  next to no early reflections, the volcano's cavern behind a long pre-delay, the Gym's dense hard hall.
  Guns stay dry.

## How we check sound, since no agent can hear

1. **Render offline** with `npm run audio:render` (music, an SFX sheet or a scripted
   combat mix; see CLAUDE.md "Commands"). `npm run audio:check` measures any file.
2. **Measure** loudness (integrated, short-term max, LRA), true peak, clipping, the
   loop-seam level jump, and band energy (sub / low / mid / high). Compare against the
   targets above and against the previous render; `BASELINE.md` has the starting point.
   The targets live in code too (`scripts/audio/metrics.mjs`): change both together.
3. **Look** at the spectrogram PNG: masking, mud, harsh highs, dead air.
4. **Lint** every score: it compiles, every bar adds up, and every note is inside its
   instrument's useful range.
   **No twins** (#1434, steering #1430): `src/audio/scores/variety.test.ts` fingerprints every level score, the
   title and the theme options (`src/audio/scrim/variety.ts`: tempo and half-time feel, meter, the base layer's
   lead, the kit and its kick / snare / hat grid, the bass's density, the form, the boss section's instruments) and
   fails a pair under the twin line that `src/audio/scores/variety.baseline.json` doesn't list; that baseline only
   shrinks, and a rescore takes its level's pairs out. `npm run audio:variety` prints the distance matrix and the
   closest pairs with what they share.
5. **Publish for Alex.** Every audio PR commits short renders (≤ 30 s, MP3, 128 kbps)
   plus a metrics JSON to `docs/audio/renders/`, overwriting the same file names. The
   **How to listen** section of the PR links them. The weekly report links everything
   that changed that week.
6. **Alex's ear is the taste gate.** The first new theme for each level (and the title)
   needs his OK: the sound designer opens a `needs-alex` + `type:audio` listening issue
   with two or three options, and he closes it with his pick. Revisions after that ship
   on measurements, and he steers from the weekly report.
