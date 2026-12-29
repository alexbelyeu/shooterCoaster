# Level 2: Desert, the brief

Steering #1347: no level should feel like "the same thing in a different world". This brief (#1349) says what only
the desert has and turns it into the build issues at the end. `level2-review.jpg` next to it is today's run (the review
sheet, `npm run review -- --level level2`, 2 Dec 2026: a frame every 2 s, red where nothing is shootable).

## Identity

The desert is the world that **buries things**. Sand moves like water here: it swallows the tomb, hides the scorpions
under it, slides off a dune, falls in on itself, and a storm can wipe the whole afternoon off the sky. Everywhere else
the ground is a floor; in the desert the ground is the enemy's element and the level's weather. The heat-and-light half
of it is the sun: low, enormous, behind the Pyramid, and the only light the tomb ever gets is what the rider lets in.

## Today's run, honestly

From the sheet and `review.json` (57 s ridden, 7% with nothing shootable, boss down in 14.3 s, killed 122 of 175):

- **0–3 s, the station.** Two scorpions in reach, seven more too small to shoot. A walk-on of enemies on sand, as level
  1's balloons are a walk-on over grass. Nothing says desert but the colour.
- **3–11 s, the lift hill.** Crow Vs against the sky, well paced (5–6 targets), but it is level 1's lift with crows for
  balloons: a chain up, birds in formation ahead. Since #2415 it climbs an avenue of broken colossi, crows
  bursting off their heads (`level2-first-lift-before-after.jpg`).
- **11–17 s, the drop and the tomb.** The best idea in the level and its emptiest stretch: 0.7 targets on average at
  14–16 s, frames nearly black except two torches. It is the same torchlit passage with glyphs that level 8's temple has
  (`TemplePassage.tsx`), and the scorpions on its floor are only seen in the muzzle flash.
- **16–21 s, the sandstorm.** A 7 s fog-and-streaks pulse that sweeps in and clears back to the same afternoon: the
  `weatherPulse.ts` machinery and envelope level 4's blizzard uses, recoloured. The world is unchanged after it.
- **21–31 s, the canyon jump, esses and airtime.** Busy (5–12 targets), but the jump gap is the same element as levels 6,
  8 and 9, and the trackside scorpion packs between crow Vs are any level's mid-run.
- **29–50 s, the last stretch.** Was bare brown dunes; since #2509 it crosses the city the desert buried, minarets standing in
  pale sand that the Giant Scorpion brings down as it ploughs through (`level2-buried-city-before-after.jpg`).
  A long chain raises the city's half-buried houses out of the sand, a quarter with each milestone (25, 50, 75, 100), their windows
  lit and the shaded dunes gold; the boss ploughs under those its claws reach (#2902, `level2-buried-houses-before-after.jpg`).
  The final lift climbs through what is left of the old town (#2946, `level2-old-town-before-after.jpg`; day, night, phones, before over or
  left of after): two towers inside its turn lean their upper storeys out over the rails, and the rails cross flat roofs where there was one
  pale slope. By night the sand stays dark under a long chain, so the windows light the ground.
- **32–46 s, the Giant Scorpion.** Framed well (shootable 11.1 of 14 s), but it is every boss's dance: burst out of a
  perch, strike, burrow, burst out again. Nothing about the ride or the world changes.
- **46–57 s, after the boss.** The run rolls on 10.6 s past the kill with nothing to shoot (sheet frames 50–56 s red):
  the finale is a slow crawl over empty flats, against RIDE-KIT's "the run ends on the fight".
- **Enemy behaviour.** Scorpions burrow away unscored (`SAND_BURROW`) and crows fly off (`CROW_FLEE`): the same slip-away
  every level has (`SNOW_SINK`, `STREET_DROP`, `TOUCAN_FLEE`, `SKUA_FLEE`, `KITE_FLEE`, `PUFF_FLEE`).

## Signature moments

**(a) Special mechanic: sand wakes.** Some scorpions travel under the sand, a furrow ploughing towards the track with a
plume of dust at its head. Shoot the head and the scorpion is blown out of the ground ("Unearthed!", a bonus); miss it and
it surfaces beside the rails and strikes. You lead a moving line in the sand, a target with no body: only a world made of
sand can do it. Used at the station and on the sand before the door (#1361).
**Built** (#1361): `EnemyWave.wakes` on the station's pack (4 of 9) and the pack before the door (3 of 5); the path,
its head on the drawn ground and the hit window are `src/entities/spawning/sandWake.ts`, the look `Scorpion.tsx`, the
bonus `scoring.ts` `UNEARTHED` (+15). A slot with no clear way in (under the rails high overhead) walks from the start.

**(b) Set pieces.**
- **The sun mirror** (shoot to trigger): a bronze mirror on a mast by the Pyramid's west door, turned away. Hit it on the
  drop and it swings round to throw a shaft of sunlight down the passage: the dark ride goes gold, the glyphs light up, the
  scorpions on the floor stand in the beam. Missed, the tomb stays dark. The only dark section the rider lights, and the
  only one lit by the sun (#1362).
- **The dune slip** (shoot to trigger): on the esses, a pack crosses below a dune whose crest overhangs. Shoot the crack
  and the cornice lets go; the sand pours down and buries the pack ("Buried Alive!"), and the car rides through the dust
  (#1364).
- **Carrion** (the surprise, enemies reacting to each other): kill a scorpion on open sand and the nearest crows break
  their V and spiral down to the body. Every kill is a lure; the rider picks where the murder lands (#1366).

**(c) Mid-run twist: the haboob.** A wall of dust a kilometre high is on the horizon from the station and grows all the
way up the lift. It swallows the Pyramid while the rider is inside; the car comes out of the east door into it. When it
passes (~21 s) the desert is not the one the rider left: a low red sun through the dust, an ochre sky, long shadows, for
the rest of the run. The canyon, the esses and the boss all happen in the storm's dusk (#1363).

**(d) The boss: the sinkhole.** With both claws and the tail broken, the Giant Scorpion dives and the flats inside the
final lift's turn cave in: a funnel of pouring sand opens, cacti and the last scorpions slide in, and its stinger rears
out of the centre while the final lift climbs round the rim, the rider looking down into it. Until the lift
it ploughs on ahead of the rider, its stinger open a hit every 2 s (#2424) with most of its hits kept for here (#2322). The kill throws it up out of the throat and the
funnel drags it under, and the run ends on that, not 10 s later (#1365).
A player who hasn't beaten it as that hole leaves the view gets one second chance (#2335): it burrows there, its furrow
runs ahead, and the hole opens again ahead of the ride with the damage it has taken kept.

## Variety row

| Ride elements | Enemy behaviours | Boss mechanic | Special mechanic | Mid-run event |
|---|---|---|---|---|
| Station launch, lift hill at the Pyramid, 62° drop, near miss under the door's lintel, dark ride through the Pyramid (lit by the rider's shot), climbing U-turn, jump gap over the canyon, banked esses, airtime hill, slalom, final lift round the sinkhole | Scorpions travel under the sand as wakes and surface to strike; crows in Vs that spiral down to a scorpion kill (carrion) | Sinkhole: the ground under the fight caves in and the last phase is fought in the funnel from the final lift | Sand wakes: shoot the trace in the ground, not a body | Haboob: a dust wall seen coming from the start that leaves the rest of the run in a red dusk |

Checked against `main` on 2 Dec 2026: `docs/LEVEL-KIT.md` has no variety table yet (#1359) and no other `docs/levels/level*.md`
brief has merged, so the check is against today's levels:

- **Dark ride** is shared with levels 4 (ice cave), 8 (temple passage) and 9 (whiteout); the **jump gap** with levels 6, 8
  and 9. Elements may repeat; neither is the desert's signature. What only the desert's dark ride has is the sun mirror.
  Today the torchlit passage with glyphs is a near twin of level 8's: the mirror makes them different, and if #1360 wants
  more, level 8 keeps the torches and the desert's passage goes to sunlight alone.
- **Mid-run event**: today's sandstorm pulse and level 4's blizzard are one event in two colours. The haboob replaces the
  desert's; level 4 keeps the pulse (its brief, #1351, may change it).
- **Don't-shoot targets** (level 6's climbers, #518) were the first idea for this level's mechanic (mirage decoys) and were
  dropped for that reason.
- **Hidden enemies**: if level 10's brief (#1358) keeps Alex's sonar idea, it reveals hidden enemies before they are shot;
  sand wakes are shot as the trace itself. Different input, same family; #1360 should keep both or ask the desert to give
  way last, since sand is the only floor wakes work on.
- **Boss**: no other boss changes the ground the ride runs over.

## Build issues, in build order

All P1, M4, `agent:blocked` until this brief merges. Each PR shows the review sheet before and after and holds the
`pacing`, `bossFramedShare` and `challenge` gates.

1. #1361 Sand wakes, the special mechanic. Built.
2. #1362 The sun mirror, shoot to light the tomb. **Built** (`desert/SunMirror.tsx`, pure rules in `sunMirror.ts` and `sunMirror.hot.ts`).
3. #1363 The haboob, the mid-run twist. **Built**: `mechanics.haboob` on the level (`desert/mechanics/haboob.ts`), `desert/haboob.hot.ts` (timing, from the sandstorm wave's start on level time), `desert/Haboob.tsx` (the wall, `DUSK`), the desert's `AtmosphereConfig.dusk`.
4. #1364 The dune slip, shoot to bury a pack. **Built**: `desert/DuneSlip.tsx` (the dune, cornice, crack target, slide sheet and dust), pure rules in `duneSlip.ts` (where the dune stands from the `slip` wave's start, its shape, the pack's spots) and `duneSlip.hot.ts` (the front, the kill test); `EnemyWave.slip` on the esses' second pack, `BURIED` in `scoring.ts`. The variety table's term is `dune-slip`.
5. (after #1361).
5. #1365 The sinkhole, the boss's ride-changing phase, and the run ending on the fight (after #1363). **Built**: pure rules in `bosses/scorpionSinkhole.ts` (where, its shape over time, the stinger's place in the throat), the dive and the funnel in `GiantScorpion.tsx`, the hole in the ground in `desert/sandRipples.ts` (`SINKHOLE_HOLE`). It opens at `HOLES[0]`, and for a slow player again at `HOLES[1]` (#2335). The funnel sits on the outside of the final lift's turn, where the lift heads: a point inside the turn stays at right angles to the rider's view. The desert's clutter keeps off its mouth (`offSinkhole`), and the crows still up scatter at the kill (`CROW_FLEE.scatters`), so the run ends ~4.5 s after it. Cacti tipping in and the last scorpions sliding in are not built.
6. #1366 Carrion, crows that answer a scorpion kill (after #1361). **Built** (pure `entities/enemies/carrion.hot.ts`: who answers, the spiral, the ring, the lift-off; `Scorpion.tsx` calls `answerKill`, `FlapBird.tsx` poses the crow).
