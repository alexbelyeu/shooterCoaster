# Level 5, Inferno: design brief (#1352)

Steering #1347: the ten levels must stop feeling like the same thing in a different world. This brief says what only the
Inferno has and turns it into build issues. Before: `level5-review.jpg` (the ride review, 2 Dec 2026, a frame every 2 s).

## Identity

Every other world is a place the rider passes through. The Inferno is the only one that is alive and about to go off:
the volcano is the level. Today it is a backdrop that smokes while the rider shoots embers in front of it. In the
brief it is the level's engine: the rider pops the plug that sets it off, it throws bombs the rider can turn on the
enemies, its lava rises over the plain while the car crosses it, and the boss rides that lava after the car. It is also
the only level that rides backwards, so it is the only one where the rider can turn round and watch what is chasing
the car.

## Today's run, honestly

From the review (seed 1337, this session's Chrome, not `--match-ci`): nothing shootable 7% of 60 s (one 1.0 s gap at
28.6 s), the boss shootable 9.4 of 10 s, base score share 74%, killed 106 of 160, bunching p90 2, the boss down in
10.3 s. That is under `challenge`'s 12 s floor on this Chrome (CI's pacing step read 13.5 s on #1254), so the boss issue
lengthens the fight.

| Seconds | What happens | What is wrong |
|---|---|---|
| 0–2 | Station in the lava tube, GO, "Embers Rise!": a column of embers down the rails | A black tube with a target line, the dark opener every ride-kit level has |
| 4–12 | The lift at the volcano's flank, ember spirals either side | Rings of targets up the lift: level 1's balloon rings and level 2's crow Vs in another colour. The volcano is scenery |
| 14–16 | "Eruption!": a lava fountain on the flank, 23 embers rise | The best moment of the run, and it happens *to* the rider; the same eruption comes back as the boss's tell at 38 s |
| 18–20 | The drop tower inside the cone, "Imps Attack!" | The fall is the darkest frame of the run: four small targets in a black cone |
| 22–24 | Out of the exit hole (the near miss), "Drakes Descend!" | The near miss has nothing on it (`RIDE-KIT.md` rule 3); the drakes fly a V like everyone's Vs |
| 26 | "Golems Awaken!" | One golem fills the frame, too close to read |
| 28–36 | Camelbacks over the plain, golem lines on the lava, drakes overhead | Lines and Vs again; the plain never changes. The golems wading the lava rivers are the most Inferno thing here |
| 36–40 | The turntable, "Final Eruption!", 0 shootable at 38 s | The level's own trick (the car turns to face back) is spent on an empty frame |
| 40–50 | The lake heaves embers round the car on the turntable (37–40 s, #2470), then the Magma Titan rises near and wades after it, growing to the surge: vents, heart, crown on a beat | Facing a boss as you ride away from it is the Inferno's. The fight is still a weak-point cycle like every boss's, and the ride does nothing |
| 50–60 | After he falls: 9.6 s, 26 enemies alive | 0 shootable in the 52–58 s frames; the run ends on a cruise, not the fight (rule 4) |

*Since #2689 the climb's embers are small Vs and rings, each hung where that second has open air; the bones and the cone
hid most of the wide spirals above (before and after in `level5-climb-before-after.jpg`).*

*Since #2949 the cone has an inside (`volcanic/throat.ts`): hanging rock, stacks and shelves pouring lava, no guide posts on the
drop tower (before and after, 14 to 32 s, in `level5-throat-before-after.jpg`).*

The flicker lines (bottom rows from 0.7 s) come from the lava's pulse; the Overflow (below) must not add to them.

## Signature moments

**(a) Special mechanic: lava bombs** (#1377, built: `biomes/volcanic/LavaBombs.tsx`, `mechanics.lavaBombs`). The crater lobs glowing bombs on high arcs over the track. Shoot one in
the air and it airbursts, killing every enemy in its blast ("Airburst ×N!"); unshot, it lands beside the rails with a
thump. The densest level in the game stops being a sweep: the rider waits for a bomb to cross a spiral, then fires. No
other level has a target that kills other targets.

**(b) Set pieces**
- **Uncork the volcano** (#1379, shoot to trigger, 16–18 s): at the drop tower's pause, a crust dome with three glowing
  seams plugs the cone's wall. Shoot the seams and it blows: the eruption bursts up the cone past the falling car and
  lights it. Left alone it blows late at the floor. The rider starts the volcano, and everything after follows from it.
  Built (#1379): the plug sits on the cone's wall across from the tower's stop (`volcanic/plug.ts`, `VolcanoPlug.tsx`).
  The third seam blows it with "+120 · Uncorked!" (`UNCORKED`, in `maxScore`), `volcano:uncorked` `{ byRider }` and
  `eruption:start`; the cone floods orange from the hole and the Eruption wave pours out of it. Unshot, it blows smaller
  at the drop's floor with no bonus. The seams are targets only once the car is through the hole in the flank (#1464,
  `seamsOpen`), so a shot up the lift can't reach them through the rock; the plug is the level's (`mechanics.volcanoPlug`).
- **Drakes catch the bombs** (#1387, built: `lavaBombs.caught` in `LavaBombs.tsx`, `DRAKE_CATCH` in `lavaBomb.ts`; the surprise, 24–36 s): a drake snatches a bomb at the top of its arc and carries it
  over the track. Shoot the drake and the bomb falls on the golems below; shoot the bomb and both go; leave it and it is
  flung at the car. An enemy picks up the world's weapon and the rider chooses where it lands.

**(c) Mid-run twist: the Overflow** (#1386, 22–40 s; Alex's "lava rise"). After the uncorking, lava pours over the rim
and out of the exit hole, and its level rises over the plain: rocks go under, trees catch, the golems wade out of it,
and on the camelbacks' valleys the car skims just over it with sparks off the wheels. The plain at 30 s is not the one
seen from the lift, and the Titan rises out of a lake the rider watched fill.
Built (#1386): `volcanic/overflow.ts` (the level on level time, 22-40 s, to 29: a car under the rails), `Overflow.tsx` (one
sheet on the lava shader's `sheet`, three flows over the rim, flames on the trees it reaches, wheel sparks in the
camelbacks' valleys, `overflowRumble`); the enemies and the Titan wade it (`standOn`), golems rise out of it.

**(d) The boss: the Titan's surge** (#1389, 40–57 s). Phase 1 as today. Then he dives into the lake and rides a wall of
lava after the backwards car, out of its face from the chest up; a booster fires and the car races him, facing back. Crown hits
knock the wave back; let it close and it breaks over the car (heat flash, combo lost). His death crusts the wave black well short
of the car, and the run ends there, not 10 s later.
Built (#1389; the booster and the wave's height over the trackside banks, #1743): the car crawls north facing him through
phase 1, and at 48 s, as he dives, a booster on the backwards stretch (`infernoTrack.ts` `BOOST`, a v2 launch zone and its
own beat) races it away at about three times the speed; `titanSurge.hot.ts` (the
front's gap, closing at `SURGE.closeSpeed`, `pushBack` per hit, the catch at the car, the crest, the crust), the dive and
the ride in `MagmaTitan.tsx` (one lava mesh from the lava shader's `streak`, `titanSurgeMesh.ts`, reshaped on game time),
"He's Coming!" as he dives, once the vents and heart are out or at `SURGE.latestS` (9 s into the fight); the crown's hp
(10) holds the fight to ~13 s with the company he throws (#2423: embers off his fists and his dive, drakes over the surge), inside the boss step's 20 s at 2 hits a second (#1781); `MAGMA_TITAN.endsRun`, so the run ends on his fall. The tell is "The Lake Heaves!" (no second
eruption). He bursts out of the wave's face, chest up, the crest curling behind him (`SURGE.stand`, `behind`, #2292), stoops as he nears so
his crown stays in the frame (`rideDepth`), and raises both fists over his head for the last of its hp (`raiseAt`): the biggest he
is all fight. A caught surge is an airburst of lava in the rider's face, trauma and the combo lost (`breakCombo`), never the run.

## Variety row

| Ride elements | Enemy behaviours | Boss mechanic | Special mechanic | Mid-run event |
|---|---|---|---|---|
| Station launch in a lava tube, lift hill at the volcano's flank, through a hole in the flank, drop tower inside the cone, near miss out of the exit hole, camelbacks skimming the rising lava, turntable, **backwards** stretch with a booster (racing the boss), turntable home | Embers in spirals and columns, imps, golems wading out of the rising lava, drakes that catch a bomb and carry it (shoot to drop it on the golems) | The Magma Titan rides a lava surge after the backwards car; crown hits push it back, and his death freezes it behind the car | **Lava bombs** (shoot one in the air to airburst a wave) | **The Overflow** (the lava level rises over the plain toward the rails, set off by the rider's shot at the plug) |

Checked against `main` on 2 Dec 2026: `docs/LEVEL-KIT.md` has no variety table yet (#1359), and the merged briefs are
levels 1 and 2:

- **Lava bombs** are the only area weapon. Level 1's fireworks shells (#1368) are targets that burst for show. If the
  Haunted Mine (#1358) wants dynamite, the mine's should be static; a bomb is read on its arc.
- **Uncork** starts the world's event for the rest of the run; level 1's Ring the Bell rewards with a show and level 2's
  sun mirror lights one passage. Three shoot-to-trigger set pieces, three different jobs.
- **The Overflow vs level 2's haboob** (#1363): theirs changes the weather and light, ours the ground under the run. Level 1
  already says the Runaway Wheel rolls across the park and never after the car, because "the Inferno's rising lava chases".
  If the Ocean's brief (#1350) takes a rising tide, it is the same shape: the Ocean's should change (a tide that drains),
  since the lava rise is Alex's own prompt for this world.
- **The surge vs other bosses**: level 1's Blimp carries the car (#1370), level 2's Scorpion caves the ground in (#1365).
  Ours is a chase on the world's lava with the car racing it. A wave the car outruns facing back belongs here: a Kraken
  tidal wave, if level 3 picks one, should come from the side or ahead.
- **Backwards and the turntable** are this level's alone on `main`. The drop tower is shared with level 6's auto belay
  (both `dropTrack`); here it is where the rider uncorks the volcano. Route choice by shooting a switch is level 6's
  (#702), so this level takes none.
- **Drakes catching bombs vs level 2's carrion** (#1366): their crows react to a kill, our drakes use the world's weapon.
- **The ash storm stays up in the sky** (#2620): from the cone's mouth to the end the ash is a cold violet with its own
  lightning, against the red below. Level 9 rides through its storm; this one is never flown into.
- **No weather, no darkness, no freezing**: ash clouds round the car were dropped (the haboob's dusk, the Mine's dark), and crusting
  lava to trap golems was dropped as too close to whatever Antarctica (#1351) does with ice. Obsidian only appears as the
  boss's ending.

## Build issues, in build order

All P1, M4, `agent:blocked` until this brief merges. Each PR shows the review sheet before and after and holds the
`pacing`, `bossFramedShare` and `challenge` gates, and updates level 5's variety row.

1. #1377 Lava bombs, the special mechanic (built).
2. #1379 Uncork the volcano, shoot to start the eruption (it moves today's Eruption wave to the plug and lights the fall).
3. #1386 The Overflow, the mid-run twist (after #1379, which starts it).
4. #1389 The Titan's surge, the boss's ride-changing phase, and the run ending on the fight (built; its booster, #1743).
5. #1387 Drakes catch the bombs (built).

1 and 2 are independent of each other.
