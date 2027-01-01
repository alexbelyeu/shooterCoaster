# Level 8: Jungle Ruins, the brief

Steering #1347: no level should feel like "the same thing in a different world". This brief (#1356) says what only the
jungle has and turns it into the build issues at the end. `level8-review.jpg` next to it is today's run (the review sheet,
`npm run review -- --level level8`, 2 Dec 2026, the `--match-ci` Chromium: a frame every 2 s, red where nothing is
shootable).

## Identity

The jungle is the world that **grows**. Everything else in it was built by people and is being eaten: roots split the
temple's steps, creepers climb the rails, the canopy closes over whatever stands still. And under the green is the only
world with a **machine** in it: the temple was built to keep people out, and it still works. Its builders tamed the river
on a sluice, strung a bridge over the gorge, and put a guardian in the stone. Two forces, then: the green that swallows,
and the stone that wakes. Everywhere else the world is a backdrop the car passes; here it grows back across the car's
path, and the temple answers the rider for trespassing.

## Today's run, honestly

From the sheet and `review.json` (60 s ridden, nothing shootable 25% of it, boss framed 73% and down in 17.8 s, killed 92
of 140, bunching p90 3). #1183 is already on the pacing and challenge numbers; this is about what the run *is*.

- **0–2 s, the station.** Under a canopy, a V of toucans far off. A walk-on, as level 1's balloons and level 2's scorpions
  are.
- **2–12 s, the lift.** Toucan Vs, a ring, FRENZY at 8 s: well fed (4–8 targets), but it is level 1's rings and level 2's
  crow Vs up a lift, in toucan colours. The temple is a shape on the horizon.
  *Since #2421 the lift climbs up through a strangler fig, two trunks and three storeys of leaves
  (`stranglerFig.ts`; before and after in `level8-first-climb-before-after.jpg`).*
  *Since #2562 the waves from the station to the helix are smaller rings, each hung where that second has open air; the
  trees hid most of the wide ones, and of the "Temple Run!" spiral below.*
- **14–18 s, the drop and the cut.** "Temple Run!" spirals into the trees: at 14 s nothing is shootable and 12–19 toucans
  are hidden behind the canopy. The snapjaws in the cut (16–18 s) are the level's best idea, a plant that rears at the car,
  but they sink back unscored like every level's slip-away (`SNAPJAW_SINK`, beside `SAND_BURROW`, `SNOW_SINK`,
  `TOUCAN_FLEE`).
- **20–26 s, the temple passage.** Spiders on the west face, then the dark ride: torches, glyph panels and spiders on the
  side walls, 1.1 targets on average and red at 24 and 26 s. (Since #2328 a ring of eight
  toucans, #2476, waits outside the east door, framed in the doorway from 25.4 s.) Level 2's tomb is the same torchlit passage with glyphs
  (level 2's brief keeps the torches here and sends the desert's to sunlight, #1362).
  Since #2690 the spiders come faster than they can be shot and put out the lamps they cling over, pair by pair, on both walls at once; shot, the lamps come back.
- **26–29 s, behind the waterfall.** The best-looking moment in the level (the curtain, #1224) and its emptiest: red at
  26 and 28 s, 1.6 s with nothing to shoot. The car passes behind the water and nothing is there.
- **30–38 s, the jump and the helix.** The ravine jump (#1181) is the jump gap levels 2, 6 and 9 also ride; then 0.3–0.8
  targets through the helix (red at 34 and 38 s). The open east valley is the same canopy seen from above as the lift.
- **40–58 s, the Temple Guardian.** It tears out of the ground far ahead and slams and hurls rubble while the slow run
  west closes on it. Since #2507 it does so beside the rails near the straight's end and wades over them twice (section d).
  Every boss's fight: something big ahead with weak points, the ride unchanged. The run ends 2.1 s after the kill.
  *Since #2621 his waking turns the day to a deep amber dusk over 38–43 s (`guardianDusk` in `jungle/bloom.ts`): he stands
  dark against it and his open glyphs are the brightest thing in the frame (before and after, desktop and phone, in
  `level8-guardian-dusk-before-after.jpg`). The Night Ride keeps its night.*
  *Since #2857 he turns pale bone in it, under a deeper sky, and each bank shows another side of him: far left, close on the right,
  close on the left, then head down (before and after, by day and night: `level8-guardian-moves-before-after.jpg` and `level8-guardian-moves-phone-before-after.jpg`). The ride out of the helix (36-41 s) runs through a ruined colonnade (`colonnade`, `bigLeaves`).
  Since #3010 the ride into it (34-35 s) runs under a grove of giants (`grove`), so an upright phone's sky closes as the frog leaves (28-37 s before and after: `level8-helix-grove-phone-before-after.jpg`, `level8-helix-grove-before-after.jpg`).*

Nothing in the run reacts to the rider but the enemies, and the jungle never does anything a forest in another world
couldn't.

## Signature moments

**(a) Special mechanic: Overgrowth** (#1415). Creepers grow across the rails ahead of the car on the valley stretches,
unrolling out of the undergrowth a second or two before the car reaches them, a seed-pod knot where each crosses. Shoot
the knot and it is cut ("Cut!"); miss it and the car tears through, jolts, and loses speed for a second, leaves slapping
across the view. The rider shoots the path, not only the enemies, and their aim sets how the ride runs. Only a world that
grows can grow over its own track.

**(b) Set pieces.**
- **Shut the falls** (#1416, shoot to trigger): a stone sluice gate stands on the waterfall's lip, its gold glyph in view
  from the drop to the passage's exit. Shoot it shut and the water stops at the lip: the curtain thins to drips just before
  the car arrives, and behind it is a hidden shrine in the cliff, gold-lit, carved masks on its wall to shoot. Missed, the
  car punches through the water as today. It fills the run's emptiest stretch, and it is the only set piece in the game
  that switches a landmark off.
- **Cut the rope bridge** (#1417, shoot to trigger; built: `jungle/RopeBridge.tsx`, pure `ropeBridge.ts`, `EnemyWave.bridge` on the 27 s pack): a sagging rope bridge spans the ravine beside the jump, a pack of
  temple spiders crossing it. Shoot both anchor ropes and it swings down into the gorge with them, a beat before the car
  leaps the gap. The jump every jump level has becomes the jungle's.
- **The temple answers** (the surprise, inside #1418): leaving the passage, the rider sees every glyph on the temple flare
  gold behind them and hears its horn. The ruins notice they've been ridden through.

**(c) Mid-run twist: the Bloom** (#1418). The horn wakes the jungle. Over the ~6 s behind the falls and over the ravine,
it grows: giant creepers heave up and arch over the track, trunks swell, car-sized flowers open along the rails, and the
open east valley closes into a green nave with sunlight in shafts, toucans diving in through the gaps. The helix is ridden
inside it, and the Guardian tears its clearing out of it. Not weather, light or the ground breaking: the world grows in
round the rider and stays grown.

**Built** (#1418): pure `jungle/bloom.ts` puts the growth on ride distance, from the passage's east door (26 s at the
ride's own pace) to grown at 33 s, and the temple's exterior glyphs flare gold there (`sfx().templeHorn` with them) and
settle to a glow. Two dozen creeper arches over the east valley, the ravine and the helix, car-sized flowers beside the rails and
sun shafts through the gaps, all clear of every stretch of the ride, the jump's flight and the Guardian's clearing
(`bloom.test.ts`); one merged mesh grown by a uniform. At night no shafts, thicker fireflies in the nave. Level 8's far
trees went from 400 to 360 to pay for its triangles. The smoke's nightly `bloom` step shoots `level8-bloom-before.png` and
`level8-bloom.png`. Not done here: toucan waves re-placed to dive in through the gaps (the pacing gate passes without it).

**(d) The boss: Swallowed** (#1419). Out of the ground beside the end of the straight, the Guardian wades over the
rails to the other side as its chest breaks, chest deep, and back nearer as an eye does (#2507, `GUARDIAN_BANKS`), or after
a slam there, whichever comes first. When both eyes break, the Guardian lunges and drops its head
across the rails ahead and grinds its jaw open, and the car rides **into its mouth**: a short stone throat, dark but for
its gold heart (the last weak point, where the brow's sun disc was), rubble shaking loose overhead. Break the heart and
the head splits round the car, which bursts out through the crumbling crown into daylight and onto the brake run: the run
ends on the kill. Missed, it pulls its
head back and holds it, jaws open, ahead of the car (#3072). A slow rider's eyes unbroken at 52.8 s, it looms over the rails
beyond the car's reach, eyes over open jaws, and crashes down on them (#3096). With only its heart left it then heaves its head nearer, to the left on
a wide screen, so the last seconds are two pictures (#3333, `3333-guardian-surge-before-after.jpg`). No other boss is ridden through.

## Variety row

| Ride elements | Enemy behaviours | Boss mechanic | Special mechanic | Mid-run event |
|---|---|---|---|---|
| Station launch under the canopy, lift straight at the temple, 65° drop with the temple and the falls ahead, the deep cut, dark ride through the temple's bottom tier (torchlit), behind the waterfall (dry if the rider shut it, into the shrine), airtime crest, jump gap over the ravine beside the rope bridge, climbing helix inside the Bloom's nave, the finale's straight into the Guardian's mouth, brake run | Toucans in Vs, rings and spirals, diving in through the canopy's gaps after the Bloom; snapjaws rearing beside the cut; temple spiders on the temple's faces and walls and crossing the rope bridge | Swallowed: the Guardian lowers its head over the rails and the car rides through its mouth to its heart | Overgrowth: creepers across the rails; shoot the knot or the car is snagged and slowed | The Bloom: the waking temple makes the jungle grow in over the track for the rest of the run |

Checked against `main` on 2 Dec 2026 (the merged briefs for levels 1, 2, 4 and 5; levels 3 and 6 from their filed
issues, #1374–#1380 and #1391–#1395; `docs/LEVEL-KIT.md` has no variety table yet, #1359; #1360 compares the briefs):

- **Overgrowth vs other mechanics.** Level 1 scores by colour (#1367), level 2 shoots a trace in the sand that is an
  enemy (#1361), level 3 chains shocks through water (#1374), level 4 shatters statues (#1381), level 5 airbursts bombs
  (#1377), level 6 guards climbers (#1391). Ours is the only one whose targets are on the track and whose miss costs
  speed. The Yeti stops the train (#1385) and the Medusa's gaze slows it (#1395), each for its boss phase; a run-long
  slowdown the rider earns by missing is the jungle's, and whichever of the three lands first builds the car's runtime
  drag the others reuse.
- **Shut the falls vs the other "reveal" pieces.** Level 2's sun mirror lights a passage (#1362), level 1's mirrors show
  decoys (#1369), level 4's ice walls hold their wave (#1382). Ours turns a landmark off and what it hides is a place. It
  also leaves this level's passage with the torches, as level 2's brief asked.
- **The rope bridge vs the other pack-killers.** Level 2's dune slip buries a pack (#1364), level 4's mammoth tramples one
  (#1383), level 5's drakes drop bombs on golems (#1387). Ours cuts what the pack stands on, over a gorge. "Collapse a
  bridge" was Alex's own prompt: if level 7's (#1354) or level 10's (#1358) brief collapses one, theirs should fall on its
  enemies in stone or steel; a rope bridge cut from under them stays here.
- **The Bloom vs the other twists.** Level 2's haboob changes the light (#1363), level 4's shelf breaks the ground
  (#1384), level 5's Overflow raises lava (#1386), level 3's maelstrom turns the lagoon (#1378), level 6's alarm empties
  the hall (#1392), level 1's wheel rolls across the park (#1372). None makes the world grow. A flood of the valley and an
  eclipse were the first ideas here and were dropped: the flood is the Overflow's shape, the eclipse the haboob's (and
  the jungle already has a Night Ride, #1296).
- **Swallowed vs the other bosses.** The Kraken drags the track under (#1376), the Blimp tows the car (#1370), the
  Scorpion caves the ground in (#1365), the Yeti stops the train, the Titan chases the backwards car (#1389), the Medusa
  slows it. Being ridden through is only the Guardian's. If level 10's Wyrm (#1337/#1358) swallows anything, it should
  be the track ahead, not the car.
- **Shared, and fine:** the dark ride (levels 1–4, 9) and the jump gap (levels 2, 6, 9) are ride-kit elements; neither is
  this level's signature, the falls and the bridge are. Snapjaws sinking back stays a slip-away like the others; their
  behaviour is not this brief's.

## Build issues, in build order

All P1, M4, `type:level`, `agent:blocked` until this brief merges, and each waits on #1183 (level 8's pacing and
challenge back on target), whose waves and Guardian framing they build on. Each PR shows the review sheet before and
after, holds the `pacing`, `bossFramedShare` and `challenge` gates and `scene.level8`, and updates level 8's variety row.

1. #1415 Overgrowth, the special mechanic. **Built** (the `overgrowth` mechanic, `jungle/mechanics/overgrowth.ts`; pure rules in `jungle/overgrowth.ts`, the creepers in `jungle/Creepers.tsx`, the snag's drag in `src/levels/environments/biomes/jungle/snags.hot.ts` (installed through `track/rideDrag.hot.ts`)`).
2. #1416 Shut the falls, the shrine behind the waterfall (shoot to trigger). **Built** (`jungle/sluice.ts`, `SluiceShrine.tsx`).
3. #1417 Cut the rope bridge (shoot to trigger). **Built** (`jungle/ropeBridge.ts`, `RopeBridge.tsx`).
4. #1418 The Bloom, the mid-run twist (with the temple's answer). Built.
5. #1419 Swallowed, the Guardian's ride-changing phase, and the run ending on the kill. **Built** (`guardianThroat.ts`,
   `guardianMotion.hot.ts` stances; Boss Rush and the Grand Tour ride level 8's own track, so it plays there too; on a track
   with no finale straight it fights standing to the end).

They are independent of each other; once #1415 and #1418 have both landed, the Bloom may grow creepers across the helix.
