# Level 4, Antarctica: design brief (#1351)

Steering #1347: the ten levels must stop feeling like the same thing in a different world. This brief says what only
Antarctica has and turns it into build issues. Before: `level4-sheet-before.jpg` (the ride review, 2 Dec 2026, a frame
every 2 s).

## Identity

Every other world is solid underfoot and warm enough to move in. Antarctica is the one where **the cold is a force**:
it keeps things and breaks things. Its snowmen are snow come alive, its ice holds what froze in it long
ago, and its ground is a shelf of ice floating on black sea. Here the rider's shots freeze, the walls are full of
frozen shapes, a storm cracks the world in half, and at the end the Yeti comes over the broken ice onto the train. The aurora is the
Yeti's (#1336); everything else should feel like ice: crack, freeze, shatter, thaw.

## Today's run, honestly

From the review (seed 1337, this session's Chrome, not `--match-ci`): nothing shootable 7% of 53 s, no gap of 1 s or
more (longest 0.4 s at 25 s), boss framed 88% (out of sight 0.4 s at 39 s), base score share 65%, 106 of 160 killed,
bunching p90 2, the Yeti down in 10.4 s, the run over 2.9 s after it falls. Level 4 has no `challenge` override and sits
inside the defaults. The numbers are fine; the run is not its own.

| Seconds | What happens | What is wrong |
|---|---|---|
| 0–2 | The station among ice crystals and pines, "Scout Party" | Pines: the same scatter as the Theme Park (1) and Jungle (8) |
| 2–10 | The lift, scouts, then "Skuas!" wheeling round it | Birds ringing the lift: the Desert's crow Vs (2) and the Theme Park's balloon rings (1) with black-and-white wings |
| 10–12 | The crest, the golden target, the first drop | Fine; nothing on the drop that only snow could be |
| 11–13 | The dive at the ice cave's mouth (#3174, `iceCaveMouth.ts`): an arch of broken blue ice with icicles round a glowing hollow, the rails running in under it | Seen coming from the top of the drop; until then the cave was a snowbank |
| 13–17 | The ice cave: blue dark, snowmen on its floor | The dark section every level has (Desert's tomb, Ocean's glass tunnel, Jungle's temple, Theme Park's tunnel), lit blue; the review's flicker spikes start here (14.0–14.6 s) |
| 18–22 | Out into the blizzard, "Snowmen Incoming!" twice | A 7 s fog pulse with streaks (`weatherPulse.ts`): the Desert's sandstorm in white; the world is the same after it |
| 22–28 | Up the ridge, snowmen rising and sinking, the airtime crest | The snowmen sinking back into the snow (#1059) is the level's one behaviour of its own |
| 29–38 | The bobsled helix round the Ice Fortress, "Brutes!" | The fortress wheels round the frame as scenery and is never used; skua rings again |
| 38–50 | "A Roar from the Ridge!", the Yeti far up the valley | A big thing perched ahead with weak points to cut, like the Kraken (3) or the Golden Blimp (1); the car cruises a straight valley and nothing changes |
| 50–53 | The Yeti falls; the run ends 2.9 s later | The 50 and 52 s frames are empty, but short; the fight ends at 10.4 s, short of a finale |

## Signature moments

**(a) Special mechanic: Flash Freeze** (#1381; its shatter chain cut by #1360: a kill that takes the group round it is
level 5's lava bombs). Every kill leaves an ice statue for ~1.5 s: a skua freezes and drops like a stone, a snowman
stands frozen. A statue is solid ice and stops a shot, so a pack behind a fresh kill hides behind it until the rider
shatters it ("Shatter!", a small bonus) or it falls. The rider orders the kills: take the back of a pack first, or spend
a shot on the ice. No other world's kills stay in the way.

Built (#1381): `combat.freeze` on level 4 (`combat/flashFreeze.ts`). Each kill's pop ends in a breath of frost and the
enemy stands in one shared ice material for 1.5 s: a skua hangs 0.2 s, then tumbles down and breaks on the snow; a snowman
stands 0.9 s, then sinks. Its hit sphere is a `kind: 'statue'` target: the bullet pool gives the shot to the nearest ice
on its path, piercing or not, and nothing behind it is hit; aim assist never pulls toward ice. A shot shatters it: ice
shards, a glass crack, "Shatter!" and 5 points at the combo (bonus score, outside `maxScore`, in the server's limits).
After: `level4-sheet-freeze.jpg` (seed 1337, this session's Chrome): 92 statues, 15 shattered, 15 of the model player's shots
stopped by ice; nothing shootable 5% of 53 s, no gap of 1 s, boss framed 9.1 of 10 s, base score share 59%.

**(b) Set pieces**
- **The Thaw** (#1382, the surprise, 13–17 s): the ice cave's walls are clear blue ice with snowmen frozen inside them,
  dark shapes the car's light sweeps across. As it passes they crack out of the walls onto the floor ahead. The dark
  section holds its wave in plain sight.
- **The Frozen Wave** (#2568, the climb, 2–9 s): a wave that froze as it broke stands over the lift, and the car climbs up
  its barrel: the wall on the right, the lip and its icicles overhead, the aurora on the left, skuas flying single file down it.
  Built (`arctic/frozenWave.ts`). Before and after, at 2, 4, 6, 8 and 12 s: `level4-frozen-wave-before-after.jpg`.
- **The lift and the whaler** (#2905, the ridge, 20–26 s): the rider climbs beside a chairlift, up its red and white pylon to the hut
  at the top; over the crest a whaler lies locked in the ice wall and her bowsprit, icicles and lantern pass overhead (~26 s). Built in
  `arctic/scenery.ts`; the walls' beds, ledges and cracks are shading (`arctic/snow.ts`). Before and after: `level4-ridge-before-after.jpg`; at night: `level4-ridge-night.jpg`.
- **The Mammoth in the Glacier** (#1383, shot to trigger, 29–40 s): a woolly mammoth frozen in the glacier wall the helix
  circles. Hits crack the ice; crack it open and the mammoth tears free, trumpets and stampedes down the slope through
  the brutes, flinging snowmen ("Stampede!"). Missed, it stays frozen.
  Built (#1383: `arctic/Mammoth.tsx`, pure `mammoth.ts`), with two changes from the brief, measured on the shipped
  ride: the block stands on the helix's east floor and takes hits on the **approach (22–29 s)**, the only stretch that
  looks into the helix (once the car circles it, the floor sits ~45–90° off the heading, past the camera's look-ahead);
  freed, it breaks out under the helix's upper turn (29–32 s) and leads the car round the helix's outer floor, ~50°
  ahead and turned side-on to the seat (32–39 s, on the ride's clock, which slow-mo holds back: `rideSeconds`), pulls up
  so the car is past it before the Yeti rises (#2330), and flings the snowmen in its path: the brutes' 33 s wave
  (`formationOrigin` `ahead: 220`) rises in its way at ~35 s and walks into it again at ~38.5 s (a firing review flings
  4; the rider shoots the rest first). It is the day ride's (`mechanics.mammoth`, masked on the Night Ride and in
  Boss Rush like the sluice; a Grand Tour stage keeps it). The brutes' placement is meant for both outcomes: the Night
  Ride shares the wave list, and a block never shot leaves them where they rise, ahead of the car round the helix.

**(c) Mid-run twist: the shelf breaks** (#1384, 18–28 s; built: `biomes/arctic/shelfBreak.ts`). The blizzard no longer pulses: it builds up the ridge until the
valley is white, and at the airtime crest a boom and a crack race across the ice shelf below. The valley floor splits
into floes with cold deep water between, the storm blows out to a clear aurora, and the helix's foot and the Yeti's valley
are ridden over broken sea ice, snowmen standing on drifting floes. In the fight (#2512, #2727) the Yeti's landings bring down ice cliffs: brash whitens the sea, then every
floe stands on end and slides under, the water lies black, and the aurora comes down onto it: three pictures in his last eight seconds.

**(d) The boss: the Yeti Boards** (#1385, 40–58 s; was the Deep Freeze, changed by #1360: holding the car still for a
phase is level 6's Medusa). The fists phase as today, from the moving car. Then the Yeti's roar flares the aurora, and it
bounds down off its perch and across the floes beside the train and leaps onto the front car. The car rolls on over the
floes while the Yeti hauls itself back along the train towards the rider, its chest opening each time it rears up to
roar; a window's hits knock it back a car, a missed one lets it climb a car closer (never past the car ahead of the
rider's). The kill topples it off into the water and the car runs on to the brake run: the run ends on the fight,
which lasts 12 s or more.

## Variety row

| Ride elements | Enemy behaviours | Boss mechanic | Special mechanic | Mid-run event |
|---|---|---|---|---|
| Station launch, lift hill up the valley, first drop, near miss under the cave's mouth, the ice cave (its walls thaw), climbing turn up the ridge, airtime crest, bobsled helix round the glacier with a zero-g roll in it over the broken shelf and the Mammoth (#2564, 32–36 s), the valley run over the floes, **the boarding** (the Yeti rides the train over the floes), brake run | Snowmen that rise from the snow and sink back (#1059); snowmen frozen in walls that thaw out; snowmen standing on drifting floes; skuas wheeling; kills that freeze into statues that block the shot; a thawed mammoth that tramples the brutes | The Yeti bounds across the floes onto the train and climbs along it at the rider | **Flash Freeze** (kills become ice statues that stop a shot until shattered) | **The shelf breaks** (a building blizzard cracks the ground into floes and black water) |

Checked against `docs/RIDE-KIT.md`, the levels' configs on main and the two briefs merged when this was written
(`level1.md`, `level2.md`; `docs/LEVEL-KIT.md` has no variety table yet, #1359; #1360 compares the briefs):
- **The boarding is the boss on the train, not a stop, a reversal or a lift.** The first idea, the Deep Freeze, stopped
  the car for the boss's phase, and so does level 6's stone gaze (#1395); #1360 gave the stop to the Medusa, whose myth
  it is. Level 5 rides its fight backwards facing the Titan (#1389), level 1's blimp carries the car off the rails
  (#1370), level 2's sinkhole changes the ground under the final lift (#1365); none comes aboard.
- **The shelf breaking is the world coming apart, not the light changing** (level 2's haboob, #1363) or a ride rolling
  across the park (level 1, #1372). It replaces today's blizzard pulse, which the level 2 brief named as the sandstorm's
  twin; level 2 keeps its storm as a haboob. If level 9's brief (#1357) keeps a whiteout it should be cloud, not snow.
- **Flash Freeze leaves the kill in the way.** Level 1 scores by the colour you pick (#1367), level 2 shoots a trace in
  the sand (#1361). Its first form chained, a shattered statue freezing its neighbours; with level 3's Live Water and
  level 5's lava bombs that made three levels whose one shot took a group, and #1360 left that to the bombs.
- **The mammoth is released, not dropped or buried.** Level 2's dune slip buries a pack under falling sand (#1364): an
  avalanche that buries snowmen was the first idea here and was dropped for that reason. If level 8's brief (#1356) has a
  stampede, the jungle's comes from a herd or the temple; ours is one beast out of the ice.
- **The Thaw is a dark section whose walls hold the wave**: level 1's mirrors show decoys (#1369), level 2's mirror lights
  the tomb (#1362). Level 10's Wyrm (#1337) bursts from rock as a boss; ours is a wave out of ice.
- **The aurora stays the Yeti's tell** (#1336); no other level should take polar lights.

## Build issues, in build order

1. #1381 Flash Freeze (special mechanic)
2. #1382 The Thaw (set piece; the ice cave) — built: `iceCaveThaw.ts`, `IceCave.tsx`, the cave's `breakOut` wave
3. #1383 The Mammoth in the Glacier (`frees-the-beast` set piece; built)
4. #1384 The shelf breaks (mid-run twist)
5. #1385 The Yeti Boards (boss phase that changes the ride, was the Deep Freeze, #1360) — built: `yetiBoard.hot.ts`
   (the bound, the car it is on, the climb and knock-back, the topple), `Yeti.tsx` (the train's four cars ahead of the seat,
   drawn only while it fights)

Each waits on this brief; 1–4 are independent of each other (the mammoth's and the Thaw's victims become statues if #1381
has landed). Each PR shows the review sheet before and after, holds `RIDE-KIT.md` "What the rider must see" and the
`challenge` gate, keeps `scene.level4` inside its ceilings, and updates level 4's variety row.
