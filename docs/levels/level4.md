# Level 4, Antarctica: design brief (#1351)

Steering #1347: the ten levels must stop feeling like the same thing in a different world. This brief says what only
Antarctica has and turns it into build issues. Before: `level4-sheet-before.jpg` (the ride review, 2 Dec 2026, a frame
every 2 s).

## Identity

Every other world is solid underfoot and warm enough to move in. Antarctica is the one where **the cold is a force**:
it stops things, keeps things and breaks things. Its snowmen are snow come alive, its ice holds what froze in it long
ago, and its ground is a shelf of ice floating on black sea. Here the rider's shots freeze, the walls are full of
frozen shapes, a storm cracks the world in half, and at the end the cold turns on the train itself. The aurora is the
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
| 13–17 | The ice cave: blue dark, snowmen on its floor | The dark section every level has (Desert's tomb, Ocean's glass tunnel, Jungle's temple, Theme Park's tunnel), lit blue; the review's flicker spikes start here (14.0–14.6 s) |
| 18–22 | Out into the blizzard, "Snowmen Incoming!" twice | A 7 s fog pulse with streaks (`weatherPulse.ts`): the Desert's sandstorm in white; the world is the same after it |
| 22–28 | Up the ridge, snowmen rising and sinking, the airtime crest | The snowmen sinking back into the snow (#1059) is the level's one behaviour of its own |
| 29–38 | The bobsled helix round the Ice Fortress, "Brutes!" | The fortress wheels round the frame as scenery and is never used; skua rings again |
| 38–50 | "A Roar from the Ridge!", the Yeti far up the valley | A big thing perched ahead with weak points to cut, like the Kraken (3) or the Golden Blimp (1); the car cruises a straight valley and nothing changes |
| 50–53 | The Yeti falls; the run ends 2.9 s later | The 50 and 52 s frames are empty, but short; the fight ends at 10.4 s, short of a finale |

## Signature moments

**(a) Special mechanic: Flash Freeze** (#1381). Every kill leaves an ice statue for ~1.5 s: a skua freezes and drops like
a stone, a snowman stands frozen. Shoot a statue and it shatters ("Shatter!"), and its shards freeze every enemy near it,
who become statues in turn. The rider picks between the next target and the statue beside a pack; chains are the skill.
No other world turns its kills into ammunition.

**(b) Set pieces**
- **The Thaw** (#1382, the surprise, 13–17 s): the ice cave's walls are clear blue ice with snowmen frozen inside them,
  dark shapes the car's light sweeps across. As it passes they crack out of the walls onto the floor ahead. The dark
  section holds its wave in plain sight.
- **The Mammoth in the Glacier** (#1383, shot to trigger, 29–40 s): a woolly mammoth frozen in the glacier wall the helix
  circles. Hits crack the ice; crack it open and the mammoth tears free, trumpets and stampedes down the slope through
  the brutes, flinging snowmen ("Stampede!"). Missed, it stays frozen.

**(c) Mid-run twist: the shelf breaks** (#1384, 18–28 s). The blizzard no longer pulses: it builds up the ridge until the
valley is white, and at the airtime crest a boom and a crack race across the ice shelf below. The valley floor splits
into floes with black water between, the storm blows out to a clear aurora, and the helix's foot and the Yeti's valley
are ridden over broken sea ice, snowmen standing on drifting floes.

**(d) The boss: the Yeti's Deep Freeze** (#1385, 40–58 s). The fists phase as today, from the moving car. Then the Yeti's
roar flares the aurora and the cold hits the train: frost races along the rails, the car grinds to a stop and frost grows
in over the screen's edges. The Yeti strides across the floes to the stopped car, and its chest is fought up close with
the frost closing in. The kill cracks the ice off the rails and the car rolls on to the brake run: the run ends on the
fight, which lasts 12 s or more.

## Variety row

| Ride elements | Enemy behaviours | Boss mechanic | Special mechanic | Mid-run event |
|---|---|---|---|---|
| Station launch, lift hill up the valley, first drop, near miss under the cave's mouth, the ice cave (its walls thaw), climbing turn up the ridge, airtime crest, bobsled helix round the glacier, the valley run over the floes, **the freeze** (a timed stop mid-run under attack), brake run | Snowmen that rise from the snow and sink back (#1059); snowmen frozen in walls that thaw out; snowmen standing on drifting floes; skuas wheeling; kills that freeze into statues; a thawed mammoth that tramples the brutes | The Yeti freezes the train to a stop and comes to it across the floes | **Flash Freeze** (kills become statues; a shattered statue freezes its neighbours) | **The shelf breaks** (a building blizzard cracks the ground into floes and black water) |

Checked against `docs/RIDE-KIT.md`, the levels' configs on main and the two briefs merged when this was written
(`level1.md`, `level2.md`; `docs/LEVEL-KIT.md` has no variety table yet, #1359; #1360 compares the briefs):
- **The freeze is a stop, not a reversal or a lift.** Level 5 rides its fight backwards facing the Titan
  (`infernoTrack.ts`), level 1's blimp carries the car off the rails (#1370), level 2's sinkhole changes the ground under
  the final lift (#1365). Stations and the Inferno's turntables stop the car for a second or two; nothing else stops it
  for a whole phase. If another brief stops the train for its boss, Antarctica keeps it: cold is what stops things.
- **The shelf breaking is the world coming apart, not the light changing** (level 2's haboob, #1363) or a ride rolling
  across the park (level 1, #1372). It replaces today's blizzard pulse, which the level 2 brief named as the sandstorm's
  twin; level 2 keeps its storm as a haboob. If level 9's brief (#1357) keeps a whiteout it should be cloud, not snow.
- **Flash Freeze chains by freezing, not exploding.** Level 1 scores by the colour you pick (#1367), level 2 shoots a
  trace in the sand (#1361). If a later brief adds explosive chain kills (barrels, arcs), ours is two-step (kill, then
  shatter) and only ice does it.
- **The mammoth is released, not dropped or buried.** Level 2's dune slip buries a pack under falling sand (#1364): an
  avalanche that buries snowmen was the first idea here and was dropped for that reason. If level 8's brief (#1356) has a
  stampede, the jungle's comes from a herd or the temple; ours is one beast out of the ice.
- **The Thaw is a dark section whose walls hold the wave**: level 1's mirrors show decoys (#1369), level 2's mirror lights
  the tomb (#1362). Level 10's Wyrm (#1337) bursts from rock as a boss; ours is a wave out of ice.
- **The aurora stays the Yeti's tell** (#1336); no other level should take polar lights.

## Build issues, in build order

1. #1381 Flash Freeze (special mechanic)
2. #1382 The Thaw (set piece; the ice cave)
3. #1383 The Mammoth in the Glacier (shoot-to-trigger set piece)
4. #1384 The shelf breaks (mid-run twist)
5. #1385 The Yeti's Deep Freeze (boss phase that changes the ride; waits on #1384, whose floes it strides across and
   which re-times the second half)

Each waits on this brief; 1–4 are independent of each other (the mammoth's and the Thaw's victims become statues if #1381
has landed). Each PR shows the review sheet before and after, holds `RIDE-KIT.md` "What the rider must see" and the
`challenge` gate, keeps `scene.level4` inside its ceilings, and updates level 4's variety row.
