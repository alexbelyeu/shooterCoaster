# Level 3, Ocean: design brief (#1350)

Steering #1347: the ten levels must stop feeling like the same thing in a different world. This brief says what only the
Ocean has and turns it into build issues. Before: `level3-sheet-before.jpg` (the ride review, 2 Dec 2026, a frame every 2 s).

## Identity

Every other world is ground the ride runs over. The Ocean is the only one with a surface the ride crosses: above it the
open lagoon, the sea stacks and the arch; below it the glass tunnel, the reef and whatever lives down there. Its water is
not a floor but the thing that acts: it stands up as a wave, it turns into a whirlpool, it hides the
Kraken and in the end it swallows the track. Its creatures live in the water and go back under when missed (`SEA_DIVE`),
and it has the game's one friendly giant, the whale. The level should feel like the sea doing things to the ride, not a
blue backdrop behind targets.

## Today's run, honestly

From the review (seed 1337, this session's Chrome, not `--match-ci`): nothing shootable 7% of the run, longest gap 0.7 s,
boss framed 88%, base score share 76%, bunching p90 4 (4+ in one aim circle for 2 s from 28 s), the boss down in 10.6 s.
CI's `pacing` read it at 75% / 3 / 12.5 s after #1186 (level 3's own `bunchingP90Max` is 3); this Chrome reads it over
two limits, so the build issues hold it with margin.
After #1466 (the sea dives when the Kraken falls, so the run ends ~4.5 s after the defeat) the pacing step read bunching p90 4,
with fewer calm seconds after the boss to dilute 4+ in one circle at 15, 18 and 28–32 s; the flying fish's lines at spread 8
brought it to 3 (pacing step `--match-ci`, seed 1337: 8% of 60 s, longest gap 1.5 s, base 75%, 4+ only at 15 s and 28 s).

| Seconds | What happens | What is wrong |
|---|---|---|
| 0–10 | Station, "Into the Deep!", the lift: six lines of seven jellyfish hanging in the sky either side | Lines up the lift: the Desert's crow Vs (2) and the Park's balloon rings (1) in another colour. Jellyfish in the air, not the sea. Since #2413 the lift climbs through a galleon's wreck, jellyfish hanging in her ribs, and out between two sea stacks (`level3-first-lift-before-after.jpg`) |
| 11–13 | Over the top, the whale breaching far out, the first drop to the splashdown | The whale is 4000 units away and scenery; the splashdown is the run's best moment and lasts a second |
| 13–18 | The glass tunnel under the sea, "Sharks!": shark lines circling it | 0 shootable at 14 s; the dark section every level has (Desert's tomb, the Park's tunnel, Antarctica's ice cave, Jungle's temple) |
| 18–28 | "Flying Fish!", "Jellyfish Bloom!" over the camelbacks | The same flat blue sea and far specks in every frame (20–28 s); the golden target (12–21 s) is every level's |
| 28–32 | The corkscrew through the sea arch | The arch is a black silhouette for one frame; 16 shootable and 5 in one circle at 32 s, the run's bunching peak |
| 35–40 | The second lift, "The Kraken Rises!" | Nothing tells you it is coming; it appears on cue |
| 40–49 | The Kraken: tentacles surface round the fight run, their sucker pads shot, then the head and its eye | A big thing hovering ahead with weak points to cut, like the Golden Blimp (1) or the Yeti (4); the ride doesn't change. Down in 10.6 s. Since #2422 jellyfish are dragged under beside it: three pairs down the right of the rails from 42 s, the last under the sea (`level3-kraken-company-before-after.jpg`) |
| 49–53 | After the Kraken sinks: 4.3 s to the end (was 11.3, #1466) | The sea's creatures dive with it (29 still up at the defeat, never met), so the boss win ends the run on the defeat's hold, not a cruise (`RIDE-KIT.md` rule 4) |

The sea never changes from the first frame to the last, and nothing the rider does changes it.

## Signature moments

**(a) Special mechanic: Charge the Jelly** (#1374; was Live Water, changed by #1360: a kill that takes the group round
it is level 5's lava bombs). Every hit on a jellyfish charges it: its bell swells a size, the lamp inside it spreads warm light through the folds (`level3-jelly-lamp.jpg`, #2514);
the third hit pops it for four times its base. A charged jelly left alone for just under a second bursts by itself for
half its base (#3070; it used to dive unscored, and a beginner's shots popped nothing: `3070-ocean-first-pops.jpg`). Every jelly is a choice: one shot and on to the shark line, or stay on it for the big pop and
let something slip past. No other level's targets change worth under the rider's fire.

**(b) Set pieces**
- **Free the Whale** (#1380, shot to trigger, 13–18 s): in the glass tunnel, the whale from the first drop hangs in a
  ghost net beside the glass, its floats glowing. Shoot the four floats and the net falls away; the whale sings and
  swims up to the light. It fills the tunnel's empty frame, and it pays off later: see (d). Built (#1380,
  `ocean/whaleRescue.ts`); the ram is built too (#1486, below). The floats are live only inside the tunnel, and the tunnel's
  shark lines are spread 6, not 4.5: while the rider shoots the floats, the lines left alive otherwise bunched four in one aim circle.
- **The Rogue Wave** (#1375, 19–26 s): out of the tunnel, one huge swell rises across the lagoon and rolls at the ride,
  its face lit through with sharks swimming inside it; the camelbacks' crest carries the car over its lip in spray.
  The only world whose ground stands up. Built: `level3-rogue-wave.jpg` (the ride review, 24.0–27.3 s, a frame every 0.3 s).

**(c) Mid-run twist: the Maelstrom** (#1378, shipped, 31–40 s). As the car rolls through the sea arch, the lagoon starts to turn.
A whirlpool opens in its middle and deepens into a funnel, the reef and an old wreck showing on its walls; the bloom's
last jellyfish circle in toward the eye and are swallowed if not shot. The second lift crosses over its rim, and the
Kraken rises out of the eye. The sea you finish in is not the sea you started in, and the boss is foreshadowed.

**(d) The boss: Dragged Under** (#1376, shipped). A run that freed the whale (#1486): 0.4 s after the rider goes under
it charges up out of the deep beside the eye and rams the head's face (bubbles, a thump, camera trauma) at 1.6 s, and
the stagger holds the eye open 2 s (`krakenMotion.ts` `RAM`, `eyeShutUnder`); it never hurts the Kraken or scores. Phase 1 as before, the tentacles' pads shot over the open lagoon
(40–46 s). The fight run then dives under the lagoon (46.5 s) and runs on at depth to 54 s before it climbs out: the
track names that stretch (`TrackParams.dragUnder`, from `oceanTrack.ts` `DRAG`), and the rails stay where they are.
Two more tentacles rise either side of where the rails meet the sea, arch over them and haul under as the car passes
(placed by ride distance, so a defeat mid-grip still finishes the haul). Once the pads are gone the head, instead of
surfacing, hangs over the stretch tipped face down with its eye just under the surface ahead of the rider, opening and
shutting; the rider shoots it from below. The eye has 5 hp (#2514): two jellies in his grip as the car goes under and one as it climbs out take the other shots, so the fight ends when it did at 10 (#2442), and a player who lands one hit a second beats him too. Before that: It was cut to 9 before the eye opened ahead of the dive (#1747): at 12 (14 put the fight over the nightly boss step's 20 s window) the pacing step's player still had it at 2 hp as the car left the sea, and it sank and rose again for 4 s more (17% of the run with nothing to shoot); at 9 it falls under the sea. To the same end the eye shuts for 0.4 s every 3 s (it was 0.5 s every 2.3 s), the head comes up 0.2 s after the last pad (it was 0.6 s), and the last pad stays open through its slam (pacing at CI's settings: 7%, down in 13.5 s).
When the rider is more than `UNDER.reach` (400) short of the sea's edge, the stretch has no room left ahead of them, they are already out, or the track has no `dragUnder` (Boss
Rush on another track, the turntable), the head falls back to surfacing the old way (`surface()`). With #1466 the
sea's creatures dive when the Kraken falls, so the run ends 5 s after the defeat (the review: 52.0 s to 57.0 s). Still to
come: the freed whale ramming the Kraken and holding the eye open (#1380).

## Variety row

| Ride elements | Enemy behaviours | Boss mechanic | Special mechanic | Mid-run event |
|---|---|---|---|---|
| Station launch, lift along the shore, crest crawl, first drop to a **splashdown**, glass tunnel under the sea, camelbacks **over a rogue wave's lip**, corkscrew through the sea arch, second lift over a whirlpool, **dragged under** (the boss pulls the track into the sea), climb out, helix, brake run | Creatures that dive when missed; jellyfish that swell and glow under fire; sharks riding inside a wave; jellyfish spiralling into a whirlpool and swallowed; a whale that is freed and fights for you | The Kraken drags the track underwater and is fought from below, its eye looking down through the water | **Charge the Jelly** (every hit swells a jellyfish, the third pays four times its base; left alone it bursts for half) | **The Maelstrom** (the lagoon turns into a whirlpool the Kraken rises from) |

Checked against `docs/RIDE-KIT.md`, the levels' configs on main and `docs/levels/level1.md`, the one brief merged when
this was written (no LEVEL-KIT variety table yet: #1359 adds it, #1360 compares the briefs):
- **Dragged Under is not the Mine Wyrm's dive** (#1337, level 10): the Wyrm dives into rock and bursts out somewhere
  else; the Kraken never dives in this phase, it takes the rider down to it. **It is not level 1's tow** (#1370): the
  Golden Blimp lifts the car off its rails into the air; here the car stays on its rails and the rails go under the sea.
  The Kraken's phase 1 already surfaces its tentacles in new spots; that stays and is not the hook.
- **Charge the Jelly is not the Barker's Call** (level 1 doubles a called colour for whoever shoots it): here the rider
  makes one target worth more by staying on it, and loses the big pop by leaving it. Live Water, its first form, was a kill spreading through
  the water; #1360 left that shape to level 5's lava bombs.
- **The Maelstrom is not weather or a flood**: nothing falls from the sky and the water does not rise; the sea changes
  shape round one point. Storms, sandstorms (2), blizzards (4), whiteouts (9) and darkness (10) belong to the others, and
  so does the Inferno's lava if its brief picks a rising tide that chases the car. No other world reshapes its own ground.
- **Free the Whale is not Ring the Bell** (#1368): the Park's shot fires a show to shoot; ours frees an ally that changes
  the boss fight. The whale stays the only creature in the game that is never a target.
- **The Rogue Wave is a wave, met once**: if another level adds surf or a flood it gives way, or the Ocean keeps it as
  the one wave and theirs becomes rising water.
- **Going under**: the glass tunnel and the dragged-under fight are the game's only rides below a surface; the Mine (10)
  goes underground, which is rock, not water, and should not take a flooded tunnel.

## Build issues, in build order

1. #1374 Charge the Jelly (special mechanic; was Live Water, #1360)
2. #1375 The Rogue Wave (set piece, 19–26 s)
3. #1376 Dragged Under (boss phase that changes the ride; fixes the 11 s cruise)
4. #1378 The Maelstrom (mid-run twist; waits on #1376, which moves where the Kraken rises)
5. #1380 Free the Whale (shoot-to-trigger set piece; waits on #1376 for the whale's ram)

Each waits on this brief; 1–3 are independent of each other. Each PR shows the review sheet before and after, holds
`RIDE-KIT.md` "What the rider must see" and the `challenge` gate, and updates level 3's variety row.
