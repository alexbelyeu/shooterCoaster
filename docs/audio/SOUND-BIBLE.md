# Sound bible

What ShooterCoaster should sound like, and how we check it. The **Sound designer** owns
this file (`.claude/agents/sound-designer.md`). Direction comes from Alex: 29 Oct 2026
(port Scrimshaw, make sound a strength) and 2 Dec 2026 (#1430, below). Rewrite it as the
game's sound takes shape, but only Alex changes the direction.

## Direction: one record per world (#1430)

Alex, 2 Dec 2026 (#1430): *"the music is all variations of the same thing. there is no
difference basically with the other levels, and it gets extremely tiring after a few levels.
The main theme is great, that doesn't mean the other level songs need to follow the exact same
pattern. Take the engine, give it to a music producer agent, and completely revamp our game
sound fx and music."*

So every world is its **own record**: its own genre, tempo and feel, meter, groove, lead
instrument, form, boss treatment and sound effects, produced the way that genre is produced. A
player riding level 3 after level 2 should hear a different band in a different room, not the
same song in a new costume. The **world sound table** below is the brief for each one.
(`STEERING.md`'s older "arcade rail-shooter style" line names a genre; #1430 overrides it.)

What every world still shares:

- **Arcade confidence.** Whatever the genre, it plays with intent and is mixed to be heard
  across a loud room: no polite volume, no muddy pads under everything, no random beeps,
  nothing that fights the player's attention. A sparse world (level 10) is sparse on purpose,
  not quiet by accident.
- **A mix that reads under gunfire.** Guns and kills sit at 300 Hz–3 kHz and always come
  through (mix targets below). Every sound tells the player something.
- **SFX that pay out.** Loud, short, satisfying, readable under the music; a kill should feel
  like a prize. Each world voices them in its own colour (the world briefs' SFX).
- **Originality.** Write *in the spirit of* a genre and its reference styles. Never reproduce a
  real game's or song's melody, hook or chord-for-chord progression. That's a copyright
  problem, and hard rule 5 covers sound too: everything is our own synthesis.

The title ("Neon Marquee") and level 1 ("Midway Rush") stay as they are: Alex called the main
theme great. Their rows describe what to keep.

## What was wrong (#1430)

The first rounds wrote one template into the rules and every score followed it: hook-first loops
in a narrow band of driving tempos, one signature instrument on the hook over a rock or electronic
kit, an A / B form that lifted a tone for its last 8 bars, a boss section that turned the hook
Phrygian over orchestral stabs and timpani, and a major-chord sting. In early Dec 2026 levels 2–9
ran within 40 BPM of each other, all but one in straight 4/4 (level 8's 12/8 was the exception),
and every boss section from level 1 to 9 used the same orchestral stabs; level 10 still borrows
level 5's score. The SFX are baked from one shared palette for every world. Each pick (#301, #391,
#565, #1066, #1198, #1230) was a fair choice among three options built on that template, so the
variety went into the colour, never into the record. #1242's three Haunted Mine options were the same template
again; #1430 rejected them, so don't build on them.

None of that is a rule any more. Epic #1432 rescores every world from its row below, and a variety
gate (#1434) fails a score that is another world's twin.

## The world sound table

One row per world. No two rows lead with the same instrument, and no two share tempo-and-feel and
meter. Tempos run from ~70 to ~190 BPM, any meter the score format plays (`beats` / `steps` /
`swing` in `SCORE-FORMAT.md`: 4/4, 3/4, 6/8, 12/8, 7/8), and a kit is never mandatory. A rescore
may change anything in its row, with the reason written into the row in the same PR, as long as
the table stays unique. The world briefs under the table add the form, the sting, the SFX colour
and the layers.

| World | Genre and reference styles | Tempo and feel | Meter and groove | Lead (no other world leads with it) | Boss treatment | How it differs from its neighbours |
|---|---|---|---|---|---|---|
| Title (keep) | Arcade synth-pop attract theme: late-90s cabinet, Eurobeat drive | 160, straight | 4/4, four-on-the-floor bigkick, gated snare, 909 hats | supersaw | none (no boss) | The only four-on-the-floor bigkick groove and the only supersaw lead: it is the game's logo in sound, so no world borrows its signature |
| level1 Theme Park (keep) | Carnival meets arcade rock: a fairground band over a rock beat | 156, straight eighths | 4/4 rock backbeat, oom-pah tuba, accordion skank | drawbar organ (calliope riff) | the riff's minor twin over orchestral stabs (keep: no other world uses them) | The one bright major-key rock song: the title's synths become a fairground band. Level 2 drops to ~100 and swings |
| level2 Desert (**built**, #1437: "Sundown Standoff", F minor) | Spaghetti-western desert rock: standoff film-score westerns, twang and surf-western guitar, mariachi trumpet | ~100, triplet shuffle (a lope, not a drive) | 4/4 swung eighths (`steps 2`, `swing 0.33`): a loping tom-and-rim gallop, castanet rattles, a whip on the turnarounds | twangy baritone guitar (tremolo, spring reverb), answered by a human whistle | **The standoff:** the band drops out to a tolling bell, a rattlesnake shaker and the whistle alone; a mariachi trumpet duel takes the tune over a slow gallop that builds back in | After level 1's straight rock it swings and slows to ~100, all wood and twang, no keys or synths. Unlike level 3 it is dry and sharp (slapback, not echo), and its triplets are a shuffle, not level 8's 12/8 ensemble |
| level3 Ocean (**built**, #1438: "Undertow Dub", A minor) | Island dub and roots reggae with a surf guitar's sparkle; sound-system mixing (the sparkle is the skank's spring tank, not a guitar lead of its own) | ~76, half-time one-drop (kick and rim together on beat 3) | 4/4 sixteenths, light swing (`swing 0.12`): offbeat skank chops, an organ bubble, the bass carrying the riddim | melodica | **The dub-out:** everything but drums and bass drops away, the melodica and skank come back only as echo throws with long feedback, the spring tank is kicked on the Kraken's hits, and the bass plays the riddim an octave down | The slowest tempo in the game and the only one built from space and echo. Level 2 is dry and swung; level 4 is in three with almost no low end |
| level4 Antarctica (**built**, #1439: "Ice Rink Waltz") | An ice-rink waltz: a Viennese salon waltz played on glass and celesta, a brushed jazz waltz under it | ~180, one-in-a-bar (a glide, not a march) | 3/4 oom-pah-pah (pizz bass on 1, strings on 2 and 3), brushes swishing, sleigh bells | celesta (with glass harmonica) | **The danse macabre:** the waltz breaks into hemiola (two against three) as the Yeti stomps, low pizz and timpani on the cross-beat, the glass harmonica bending out of tune, then the waltz snaps back for the sting | The only waltz and the only 3/4. After level 3's heavy sub-bass it has almost no low end; before level 5's wall it is transparent and light |
| level5 Inferno (**built**, #1440: "Slag Engine", C minor, drop-C guitar) | Industrial metal: machine-stomp riffs, anvils and sheet metal on the grid, a big choir on the chorus | 128, straight and mechanical (hard-quantised, no swing). Built at 128, not 132: level4's current 4/4 score is at 134, and 2 BPM apart the variety gate (#1434) paired them as twins; 128 stays clear of it until level4's waltz lands | 4/4 straight sixteenths: a stomping kick-snare grid, double kick only in fills, anvils on the backbeat | detuned chugging distorted guitar | **Doom half-time:** the tempo stays but the feel halves, the guitar drops to its lowest string and rings, the choir holds long chords, one anvil strike per bar | The only distorted guitar, metal grid and choir chorus. Level 4 is in three and transparent; level 6 has a funk pocket and no guitars |
| level6 Climbing Gym (**built**, #1441: "Rep Count", E dorian at 118) | 80s workout synth-funk: aerobics-video funk, gated drums, slap bass, synth brass (Alex's own New York gym, #513: grimy and funny) | ~118, straight sixteenths with a funk pocket | 4/4 drum machine: claps on 2 and 4, cowbell, synth toms, the slap bass's sixteenth ghost notes | slap bass (FM) | **The final set:** a cowbell count-off and the instructor's "one more!" (vocoder shout), the groove climbing a tone every 8 bars like a workout ladder, synth-tom fills on every turnaround | The only funk and the only bass lead. Level 5's grid is metal and guitar; level 7 is slower, swung and acoustic |
| level7 Neon Metropolis (**built**, #1442: "Rain on the Rhodes", G minor) | Noir trip-hop: a smoky jazz club sampled onto a dusty breakbeat, a city at night in the rain (#1053) | ~88, lazy swung sixteenths, behind the beat | 4/4 dusty breakbeat (a crushed kit), upright bass walking slowly, Rhodes chords, vinyl crackle | muted trumpet (harmon mute) | **Double-time breakbeat:** the helicopter's rotor chops the bass while the break doubles to drum & bass speed over the same slow harmony; a scratch and a tape stop cut it back | The only jazz harmony, swung sixteenths and acoustic upright bass. Level 6 is bright and straight; level 8 has no kit and no chords. Never the title's signature (no supersaw, gated snare or four-on-the-floor) |
| level8 Jungle Ruins (**built**, #1443: "Temple Drums", F sharp minor) | A 12/8 drum ensemble: West African and Afro-Cuban percussion traditions, log drums, marimba, a chant | ~112 dotted quarters, rolling triplets | 12/8 (`beats 4` `steps 3`): a bell timeline in base, log drums, tumba and congas, a talking drum calling; **no kit** | marimba (with log drums) | **Call and response:** the talking drum calls the guardian, the whole ensemble answers in unison hits and shouts, the calls get shorter and the answers louder until every drum plays the stone guardian's steps together | The only percussion ensemble with no kit and the only chant. Level 7 is a sampled breakbeat with chords; level 9 is a straight 172 drum & bass record with a flute |
| level9 Sky Harbour (**built**, #1757: "Flight Deck at Dawn", A major, the storm in A minor; replaced #1444's jig set, which Alex found "just OK, boring" on 7 Dec: the folk row is gone, so no world is a dance-tune set now) | Liquid drum & bass with a sky orchestra: rolling two-step breaks and a sub bass under harp arpeggios, a pad and a flute; the arc of a dance record (intro, glide, lift, drop, breakdown) | 172, straight sixteenths, rolling (the fastest groove in the game) | 4/4 two-step break (kick on 1 and the "a" of 3, snare on 2 and 4, ghost notes), a shaker's sixteenths in base; the break comes in with the combo | flute (with harp arpeggios) | **The storm front:** the dawn turns to A minor and the break drops to half-time (the snare on beat 3); brass carry the storm's figure over a held choir, the sub bass growls up its octave and back, thunder and a gong. Sting: three strokes of the harbour bell and the flute running up into A major | The only drum & bass, the fastest tempo and the only flute lead, bright and major after level 8's minor drums. Level 7's boss doubles its break to this speed under jazz chords for 8 bars; here it is the whole record, straight and major, and its boss goes the other way, to half-time. Level 10 after it has no tune for whole bars |
| level10 Haunted Mine (**built**, #1758: "Night Shift Express", C♯ minor; the redo of #1243's sparse 7/8 drone piece, "boring" in the 7 Dec playtest, #1736) | Ghost-train horror chase: 70s Italian prog-horror film scores (a band's ostinato under a lullaby), a cursed music box, a church pipe organ, found sound of the mine (rail clack on timber, drips, chains) | 176 eighths, straight and driving: a synth-bass gallop in sixteenths is the cart | 7/8 (`beats 7` `steps 2`, tempo counting eighths) grouped 2 + 2 + 3: the bass gallops (da-da-dum) on each group, a woodblock clacks the rail joints in base; drums add a low tom on the group heads, a rim crack, a rail anvil and chains | music box (the hook, over the pipe organ's held chords) | **The toccata:** the 2 + 2 + 3 turns round into 3 + 2 + 2 (the Wyrm's coils), the pipe organ takes the hook two octaves under the box, timpani and a gong pound it, the bass grinds C♯ against D, the shaft's alarm bell rings and the choir wails | The only 7/8, the only music-box lead and the only prog-horror ostinato: a minor-key chase with a hook. Level 9 before it is a major-mode folk dance in 6/8 |

### World briefs

The world's place in the game (from its level issue), then what the table leaves out: the
**form**, the **sting** (2 bars, on the boss's defeat), the **SFX colour** (kill family, room,
ambience bed; #1445, #1446 and #1447 build them) and how the **intensity layers** express the
genre.

- **Title** — The theme park at night, attract mode. Keep "Neon Marquee" (A minor, 160): a supersaw
  hook in bar 1 over a four-on-the-floor bigkick, gated snare and FM bass, a 1–2 bar "press start"
  intro, a 32-bar loop whose lift replays the hook a tone up. SFX: the menu's marquee-bulb blips.
- **level1 Theme Park** — Keep "Midway Rush" (F major, 156): the organ riff, accordion skank and
  oom-pah tuba over a rock beat, the A / B / lift loop, the F minor boss twin and its sting. Polish
  only. SFX: carnival bells and a prize-counter ding; an open fairground; the crowd and the rides
  far off.
- **level2 Desert** — Dunes, a canyon, the Giant Scorpion under the sand. Form: a whistle alone over
  wind as the intro, then a 48-bar loop of three 16-bar scenes (the twang riff, the whistle's answer,
  a standoff break of castanets and bell) and no key lift: the harmony steps to the relative major
  and back. Sting: one tremolo twang chord left ringing, and a whip crack. SFX: ricochet pings and a
  twang pluck in the key for kills, a rattle on the scorpion; the dunes' dry slapback (the existing
  `BIOME_REVERB`); a wind bed with a hawk far off. Layers: base is the twang riff, bass and strummed
  acoustic; drums the loping tom-and-rim shuffle; lead the whistle answering; frenzy a mariachi
  trumpet pair and castanet rolls. Built (#1437) with two changes: the whistle's own scene is in base
  (base carries the tune, and a lead-layer whistle sitting above the twang without doubling it fails
  `lintLayers`), so the lead layer is a second whistle answering the twang's phrases and harmonising
  under the first; and the whip was a `snare` crack until the synth had a `whip` (#1599). The boss section's duel
  trumpets are base voices that play only there; the sting's second bar tolls the bell and brings the
  strum and gallop back in, so the loop's top doesn't jump out of a dying chord.
- **level3 Ocean** — Open sea, islands, the Kraken. Form: a riddim, not a song: two chords for 32
  bars, the arrangement made by muting and throwing parts the way a dub engineer mixes live. Sting:
  a rimshot and the last melodica phrase thrown into the echo, fading over the bar line. SFX: wooden
  splashes and a rim click with a short echo throw in time for kills; the open sea's air; surf wash,
  gulls and rigging. Layers: base is the melodica, bass and skank; drums the one-drop kit; lead the
  organ bubble and more echo throws; frenzy a steppers kick and a dub siren.
  Built (#1438): Am7 and D (A dorian) for a 32-bar loop of eight 4-bar mixes (two tune passes, a
  dub, a high pass, the tune again, a version with the bass dropped for a bar, a turnaround) over a
  fretless bass and a dead-chopped `guitar` skank through `spring=`; lead adds the `organ` bubble and a
  `brass` horn section answering the melodica, frenzy a steppers kick and a `square` siren sliding into
  its echo. The boss plays the riddim an octave down (to E1) under `>` throws into 0.7 feedback and a
  `tomlo` through a full spring tank on the Kraken's hits. The variety gate reads the one-drop as
  half-time (rim on beat 3) and lists the score at 38 BPM, still the farthest tempo from every world.
- **level4 Antarctica** — Ice shelf, aurora, the Yeti. Form: a waltz in rounded binary (A A B A),
  16-bar phrases, the B in the relative major. Sting: a high glass run and a sleigh-bell shake on one
  chord. SFX: ice cracking and a glass tinkle pitched to the celesta; a hard, bright hall with a long
  tail; wind howl and ice creaks. Layers: base is the celesta, pizz oom-pah-pah and soft strings;
  drums the brushes and sleigh bells; lead the glass harmonica doubling; frenzy strings swirling an
  octave up. Pads stay quiet and high: they fill the SFX mids fast.
  **Built (#1439):** D minor at 180 (`beats 3`, `steps 2`), A A B A in 16-bar phrases with B in F major, a
  4-bar intro on the dominant. Changes from the brief: the glass harmonica in `lead` holds a slow line *under*
  the celesta instead of doubling it note for note (its 80 ms swell smears a running tune, and `lintLayers`
  allows a higher layer under the tune); the `drums` layer is brushes (a stir and swishes, taps on two and three)
  and sleigh bells, no kick or snare; FRENZY adds a second set of sleigh bells on every eighth beside the
  strings' swirl. The boss puts the timpani and a second glass harmonica (sliding a semitone flat and back,
  `glide=0.35`) in base, so the danse macabre is heard from the first bar of the fight.
  Its celesta is a voice of its own (`bone`, 2.5 dB under the waltz's, the off-accents ghosted), and the sting's
  run is soft: the boss's defeat is the loudest SFX, and the fight with its kills must stay under the mix's
  −13 LUFS short-term ceiling (the celesta drives the music bus's compressor, so a cut there moves it most).
- **level5 Inferno** — The volcano, the Magma Titan (and the Medusa while level 6 shares it). Form:
  riff / chorus / breakdown like a metal song: a chug riff, a choir chorus, a stripped breakdown of
  kick, bass and anvils. Keep gaps in the low end: the bass follows the chug's rhythm, or kick, bass
  and guitar blur into one wall below 250 Hz. Sting: a feedback squeal, a last anvil ring and a hard
  stop. SFX: anvil clangs and a steam hiss for kills; the cavern's long pre-delay (existing); lava
  rumble and a machine stomp far off. Layers: base is the chug riff, bass and a low choir pad; drums
  the kit; lead the anvils and the choir's chorus line; frenzy guitar harmonies and the double kick.
- **level6 Climbing Gym** — Alex's own climbing gym in New York (#513): urban, a little grimy and
  funny. Rats, spotted lanternflies and dust bunnies to shoot, climbers not to, the Medusa of the
  Starr for the finale. Form: a two-chord vamp, a chorus of synth-brass stabs, and an 80s
  truck-driver key change on the last chorus. Sting: a gated snare and a synth-brass "ta-da" on a
  6/9 chord. SFX: a gated-snare thwack and a cowbell ping for kills (each kill a rep counted); the
  Gym's dense, hard hall (existing); a boombox far off and the murmur of climbers. The fire alarm (#1475): an electric fire bell at
  `ALARM_AT` (a gong hammered 17 times a second, three seconds, a breath, a second ring dying away; 15 dB under a
  full-scale cue, so the music and the guns stay on top), then the sprinklers' hiss, a high band of the ride wind's noise,
  under the wind for the rest of the run. Layers: base is
  the slap-bass hook and synth-brass chords; drums the drum machine; lead synth-brass answers and
  octave pops; frenzy synth toms, cowbell sixteenths and the vocoder count. **Built** (#1441, "Rep Count"): an Em9 / A13 vamp and a C / D / Bm / Em brass-stab chorus, the last chorus a semitone up (F); the boss is four 8-bar rungs a tone apart (E, F#, G#, A#) over a disco-noir octave bass and a chromatic Em line, then back to E. The synth has no words, so "one more!" and the count are two-note and four-note `vocoder` calls; the 6/9 "ta-da" is E6/9 over E, and a bass pickup after it leads back into the vamp so the return to the loop has no level drop.
- **level7 Neon Metropolis** — A neon city at night (#1053): skyscrapers, traffic far below, hover
  drones and billboard bots, a police helicopter for the finale. Form: a 32-bar AABA noir head, then
  a second chorus on the same changes with the trumpet freer (64 bars). Sting: a vinyl scratch, a
  tape stop and one muted-trumpet fall. SFX: a filtered rimshot snap and a vinyl-crackle glitch for
  kills; a wet street, rain slapping back off glass; rain, traffic and a siren far off (`rain`,
  `siren`). Layers: base is the trumpet, upright bass, Rhodes and vinyl; drums the dusty break; lead
  vibes and string stabs answering the trumpet; frenzy ghost-note hats in double time. Built as written (#1442), with two
  stand-ins: the tape stop (#1532) is `\` falls on the Rhodes, upright and trumpet over the sting's last bar,
  and the rotor chop is a `reese` with `trem=5.87` (sixteenths at 88) that takes over from the upright for the boss.
- **level8 Jungle Ruins** — An arcade jungle adventure (#1182): wet stone, a stepped temple, a
  waterfall, rope bridges; toucans, spider swarms, carnivorous plants, the stone temple guardian.
  Form: call and response in cycles: the talking drum calls, the ensemble answers, each 8-bar cycle
  adds a drum, then a break where only the bell timeline and marimba play. Sting: one unison hit, a
  shouted "hey!" and a shaker left fading. SFX: wooden knocks (log drum and block, pitched) for
  kills; damp foliage, a stone echo near the temple; insects, birds and the waterfall. Layers: base
  is the marimba, the log-drum bass ostinato and the bell timeline; drums the tumba, congas and
  hand drums; lead the chant; frenzy every drum doubling and the talking drum's calls.
  **Built** (#1443): three 8-bar cycles adding the tumba, the conga, then the bongolo and a second, higher log drum, and a
  4-bar break of bell and marimbas (28 bars, ~60 s). The bell timeline is the `cowbell` (the nearest to an iron bell)
  with a `shaker` beside it in base (the timeline pair: a percussion ensemble's peaks sat under the music's loudness
  target without its steady fill); the chant is `voices` with a gang of `shout`s; the boss's calls are a base
  `talkingdrum` and its answering "hey" a base `shout`, so the call and response reads at any combo. The sting's second
  bar has the talking drum call the band back in over the fading shaker: a sting that faded to silence came back into
  the loop 54 dB louder than any bar line.
- **level9 Sky Harbour** — Floating islands above a sea of cloud at dawn (#1170, #1177): piers,
  airships, a lighthouse, windmills; kite raiders and storm puffs, the Storm Roc. Form: a dance record's
  arc, not a set of tunes: a 4-bar dawn intro (harp, flute, a riser, a snare roll), then a 48-bar loop
  (~67 s): the glide (8) and its answer (8), a lift (8) climbing a step every two bars (D, E, F♯m, G) into a
  one-beat gap, a 16-bar drop on the bVII→I with the hook an octave up, and an 8-bar breakdown that thins
  the break to its hats. Sting: three strokes of the harbour bell and the flute running up into A major.
  SFX: a ship's-bell ding and a sail snap for kills; wide-open sky, almost dry; wind, creaking timber,
  gulls far below. Layers: base is the flute's tune, harp arpeggios, pad, sub bass and a shaker (the
  record without its break, like a DJ's intro); drums the two-step break, crash and the storm's toms;
  lead a horn's long counter-line under the flute (the storm's figure in unison); frenzy a glockenspiel
  doubling the flute an octave up, a ride and ghost snares. Keep the key low enough that kills bake above
  it (#1177, #1229): tonic A3 in `SCORE_KEYS`, now major. **Built** (#1757): the bass is `synbass` (the
  synth has no dedicated DnB sub; `reese` is level 7's), the storm's growl a `~` slide up the octave and
  back; the boss is 16 bars (F | G7 | Am in its second half). Replaced #1444's jig set ("The Cloud
  Harbour Set", 6/8 at 126, fiddle lead), so `stomp` and the jig's `bodhran` are unused for now.
- **level10 Haunted Mine** — A runaway mine train through a haunted mine (#1171, #1178):
  lantern-lit shafts, timber trestles, a crystal cavern, an underground lake; bats, ghost lanterns,
  skeleton miners, the Mine Wyrm. The 7 Dec playtest (#1736) found #1243's sparse drone piece boring, so the redo (#1758) keeps
  the dread and gives it motion: the cart's gallop never stops for long and the box has a hook you can hum. Form, 64 bars:
  the hook (8 bars, i–VI–iv–V, ending on the dominant), its answer in the relative major (8), the hook with a higher last phrase
  (8), the underground lake (8: the gallop stops, the cart coasts over a drone, the box plays the hook in pieces between drips,
  then over a drone a semitone up), the chain lift (8: a dominant pedal played a semitone higher every two bars, a ratchet in
  sixteenths), the hook over the drone (8) and the answer (8), back into the hook. Sting: a gong, then the music box winds down
  through the hook's head, slowing and falling in pitch, and one drip. SFX: bone rattles, a pickaxe clink on rock and a ghostly
  whoosh for kills; a long, dark, low-passed shaft echo; drips, creaking timbers and a cart far off.
  Layers: base is the music box, the synth-bass gallop, the pipe organ and the woodblock's rail clack (the lake's drone and drips);
  drums the low tom, a rim crack, a rail anvil and chains; lead the ghost choir and the shaft's signal bell; frenzy string
  tremolo, harpsichord arpeggios and the heartbeat racing: fear rising, not a party.
- **FRENZY (5× combo)** — the world's own lift (the score's `frenzy` layer, `SCORE-FORMAT.md`
  "Intensity layers"), in its own genre: a dub siren, a mariachi pair, the heartbeat racing. Not
  double-time hats everywhere.
- **A long chain (#2724)**: past FRENZY a world keeps growing at 25, 50 and 100 links, each world in a way of its own.
  Level 1: the parade falls in behind the train (claps, brass, a drum line). Level 3: the beach gathers round the sound
  system (echoed rimshots, singers, a steel pan). Level 7: the sampled record becomes the band in the room (a ride, a
  clarinet, film strings). The boss section has no chain parts. The other worlds wait on Alex's answer.
- **Results** — a 3–6 s jingle: rising for 2–3★ (`results-win`), flatter for 0–1★ (`results-lose`,
  #792), then a calm loop. Shared by every world for now.

**After hours (#2471).** A Night Ride plays its world's own record, rearranged: the same tune, key, form, layers, boss and
sting, slower, darker and in a longer room (`src/audio/scores/night.ts`, one rule per world). Built for levels 1, 2 and 3:

- **level1, the fair after closing** — 156 → 116 and shuffled, the beat in half-time (kick on one, a rim click on three). The
  accordion takes the organ's riff and the organ its offbeats; vibes for the xylophone; the boss's orchestra hits leave a
  breath before the bar line.
- **level2, the campfire** — 100 → 84. A nylon guitar picks the twang's riff and the twang strums behind it, trembling; the
  whistle comes back off the canyon wall; the gallop slows to a walk with a rim on three; the mariachi trumpets are muted.
- **level3, the boat with its lights down** — 76 → 68. A dark horn sings the melodica's tune, in the boss's echo throws too, and the
  melodica answers for the horns; one skank a bar instead of two, deeper in the spring tank; the hats thin to quarters.

**Layers only add (#415).** A level's `base` layer is the whole song as it renders, melody
included; `drums`, `lead` and `frenzy` add energy on top and never take the tune away. A run opens
on `base` alone and a lost combo falls back to it, so a melody tagged `lead` is silent for most of
a run (level1's organ riff was, until #415). `lintLayers` in `scores.test.ts` holds every score to
it. The layer names are the engine's, not a genre: `drums` is whatever rhythm section the world
has (a hand-drum ensemble, brushes, rail clanks).

## What the table needs that the synth lacks

The spec for the instruments issues. #1435 built levels 2–6's, #1513 levels 7–10's and the articulations (**built** below:
`SCORE-FORMAT.md` "World palette" and "Articulations and channel effects", demos in `renders/palette/`), #1532 the wind-down and
tape stop. Today's
instruments are listed in `SCORE-FORMAT.md` ("Instruments", "Arcade palette", "World palette") and live
in `src/audio/scrim/synth.ts`. Each new one gets what
the arcade palette got: pure Web Audio, every node disconnected when its note ends, a range in
`lintRanges`, and a row in `SCORE-FORMAT.md`.

| Instrument | Kind | Worlds | Synthesis sketch |
|---|---|---|---|
| `twang` baritone guitar (**built**) | melodic, B1–E5 | level2 | The `guitar` pluck an octave down with a brighter pick, through an amplitude tremolo (~5 Hz) and the spring tank below |
| `whistle` (**built**) | melodic, C5–C7 | level2 | A sine with band-passed breath noise around the fundamental, a scoop into each note and a slow, wide vibrato |
| `castanet` (**built**) | drum | level2 | Two or three bright wooden clicks 3–8 ms apart (band-passed noise at 3–5 kHz, very short); `X` plays a four-click roll |
| `melodica` (**built**) | melodic, F3–E6 | level3 | A ~30 % pulse wave with a breathy attack and a nasal formant near 1.2 kHz, a little pitch scoop under pressure |
| `epiano` (Rhodes) (**built**) | melodic, E2–C6 | level7 (level3's organ bubble may use it too) | FM tine: a sine carrier, a 1:1 modulator with a fast-falling index, a 14:1 bell ping on the attack, a slow stereo tremolo |
| `mutetrumpet` (**built**) | melodic, E3–C6 | level7 | The `trumpet` through a harmon mute: a narrow band-pass near 1.5 kHz, thin lows, a buzzy attack; plays the `fall` below |
| `vinyl` (**built**) | melodic texture, C4–C7 | level7 | Like `rain`: held for the written note, sparse random clicks and pops over a low hiss, a slight 0.55 Hz wow; written on the tonic |
| `scratch` (**built**) | drum | level7 | A saw and filtered noise swept fast up and back down in pitch (a record pushed and pulled), ~150 ms |
| `glass` harmonica (**built**) | melodic, C4–C7 | level4 | Sine partials at 1, 2.01 and 3.02 with a slow (~80 ms) swell, gentle beating and a long sustain |
| `brush` (**built**) | drum | level4, level7's fills | `x` a swish (band-passed noise 2–8 kHz with a slow attack, ~250 ms), `X` a brushed tap, `o` a stir |
| `sleighbells` (**built**) | drum | level4 | A cluster of high inharmonic square partials with noise, shaken: four tiny hits over ~60 ms, ~0.3 s ring |
| `anvil` (**built**) | drum | level5, level10 | Inharmonic metal partials (ratios 1, 2.76, 5.4, 8.9 at ~1.1 kHz), a hard hammer transient, ~0.8 s ring |
| `syntomlo` / `syntommid` / `syntomhi` (**built**) | drum (three pitches, like `tomlo` / `tommid` / `tomhi`) | level6 | Simmons-style: a triangle diving an octave over ~150 ms plus a noise burst, with a touch of ring |
| `logdrum` (**built**) | melodic, C2–C5 | level8 | A tuned slit drum: a sine plus a 2.3× partial, both decaying in ~200 ms, with a woody knock on the attack |
| `talkingdrum` (**built**) | melodic, C2–C4 | level8 | A membrane (a sine with a pitch envelope and a noise thump) that follows `~` slides, so a call can bend up and down |
| `shout` (**built**) | drum | level8, level6's count (level9's jig until #1757) | A shouted syllable: a saw and noise burst through two formant band-passes ("hey" / "ho"), ~150 ms, `X` louder and brighter; several voices on one hit make a gang |
| `stomp` (**built**) | drum | none since #1757 (level9's jig) | A foot on a wooden deck: a low thud (80–120 Hz, ~120 ms) and a board knock |
| `drone` (**built**) | melodic, C1–C4 | level10 | Two or three detuned saws through a low-pass drifting on a 0.05–0.2 Hz LFO, slow attack and release; one long note per phrase |
| `drip` (**built**) | drum | level10 | A sine blip rising about an octave in ~20 ms, then a long wet tail |
| `heartbeat` (**built**) | drum | level10 | Lub-dub: two soft low sine thumps (~60 Hz, then ~50 Hz) about 120 ms apart |
| `whip` (**built**, #1599) | drum | level2 | A whip crack: a 2–4 ms bright transient, noise swept down from ~8 kHz, ~80 ms in all; `o` a flick, `X` a full crack |

Articulations and score-format features:

- **A mute** (**built**, #1513: the `'` mark) (palm mute on `distguitar` and `twang`, a dead chop for level 3's skank on `guitar`):
  a short, dark note with a thud on the attack; a per-note mark or a voice option.
- **Falls and scoops on one note** (**built**, #1513: `\` and `/`) (a trumpet fall, a whammy dip on the twang, a fiddle sliding into
  a note): `~` only slides between two written notes today.
- **A wind-down** (**built**, #1532: `windown=` on the sting line) (level10's sting, the music box slowing and falling in pitch) and a **tape stop** (**built**, #1532: `tapestop=`)
  (level7's sting): a pitch-and-speed fall over the sting's last notes, per voice or per section.
- **Echo throws** (**built**, #1513: `echo=` `delay=` `fb=` and the `>` mark) (level3's whole form, level7's trumpet): a tempo-synced delay send per voice (time
  in steps, feedback, a filter in the loop) and a per-note mark that throws just that note into it.
  The synth has no delay line today.
- **A spring reverb** (**built**, #1513: `spring=` on any voice) (`twang` has its own tank, #1435's `springTank`; still wanted as a send on any voice: level2's twang, level3's skank, the tank "kicked" on the Kraken's hits): a
  per-voice send to a spring model (a chain of dispersive all-passes and a short feedback delay);
  today there is one shared convolution reverb.
- **Tremolo** (**built**, #1513: `trem=` `tremdepth=`) (`trem=` rate and depth; `twang` has a fixed 5.2 Hz one built in: the twang, the Rhodes, the accordion's bellows): an amplitude
  LFO per voice.
- **Lo-fi** (**built**, #1513: `crush=`, bit depth and a low-pass; no sample-rate reduction without an AudioWorklet) (`crush=`: level7's dusty break): bit depth and sample-rate reduction plus a low-pass on
  one voice.
- **3/4 and 7/8 through every section** (**checked**, #1435: `sections.test.ts` runs a 3/4 and a 7/8 score through its loop, boss, sting, bar lines and lints): the format plays `beats 3` and `beats 7` already; check
  that `boss`, `sting`, the layer lints and `src/audio/scrim/sections.ts` assume nothing about four
  beats, and add a test for each.
- Not needed by any row as written: a boss section in its own tempo or meter (every boss treatment
  above keeps the loop's bar length, which `scores.test.ts` requires).
- (**built**, #1513) The distorted guitar's range stopped at E2: level5's "detuned" chug wants it down to B1 (drop
  tuning) with the 90 Hz high-pass moved to match.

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
  Gunfire never does. A Showstopper (#2367) is the biggest duck: the music drops 8 dB for half a second, the world's bed and
  the Maelstrom's roar with it. Its kills land together, so four of them crackle after the blast, 12 dB down,
  and the rest are the blast (`BLAST` in `sfxDesign.ts`); the world's band answers on a beat (`CueSet.showstopper`).
- Keep a voice budget with priority stealing; no sound may grow the node count without
  bound. The smoke test checks the node count on the phone run, and the arcade engine's
  budget under `audioBurst(64, 32)`.
- The arcade engine (`src/audio/arcade/`, the only SFX engine since #416) bakes every one-shot from the score
  engine's own instruments when a level starts, so SFX and music share one palette and key. Each
  world gets its own kill family, cues and ambience bed from its world brief (#1445, #1446, #1447),
  so a level 4 kill and a level 5 kill don't sound like the same sound in a different key. Since #1445 each world
  has its own gun (transient and body; the pickup guns take its transient), hit tick, kill accent over every kill family
  (the family says what the enemy was, the accent where it died), drawn in its own chunk (`biomes/<biome>/voice.ts`; the Theme Park's, the gym's and the
  jungle's in `src/audio/arcade/recipes.ts` `VOICES`, #3215), and combo-tier instrument and drums (`SFX_COLOUR` in
  `src/audio/sfxColour.ts`), unique per world (`voices.test.ts`, `arcade.test.ts`). Since #1447 each world also has its own cue set
  (level 1's in `src/audio/arcade/cues.ts`, every other world's in its own chunk, `biomes/<biome>/cues.ts`): the wave tell, the FRENZY sting and its one-bar lift, the boss's
  arrival / hit / defeat, the pickup and the results stars, voiced from its score's instruments in its row's treatment (the
  standoff's tolling bell and whistle, the dub-out's echo throws, the waltz's hemiola, the forge's doom chord, the aerobics
  count-off, the noir scratch, the ensemble's call and response, the gale, the music box winding down). Every world's cue
  keeps the same bake length, so the bake's time-slicing is unchanged; `cues.test.ts` holds each set to the score
  instruments, its bake length and a voicing no other world shares. `npm run audio:render -- --sfx-sheet --cues --level <id>`
  renders one world's set.
  Positional: kills and hits pan with the enemy's place on screen and dull with distance (their louder channel keeps
  its level wherever they pan, so a kill at the crosshair is not 3 dB down: `panGain`); so do the
  boss's arrival, hits and defeat. A far sound is wetter (`SPATIAL.farWet`). Each biome has its own
  room on the SFX send (`BIOME_REVERB`): the desert's slapback off the dunes, the open sea's air with
  next to no early reflections, the volcano's cavern behind a long pre-delay, the Gym's dense hard hall.
  Guns stay dry.
- Each world's prize gun (#2426) has a shot of its own: `prize` beside the world's gun in `GUN_VOICES` (`recipes.ts`), three to
  six layers of the shapes in `src/audio/arcade/layers.ts` (`thump`, `ring`, `glide`, `puff`, `flecks`) under the world's transient.
  Its ring plays `prize`, the world's pickup run into its results stars. `--sfx-sheet --gun` sets it beside the guns it has
  to differ from; `--mix <level> --gun` holds its trigger over the level's music.
- A shot that meets the ground sounds like the ground (#2657): turf, sand, sea, snow, crust, mat, wet street, mud, cloud, rock,
  one short `miss` per world in its `biomes/<world>/sounds.ts`, panned where it lands. It stays at least 6 dB under that world's
  hit, one plays at most every 90 ms (`MISS`), and it is the first voice a busy mix drops. `--sfx-sheet --miss --level <id>`
  sets it beside the hit; `--mix <level> --miss` holds the rapid gun on the ground.

## How we check sound, since no agent can hear

1. **Render offline** with `npm run audio:render` (music, an SFX sheet or a scripted
   combat mix; see docs/COMMANDS.md). `npm run audio:check` measures any file.
2. **Measure** loudness (integrated, short-term max, LRA), true peak, clipping, the
   loop-seam level jump, and band energy (sub / low / mid / high). Compare against the
   targets above and against the previous render; `BASELINE.md` has the starting point.
   The targets live in code too (`scripts/audio/metrics.mjs`): change both together.
   A `--mix` measures each kill against its music stem, which keeps the world's bed **and the ducks the mix puts on it**
   (the FRENZY lift's −8 dB, a boss cue's −9 dB; `bedDuckOnly` in `src/audio/arcade/engine.ts`). Before #1978 the stem
   left them out, so it heard the Theme Park's crowd at full level under every FRENZY kill: the "−7.8 dBFS crest" at
   18.18 s in level 1's boss mix was the bed, not the score.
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
6. **Alex's ear is the taste gate.** Since #1430 a world's rescore ships straight into its level
   (no three-option rounds). Its PR comments on the listening issue (#1436) with the world's genre and
   tempo in one line and commit links to **before** (the old score) and **after** (30 s of music, the
   loop seam, the mix with the boss); Alex replies `keep` or `redo: <what instead>` (silence is a
   keep), and a `redo` becomes a new issue for that world. After that, revisions ship on
   measurements and he steers from the weekly report.
