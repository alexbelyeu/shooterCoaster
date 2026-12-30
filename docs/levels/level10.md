# Level 10: Haunted Mine, the brief

Steering #1347: no level should feel like "the same thing in a different world". This brief (#1358) says what only
the mine has and turns it into the build issues at the end. `level10-review.jpg` next to it is today's run (the review
sheet, `npm run review -- --level level10 --quality low`, 2 Dec 2026: a frame every 2 s, red where nothing is shootable).

## Identity

Every other world has a sky, or at least light coming from somewhere. The Haunted Mine is the only one where **the
rider cannot see**. It is a hole in the rock that the miners never came back out of, and the dark down here belongs to
what lives in it: bats that see by sound, lamps whose flames won't stay put, skeletons still working the last shift, and
a blind worm that hunts by ear. Light is borrowed here, a few lanterns and the crystals' glow, and halfway down the old
workings were never lit at all. So the rider sees the way the mine's creatures do: **by echo**. Every shot is a ping, and the dark
answers it. The other briefs leave darkness to this level (1, 3, 5 and 6 say so); here it is a mechanic, not a look.

## Today's run, honestly

From the sheet and `review.json` (60 s ridden, 4% with nothing shootable, longest gap 0.6 s, boss down in 12.3 s,
killed 132 of 182, bunching p90 2):

- **The mine is never dark.** Every frame is the same even purple light, wall to wall, from the station to the end. Its
  one idea, a lantern-lit hole in the ground, isn't on screen; it reads as a purple room.
- **0–2 s, the station.** A blue box and a flock of bats against a purple wall, "Bats!". Level 1's walk-on with bats for
  balloons.
- **2–8 s, the lift up the trestle.** Bats in Vs and rings ahead of a chain lift: level 1's and level 2's lift
  (balloons, crows) again. The headframe wheel is the one mine-shaped thing.
- **8–12 s, the shaft drop.** The car drops into an open hall, not a shaft: there is no rock close to the car. The
  review's flicker spikes all start here (9.6–11.5 s), and the run's one 0.6 s gap is at 8.4 s. Since #3052 the crest
  opens on four bats over the cavern floor and four wait at the shaft's foot (`level10-first-drop-phone-before-after.jpg`).
- **12–16 s, the drift.** Two timber sets with lanterns, then open cave again; the drift is as wide as the hall and lit
  like it, nothing like a tunnel.
- **16–36 s, the crystal cavern.** The longest stretch and the flattest: 20 s of the same cyan and violet crystal
  clusters with bats over them, the targets thinning to 1–3 from 26 to 34 s. The lake (`hasWater`) is a flat dark floor
  the camera never notices.
- **36–40 s, the helix round the spire.** Busy (6–10 targets) and the best-framed stretch.
- **40–52 s, the boss.** Level 1's Golden Blimp and its golden balloons, in a cave; the hall goes grey under it. Framed
  well (shootable 12.1 of 12 s) and nothing to do with a mine.
- **52–60 s, after the boss.** The run rolls on 7.6 s past the kill (the 56 s frame has nothing shootable), against
  RIDE-KIT's "the run ends on the fight".
- **Enemy behaviour.** One enemy, the bat, in the same v / ring / spiral formations every level's flyers use. Nothing
  haunted: no ghosts, no miners, nothing that only lives underground.

## Signature moments

**(a) Special mechanic: Echo** (#1410, Alex's sonar prompt). In the mine's dark, an enemy is only its glowing eyes. Every
shot is a sonar ping: where it lands, on rock or bat, a short warm flare lights it, and every enemy its unseen echo
reaches is outlined for ~1.5 s (no drawn ring since #1756: Alex found the rings strobe-y; a held trigger flares under 3
times a second). A kill on an outlined enemy pays "Echo!", and a bat caught in a ping flinches out of formation, its
own sonar jammed. The rider shoots the dark to see it, then shoots what it shows. First in the drift ("Shoot the Dark!"),
then everywhere in the unlit cavern.

**(b) Set pieces.**
- **The Singing Geode** (shoot to trigger, #1413): in the dark cavern the ride's straight points at the great geode at
  the spire, one tall crystal humming. Hit it and it sings: one cavern-wide echo outlines every enemy for 3 s, the bats
  stall and drop, the crystals ring down the walls in a wave, and the note wakes the Wyrm, which bursts out of the rock at
  it. The rider calls the boss in. Missed, the cavern stays black and the Wyrm comes anyway, a moment later.
- **The skeleton miners' race** (#1339, kept): in the narrow drift, skeletons in ore carts race the train on a side rail,
  their headlamps the only warm light in the dark, and throw picks before they peel off.
- **The ghost leaves the body** (the surprise, enemies reacting to each other, #1339 with #1338): kill a skeleton miner
  and its headlamp's flame lifts out of the skull as a ghost lantern and comes after the car. Every miner is two targets,
  the second one angry.

**(c) Mid-run twist: the Ghost Shift** (#1411; was the Blackout, changed by #1360: the lights failing is level 7's Grid
Down). The crystal cavern (~21 s) is the old workings, unlit for a hundred years, its lanterns cold and its machinery
rusted still. As the car enters it the shift bell rings three slow strokes down the shaft behind it and the dead shift
clocks on: the cold lanterns catch with ghost-green flame down the line, each flame lifting out as a ghost lantern
(#1338) that drifts after the train; ore carts start rolling on the cavern's old tracks with skeletons aboard; the ore
stamp at the lake's edge pounds on the beat; a cage drops down a side shaft. The rest of the run the dark mine works
round the car: green flames, rolling carts, red eyes and the rider's echoes. Nothing goes out; what was dead starts up.

**(d) The boss: the Mine Wyrm, blind, and the Coil.** On the helix round the geode (#1337) the Wyrm hunts by sound:
before each lunge its ear crystals turn to the last echo, so a shot on the far wall turns it away and bares its flank,
and the rider steers the boss with where they shoot. Break its back crystals and it dives, then bursts out round the
geode's foot and **coils round the helix's last turns** (#1414; was Swallowed, changed by #1360: the car riding inside
the boss is level 8's Guardian): the car rides through its coils for ~5 s, its plated body arching over and under the
rails, its crystal heart showing between two coils on the inner side and turning to the last echo. Crack the heart and
the coils go slack and slide off into the lake; the brake run starts there and the run ends on the kill.

## Variety row

| Ride elements | Enemy behaviours | Boss mechanic | Special mechanic | Mid-run event |
|---|---|---|---|---|
| Station in the lamp room, chain lift up the trestle under the headframe wheel, the plunge down a closed shaft into the dark, runaway swerves through a narrow drift (near misses on the shoring) with a side rail beside it, the dark crossing of the cavern low over the lake, the straight at the Singing Geode, helix round the geode, **the coil** (the car rides through the boss's coils on the helix's last turns), brake run | Bats that see by sound and flinch out of formation when pinged; skeleton miners racing the train in ore carts on a side rail and throwing picks; ghost lanterns rising from the dead lamps when the shift clocks on; a killed skeleton's flame rising as a ghost that hunts the car | The Mine Wyrm is blind and lunges at the rider's last echo; its last phase coils round the helix and the car rides through its coils | **Echo** (every shot is a sonar ping that shows what is in the dark) | **The Ghost Shift** (the shift bell rings and the dead lamps and machinery start working round the car) |

Checked against `main` on 2 Dec 2026 (`docs/LEVEL-KIT.md` has no variety table yet, #1359; merged briefs: levels 1, 2,
3, 4, 5, 6 and 9):

- **Darkness is ours by agreement.** Levels 1, 3, 5 and 6 drop darkness or name it the mine's; level 2's haboob leaves a
  red dusk, level 6's fire alarm is amber, levels 4 and 9 have weather. The Night Rides are a mode with their own lighting.
  Level 7's brief has a city power cut (Grid Down, #1406), and #1360 gave the lights-out event to it: the mine's dark
  is a place, unlit from the cavern on, and its mechanic is the echo.
- **Echo vs level 2's sand wakes** (#1361): wakes are shot as a trace in the ground; the echo *reveals* and the reveal is
  the point. Level 2's brief already asked #1360 to keep both. **Echo vs level 1's Hall of Mirrors** (#1369): the mirrors
  show decoys, the echo shows only what is real.
- **No ghost train.** Level 1's brief keeps the ghost-train and mirror ride; the mine has no pop-up scares or props. Its
  haunting is its own lamps and miners.
- **The Singing Geode is not Ring the Bell** (level 1, #1368: a booth game whose prize is fireworks) **nor the sun mirror**
  (level 2, #1362: lights its tomb for good). The geode lights nothing for good and kills nothing (level 5's lava bombs
  are the area kill): it shows the whole dark for three seconds and calls the boss.
- **The ghost leaves the body vs level 4's Flash Freeze** (#1381): a statue is inert, stays where it died and blocks the
  shot; the ghost is a new enemy that comes after the car.
- **The Coil** is the only boss that wraps the track. Swallowed, its first form, was level 8's Guardian too (#1419), and
  #1360 left the car going inside a boss to the temple. Level 1's blimp tows the car through the air, level 3's Kraken
  drags the rails under the sea, level 4's Yeti boards the train, level 6's Medusa stops it, level 5's Titan chases it
  backwards, level 2's sinkhole opens under it, level 9's Roc breaks the rails ahead.
- **The Ghost Shift vs level 1's Runaway Wheel** (#1372): one ride breaks loose across the park; here the whole dead
  works start up in place. Level 6's alarm empties a building (#1392), level 8's Bloom grows the jungle in (#1418).
- **Dropped from the epic's ride (#1341):** the splash across the lake (level 3's splashdown, and its brief asks the mine not
  to take a flooded tunnel). No dynamite (level 5's brief: an area weapon is the Inferno's).
- **Shared elements, kept on purpose:** the chain lift, near misses (2, 4, 5) and a helix (6). The dark section every
  level has (1, 2, 4, 8, 9) is here the whole back half of the run, and the side-rail race is the mine's alone.

## Build issues, in build order

All P1, M4, `agent:blocked` until this brief merges. Each PR shows the review sheet before and after and holds the
`pacing`, `bossFramedShare` and `challenge` gates.

1. #1410 Echo, the special mechanic. **Built**: the drift (~9–21 s, the shaft's foot to the cavern) rides dark (`mineTrack.ts` `darkSections`, its lanterns out); `combat/echo.ts`, `biomes/mine/EchoPings.tsx`, `Bat.tsx`.
2. #1341 (built) The ride from this brief (rewritten): lamp room, shaft plunge, the narrow drift with its side rail, the geode
   straight, the helix and its last turns for the coil, the run ending on the fight.
3. #1411 The Ghost Shift, the mid-run twist (was the Blackout, #1360). **Built**: the bell at the drift's end (~21 s), its eleven cold lanterns catching down the line with every other one freeing a ghost lantern, the cart loop's two ghost carts and the ore stamp pounding the score's 2 + 2 + 3 (`biomes/mine/ghostShift.ts`, the machines' frame-by-frame rules and the stamp's clock in `ghostShift.hot.ts`, `Features.tsx`); dark from the drift to the end. Not built: the cage down a side shaft.
   **Boss Rush** rides the same dark from the drift to the end (`darkSections` is the track's), but the shift never clocks on there
   (the mechanic is `notInBossRush`, like Echo and the Geode): no bell, the cold lanterns stay out and the carts and the stamp stand
   still. Kept on purpose: the shift is the run's twist and Boss Rush is the fight alone; the crystals' cold light and the muzzle
   flash still show the cavern (#1825).
4. #1413 The Singing Geode, shoot to show the cavern and wake the Wyrm. **Built**: `biomes/mine/singingGeode.ts` and `SingingGeode.tsx` (a `prop` target on the geode straight, 34–38 s; its wide echo `GEODE_ECHO` reveals every bat for 3 s, the crystals' wave through `GeodeGlow`, "The Geode Sings!" `GEODE_SINGS` in `maxScore`); the note calls the boss in up to 2 s early (`bossModel.ts` `BOSS_CALL`): the Wyrm bursts out sooner).
5. #1337 (built) The Mine Wyrm, blind, hunting echoes: `MineWyrm.tsx`, `wyrmMotion.hot.ts`. It bursts out of the floor at 40 s on the helix, each hunt rears to the newest echo not off its own body (every shot pings while it fights, `ECHO_LISTENER`) or, with none for 3 s, the car, strikes there clamped to the frame, and dives (back crystals shut); its crystals broken, it dives and resurfaces on its heart under a rain of rocks. The Geode wake-up (#1413) and the Coil (#1414) are still to come.
6. #1414 (built) The Coil, the boss's ride-changing phase (was Swallowed, #1360): `wyrmCoil.ts` / `wyrmCoil.hot.ts` on the track's `coil` span (`mineTrack.ts`).
7. #2563 (built) His roost: bats pour off his back as its first crystal breaks and out of the rock as he plunges for the Coil (`ROOST_POURS`, `roostPour` in `src/levels/configs/level10.ts`).

Kept, with notes from this brief added: #1338 ghost lanterns (the flames the Ghost Shift lights; a spawn hook for #1339), #1339
skeleton miners (on #1341's drift rail; the ghost leaves the body), #1340 the cave's look (the geode's singing crystal; it
reads lit and black). #1345 (pacing and challenge back on target) runs last, after all of them.
