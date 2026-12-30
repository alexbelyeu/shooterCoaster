# Ride kit: make every ride a thrill

Alex, 19 Nov, after riding level 6: "the circuit in general is missing pizazz, very lackluster. Make it
way more fun. Think outside the box, we might use some of these ideas for the other levels."

This is the design every ride is built and judged against. The elements are generic (`src/track/`),
so any level, including new ones from `npm run new-world`, can use them; each level's ride is a
storyboard of them. Epic: see the issue that links this file.

## Why the rides feel flat

- **One speed.** The gym's `rollerSpeed` was 0.0000004 (before its v2 ride): gravity was off, every metre ridden at the
  same speed (`ridePhysics.ts`). There is no tension and no release.
- **No use of the space.** The gym hall is 80 × 40 × 27 m; the ride peaks at 5.4 m. Outdoor levels
  have whole landscapes and ride a ribbon a few metres over the ground.
- **No elements.** No launch, no lift hill, no drop, no airtime, no inversion, no near miss.
- **No beginning or end.** The run starts mid-scene (level 6: under the Arch) and stops
  when the timer does.
- **The camera doesn't sell it.** Speed changes barely show in the field of view, the horizon or
  the sound.

## Principles

1. **Rhythm: tension, then release.** A slow climb (the chain clanks, you look around, enemies
   come into range) and then an explosive drop. Never more than ~5 s of the same feeling.
2. **Use the whole volume.** Go high (the roof, the trusses, the peaks), go low (skim the floor,
   the mats, the water), go tight (through caves, gaps, between holds).
3. **Near misses everywhere.** The track should look like it will hit something, and not:
   head-choppers under beams, threading gaps, skimming walls. Safe by the clearance rules,
   scary by the eye.
4. **Every set piece is also a shooting moment.** Crests and airtime are slow: that's where
   enemies cluster (with a short slow-motion window). Fast stretches are for the view and the rush.
5. **A start and an ending.** A launch out of a station after the countdown; a finale, a brake
   run and an on-ride photo.
6. **Always readable.** The rider sees where the track goes next; an inversion never hides the
   targets the level expects them to shoot; phones included.

## Elements (generic, `src/track/elements/`)

Each element is a pure builder of control points plus markers (where the launch fins, the chain,
the slow-motion window, the photo are), so camera, audio, pacing and spawning can react.

Built so far (#698): `src/track/elements/` has the loop, zero-g roll, corkscrew, heartline roll, airtime hill
(with its `slowMotion` marker), helix (its `roll` puts a zero-g roll in the turn), banked turn and the head-chopper helper, on a `RideBuilder` whose control
points carry the track's `up`; `climbing.ts` has the unmarked pieces a ride laid out on a floor plan uses (#757: a straight
or a turn that climbs on the way, a straight to a line on the plan; a turn, and so a `bankedTurn` with `rise`, climbs a little more than `rise`, its grade's share by 1 / cos g; a straight throws on a rise over ~5.8 × its run, #815), which level 6's ride is built from; a spline with ups rolls, and the ride camera's up follows it. See them ridden with
`npm run turntable -- --rides` (`e2e-results/turntable/rides.png`).

The special mechanics (#699) are `TrackParams.mechanics` on a v2 ride, built with their track by `src/track/elements/mechanicElements.ts`:
a **station** the ride starts in (GO launches it over fins), a **drop track** (the car stops on a piece of track that
free-falls with it and locks into the track below), a **jump gap** (a booster sets the speed its ballistic flight was
built for; no rails across; a `breakable: true` one, #1498, keeps rails over the gap, a hump the car rides over, until
`trackBreaks.hot.ts` marks it broken: level 9's Storm Roc drops a rock on it, the rails go and the car flies the same arc), a **backwards** stretch between two turntables and a **tow** (#1370: the rails end, the
car hangs on a cable carried at exactly its speed, a `carry` zone, under a slow pendulum swing, a heartline twist about the
cable's top, and is set down on the rails again; level 1's finale, 46–56 s). Their stops last their seconds whatever
the beats' solver does to the stretches round them. `rides.png`'s second half rides them (`mechanicsRide.ts`), with a
breakable jump from the side whole and broken.
On a backwards stretch (`withBackwards` puts it on the level's arc table) the spawner looks where the seat does (#716):
`trackView` turns the look half round, and a formation group the rider meets there lies back along the track already
ridden, never ahead of where the rider is when it lands. Trackside and wall waves only get the honest view check: their
slots are still laid ahead, so keep those off the stretch.
A **junction** (#702, `kind: 'junction'`, on either ride but only a spline track) is the shoot-to-switch: a branch through
its `points` from the fork at `from` to the merge at `to`, with a switch sign before the fork. The ride's timing stays on
the main track, so the branch is ridden faster; no other mechanic may sit between its sign and its merge (`checkMechanics`).
`checkMechanics` also refuses a second junction on one track (the run has a single `route` and the sign a single collision
target, #725) and a fork so near the lap's start that its sign (a tenth of the span before `from`) would stand before 0.
Only the seat, the rails and the sign know the branch: towers (`planTowers`), scenery clearance (`trackClearance.ts`,
`trackScatter.ts`) and enemy placement all use the main curve. So the branch gets no support towers, and a junction's
level proves its branch clear of the scenery, the ground and the rest of the track itself, as `gymTrack.test.ts` does.

| Element | What it does | Feel |
|---|---|---|
| Launch | Standing start in a station, 0 → top speed in ~2 s on magnetic fins | Whoosh, FOV kick, pushed into the seat |
| Lift hill | Slow climb on a chain to the highest point | Clank-clank, the view opens, enemies in range |
| First drop | Steep (≥ 60°) drop from the top | Stomach drop: camera dips, wind roars |
| Airtime hill | A crest you float over | Weightless; a short slow-motion window for shots |
| Inversions | Vertical loop, zero-g roll, corkscrew, heartline roll | The world turns over; the camera's up follows the track |
| Helix | Long banked spiral | Sustained G, the scene wheels round |
| Head-chopper | Pass ~1 m under / beside a beam, a ledge, a wall | Flinch |
| Dark section | A tunnel or cave in darkness with its own light (blacklight, lava, bioluminescence) | Surprise, then glow |
| Splash / burst | A low point that throws water, dust, chalk or snow | Impact |
| Drop track / free fall | A piece of track drops with the car (drop tower, auto belay) | Free fall |
| Jump gap | The rail breaks; the car flies a short arc to the next rail | "Did that just happen?" |
| Backwards | A turntable turns the car; ride (and shoot) backwards | Disorientation |
| Tow | The rails end; the car is carried on a cable, swinging slowly, and set back on the track | Helplessness, then relief |
| Shoot-to-switch | A switch target before a junction; hit it to take the harder branch | Choice, replay value, more points |
| Brake run + photo | Slow-down at the end; a flash at a key moment becomes the share card's photo | A souvenir, and marketing |

Speed is real (gravity on, launches and lift hills add or set speed) and every timed moment (a
boss's arrival, a wave's window) is still guaranteed: the ride's speed profile is solved ahead of
time so the storyboard's beats land on their seconds.

## Level 6: the Climbing Gym, storyboard (60 s)

As built (#761: slowed and spread out for comfort at the rider's scale; #926: the Arch first, the finale on the Medusa;
`gymTrack.ts` has the seconds each beat lands):

1. **0 s, station on the Arch's pads.** Countdown; **launch** north through the **Arch**, a **head-chopper** under
   its lintel (2 s), and a wide turn onto the black path, climbing at the Flame.
2. **~8–13 s, over the Flame.** A braking turn onto it and a **slow heartline roll** across it (~5 s): the
   flames over your head at its middle (11 s). (The first build's zero-g roll took a second; a whip like that is dizzying.)
3. **~13–19 s, the Training Area.** Down under its lintel (a **head-chopper**, 15 s) into the cave as a **dark section**,
   round north through it: blacklight, the holds glowing, rats lit by the muzzle flash.
4. **~19 s, the route choice.** Out of the cave on a launch across the hall: a **shoot-to-switch** sign, V2 (the
   easy way) or V8 (the harder branch, more points).
5. **~22.5 s, the wall ride.** A **lift hill** straight up Alaska, climbers and lanternflies on the wall beside and
   above you, to the roof trusses at ~21 m, rolling onto its back to tip over north.
6. **~27 s, the dyno.** A **jump gap** off Alaska's top to the Shield.
7. **~29 s, the auto-belay drop.** A **drop track**: the car stops, then falls upright with its piece of track into
   the pit.
8. **~36.5 s, the Medusa helix.** A **helix** up out of the pit that comes out facing the Starr as she rises (40 s).
9. **~40–60 s, the finale: her fight.** A slow serpentine up the hall at her face, swinging 25° either side of her so
   she stays in frame while her snakes strike from both sides, climbing to her face level as the timer runs out.
10. **After the run, home.** A U-turn under her, down the hall's east side, onto the Lagoon's pads and into the station.

The Tree's heartline roll through its gap left the run on 24 Nov (Alex's call on #926: it pushed the Medusa out of
frame for the last 16 s); the Tree stays as scenery.

## The other levels (ideas for their storyboards)

- **Theme Park (1):** built (#863, `themePark/parkTrack.ts`, its storyboard and seconds at the top): a station
  launch, a lift hill over the park, a 60° first drop past the big Ferris wheel into the tunnel, two camelbacks,
  the near miss beside the small wheel's gondolas (26 s), a vertical loop
  (27–32 s, #2557: a `carry` zone holds one speed round it, as a free fall off its top would come out three times as fast), a second lift cresting as the blimp arrives (40 s), a slow
  helix round the carousel for the boss fight and a last hill into the brake run. The photo waits on #701.
- **Desert (2):** built (#864, `desert/desertTrack.ts`, its storyboard and seconds at the top, laid out in a frame turned
  to face the Pyramid, `landmarks.ts` `RIDE_FRAME`): a station launch and a lift hill at the Pyramid, a 62° drop at its
  foot into a cut through the dunes, under the west door's lintel (the near miss, 13 s) and through tier 1's torchlit
  passage in the dark (`Pyramid.tsx` `passage`: torches as emissive points, no lights), a climbing U-turn into the
  sandstorm and a swerve through it (21 s), a jump gap over the canyon between two fixed mesas (24 s, `CANYON_MESAS`), banked
  esses down through the dunes (26 s), an airtime hill (31 s), a slow slalom across the flats (34 s, #1059: the twists the
  first rebuild had lost) and the boss's wide turn round the flats into the brake run. The scorpions come in two packs (0 s, and 11 s on the sand
  before the door) so the straight run to the lift doesn't line all thirty up in view; a first crow V (5 s) fills the lift
  hill's crest, where the view is pitched at the sky (#925's pacing gate).
- **Ocean (3):** built (#865, `ocean/oceanTrack.ts`, its storyboard and seconds at the top): a lift east, a crawl
  south along its crest with the whale breaching ahead, the drop's splashdown into a glass tunnel under the sea, camelbacks,
  a slow corkscrew through a sea arch (the `seaArch` mechanic), the second lift cresting as the Kraken rises, the fight run
  east across the open lagoon facing it (40–46 s), Dragged Under (#1376: the run dives under the lagoon at 46.5 s, runs on
  at depth under the Kraken's head to 54 s and climbs out), and a quarter helix home along the north shore. No U-turns after the corkscrew: a hairpin or a half helix puts trackside
  waves behind the rider on their approach (`tracksideWave.test.ts`).
- **Antarctica (4):** built (#866, `arctic/arcticTrack.ts`, its storyboard and seconds at the top): a station launch,
  a lift up the valley, a 71° first drop into the ice cave (a dark section with the `ice` look, `IceCave.tsx`, its mouth
  low over the rails), a second lift up the ridge, an airtime crest heading into the aurora (27 s), a 1.25-turn helix
  down past the Ice Fortress ending as the Yeti arrives (40 s), with a zero-g roll in it over the breaking shelf and the
  Mammoth (32–36 s, #2564), and the valley run home.
- **Inferno (5):** built (#867, `volcanic/infernoTrack.ts`, its storyboard and seconds at the top): a station
  launch through a glowing lava tube, a lift up the volcano's flank into a hole, a drop track falling inside the cone
  (18 s), out through a second hole a few metres round the rider (the near miss), two camelbacks (30 s), a turntable
  (38 s) and the Titan's whole fight ridden backwards facing him (40–57 s).
- **Neon Metropolis (7):** built (#871, `city/cityTrack.ts`, its storyboard and seconds at the top): a station launch down
  an avenue, a lift up a street beside the lift tower, a 66° first drop between two towers, the head-chopper under the
  elevated train line (20.5 s), an airtime crest (26 s), a climbing helix round the hero tower to 40 s, a slow run
  south down the west avenue for the fight's start, then the finale (#1407): a 70° chain lift up the climb tower's face
  (46 s) out of the canyon and a banked rooftop circuit just over the roofs (51–60 s), home down the avenue. The ride runs
  down the streets' centre lines, towers on both sides.
- **Jungle Ruins (8):** first storyboard (#1009, `jungle/jungleTrack.ts`, its storyboard and seconds at the top): a station
  launch, a lift straight at the temple, a 69° first drop with the temple dead ahead and the waterfall right of it, a left
  turn and a descent in a deep cut round to the temple's west face, the dark ride through its bottom tier (~21.7–26 s,
  #1238: `config.ts` `TEMPLE_PASSAGE`, cut by `templeGeometry.ts`, ridden centred under a 115 brake zone, one
  `darkSections` entry door to door, torches and glyph panels as emissive points and panels, `TemplePassage.tsx`, temple
  spiders on its side walls, `walls.ts` `passage-l` / `-r`; its exit is the 26 s beat), the pass behind the waterfall
  (~27–29 s, #1224: its sheet a curtain arced round the cliff, `jungle/curtain.ts`, the run on a chord behind it turned
  45° off the passage's line, in through the water and out again, spray, a kick and a splash at each crossing,
  `CurtainSplash.tsx`, the sheet parted round the car), an airtime crest past it, a jump gap over the ravine cut across
  the east valley (~33 s, #1181: `config.ts` `RAVINE`, a terrain `ravines` entry; #1228: stone walls, mist welling to under its rims and a river on its floor so it reads from the seat), a climbing helix out of the east valley
  to 40 s and a slow run west for the fight. Its valley stretches run in a trench the track carves (`createHeightFunction`),
  whose walls hide the toucans.
- **Sky Harbour (9):** built (#1175, `sky/skyTrack.ts`, its storyboard and seconds at the top): a station launch on Harbour
  Island's east shore, a lift north past the lighthouse (~70 from its centre), a 60° first drop off the island's north edge
  through the cloud sea's top into a dip under it ridden in a whiteout (~15–16.5 s: a dark section with the `cloud` look,
  white fog and no muzzle flash, `DarkSections.tsx`, under a camera veil over the sky dome, `sky/Features.tsx`), the climb back
  out past a waterfall ~45 off the rails (`config.ts` `FALL_ISLE`), round west and back south, a jump gap between the two
  `JUMP_ISLES` (~25 s; their turf is the floor, `skyLayout.ts` `skyFloor`, so the ramps' towers stand on them), an airtime
  hill, the corkscrew round the mooring mast (31 s, ~90 from it, the airship beyond), a helix down round the island's
  south-west to 40 s and the slow run east along its south shore for the fight (`SPEED.finale` 22, half the 45 it was before
  #1498, so the Roc's carries and rocks have time on it), broken by two breakable jump humps (~51.5 s and ~56.4 s,
  `BREAKS`) whose rails the Roc's rocks knock out ahead of the car.
- **Haunted Mine (10):** built from its brief (#1341, `mine/mineTrack.ts`, its storyboard and seconds at the top,
  `docs/levels/level10.md`): a station launch out of the lamp room (lit sets with a lantern each side, `mineLayout.ts`), a
  lift up the trestle (5 s), a 70° plunge down the shaft between the headframe's legs under its wheel (8 s), runaway swerves
  north through the narrow drift (~10–20 s, its timber sets ±26 off the rails) with a side rail 64 to the car's right for
  ~6 s (`config.ts` `SIDE_RAIL`, the skeleton miners' race, #1339), the drift opening east into the unlit cavern (21 s),
  the crossing south-east low over the lake (~9 s over the water), round onto the geode straight pointed dead at the spire
  (34 s), a left jog onto the helix round it (38 s, the Wyrm's first phase), the helix's last turns kept plain for the Coil
  (50–56 s, `COIL_CLEARANCE` round the rails, #1414) and the brake run from 56 s: the run ends on the fight.

## Rules for building rides

- **Comfort, checked on every level** (`src/track/rideComfort.ts`, `rideComfort.test.ts`, #761): no 2 s stretch whose view
  turns faster than 110°/s on average, at most 4 s of the run over 90°/s, no 0.1 s snap over 350°/s. Levels 1–5 sit
  inside it; level 6's first rebuild went to 280°/s for seconds and snapped at 900°/s in a hall too small for its speed,
  and Alex found it dizzying. Speed is the lever: halve the speed and every turn rate halves. An inversion is a slow,
  floating roll (3 s or more), never a whip.
- **Something to shoot through every element** (principle 4, checked): the smoke's `pacing` step holds each level to its
  `budgets.json` `pacing` ceilings (longest gap with no target, share of the run with none), and CI runs it on every PR
  that touches a level's ride or spawns. Spawns follow the ride: when the route changes, its targets move with it; on a
  climb the targets are on the wall beside and above the rider, during an inversion they stay in frame.

### What the rider must see (#925, from Alex's playtest of the gym, 23 Nov)

The gym's ride passed every gate and was, in Alex's words, a complete disaster: nine seconds of nothing at the jump and
the drop, the Medusa on screen for two seconds, a sixteen-second crawl round the Tree with nothing to shoot. The gates
counted any live enemy whose centre projected into the viewport, so enemies behind walls, under the floor or specks
across the hall all counted. These rules come from that playtest; each says how it is checked.

1. **A target counts only if the rider can shoot it** (checked). `__SC_TEST__.sight()` (`src/testing/lineOfSight.ts`)
   counts a live enemy or exposed weak point only when it is inside the view, at least `MIN_ENEMY_PX` and has a clear
   line from the camera (no opaque mesh in front of it) to its origin or to the middle of what draws it: a golem's origin
   is its feet, which a bank of lava hides while its body stands in view (#937). The `pacing` gate and the review run on that count, played as a
   player who lands 3 hits a second on what they can see (`PLAYER_HITS_PER_SECOND`): a stretch only leftovers would fill
   is empty.
2. **Every element is a shooting moment** (checked by `pacing`): a spin, a roll, a jump, a drop and a lift hill each
   get targets placed where the rider looks during it, not where the track was a second earlier. A roll over a set
   piece puts the targets round the set piece, in frame through the roll.
3. **Set pieces happen where the action is** (seen in the review): a jump, a drop or an inversion faces a landmark and
   has a wave on it. A thrill against a blank corner of the hall is wasted seconds.
4. **The boss fight is framed** (checked: `pacing.bossFramedShare`, `bossFraming` in `e2e/pacingMetric.mjs`): from
   the boss's arrival, one of its weak points is shootable for at least that share of the fight (60% unless the level's
   budget says more). The ride turns round the boss, not away from it, and the run ends on the fight: the finale is the
   climax, never a slow crawl past empty scenery (checked: `pacing.afterBossSecondsMax`, `bossTailProblems`: the run ends
   at most that long after the boss falls, his encore left out (#2686); ~2.5 s is the target). The fight ends the run, never the timer: a boss the pacing
   step's player leaves standing fails the level (`bossStandingProblems`, #2033).
5. **Waves last** (seen in the review): a wave's enemies spread along the stretch they belong to and stay there (on
   walls, perches, slow orbits), so it is a stretch of shooting, not one cluster killed in a one-second burst at its tell.
6. **Storyboard beats are contracts** (checked in each ride's track test): every beat of a level's storyboard lands
   inside the run. A beat is not dropped, or moved after the run, to make something else fit; cut or move it only with
   Alex's OK on the level's `steering` issue (the gym's Arch went "after the run" in #761 without one).
7. **Effects look right from the seat** (seen in the review): look at every effect from where the rider passes it, above
   and inside included. No camera-facing sprite seen edge-on or from above, no flames under what is burning, no hard or
   pixelated sprite edges, and an effect fades before the camera goes into it.
8. **No flicker** (seen in the review's `flicker` list): a region of the screen that jumps in brightness for one step and
   comes straight back is a light popping, z-fighting or a blinking sprite. Find each spike's cause; explained ones (a
   muzzle flash, a kill) go in the PR. Checked (#2035): the pacing step counts the spikes on the scene canvas, without the gun (#3068), every 0.5 s and
   fails a level with a region over its `budgets.json` `pacing.flickerSpikesMax` (`flickerKnownOver: "#<open issue>"` warns).
   The review counts the same way and prints `flicker: worst N / ceiling M` (#2079); its `every 100 ms step` line, not
   gated, shows a strobe faster than 0.5 s.
9. **Something to shoot is not something easy to shoot** (checked: budgets.json `challenge`, `challengeMetrics` in
   `e2e/pacingMetric.mjs`, #1058): rules 1 and 2 are cheapest met by a cluster parked in front of the camera, and that
   makes the run easy (Alex, 25 Nov: "perhaps too easy"). Spread, movement and escape keep a run a skill. The model player
   (`PLAYER_HITS_PER_SECOND` on what it can see) scores at most `baseScoreShareMax` of the level's `maxScore` before the combo
   multiplier (0.8); in 90% of
   the run's seconds no more than `bunchingP90Max` shootable enemies (2) share one aim-assist circle (44 px of a 720 px
   view, the blaster's touch snap), so one sweep never clears a wave; and its boss takes at least `bossSecondsMin` (12 s)
   to beat. The kill share (enemies killed over enemies that came into play) is reported beside them: an enemy that
   escapes is part of the challenge.
10. **The picture keeps changing** (reported by the review, not gated, #2418): `same picture longest:` is the longest stretch in
   which every frame has the same composition, `same picture longest in the boss fight:` the same for the fight, and beside
   them stands the share of the fight with at most one thing to shoot. A long one is a climb into empty sky or a boss hanging
   in one place: look at those seconds on the sheet. It judges the whole frame, not the boss alone: one who moves about before a
   backdrop that holds still counts as the same picture.

**Every PR that changes a ride, its waves, a boss or a level's effects runs the ride review and posts it**:
`npm run build && npm run review -- --level <id>` (`scripts/rideReview.mjs`, about 3 minutes in a cloud session) writes
`e2e-results/review/<id>/sheet.jpg` (a frame every 2 s, each labelled with its time, track and what is shootable, red when
nothing is) and `review.json` (the timeline, gaps, the boss's framing, flicker). Look at the whole sheet before shipping,
put its summary lines in the PR body, and QA looks at it again.
Add `--phone` for the same ride on an upright phone (390x844, in `<id>-phone/`), which sees far less to each side: what is
shootable on the desktop may never enter its view. `npm run review:table` sets every level's phone figures beside its desktop's (#2288), `-- --night --phone` a phone's Night Rides beside its day, `-- --tablet` an iPad's beside a phone's (#3100).
Both ride as a good player. Add `--hits 1` to either to ride as a beginner (#3055), who still has the boss before them as the
ride stops: the review prints `THE RIDE ENDS ON NOTHING` when he has left, and the table gains a column for the ending.

- Clearance from **everything solid**, railings, stairs and props included, never only the
  blockout's pieces (level 6 rode through the pit's railing on 19 Nov because they weren't checked).
- A near miss is measured: the closest the rider's eye passes to a solid at speed, per element.
- Inversions: the rider's up follows the track's roll; the HUD stays upright.
- Phones: the same ride, the same elements; effects scale with the quality preset.
- Each level's ride storyboard lives at the top of its track file, with the second each beat lands.
