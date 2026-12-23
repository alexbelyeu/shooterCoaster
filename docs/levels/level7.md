# Level 7, Neon Metropolis: design brief (#1354)

Steering #1347: the ten levels must stop feeling like the same thing in a different world. This brief says what only the
city has and turns it into build issues. Before: `level7-review.jpg` (the ride review, 2 Dec 2026, a frame every 2 s).

## Identity

Every other world is nature, ruins or a fair. Neon Metropolis is the only one that is a machine, running: it has power,
rules, traffic and cameras, and all of it can be turned against the drones or by them. Today it is a backdrop of black
towers with the same lit windows and pink and cyan slabs, and the enemies fight that backdrop (the towers hide most of
them, the bots' magenta is the signs' magenta). In the brief the city's systems are the level: the drones are its
surveillance and hunt as squads behind a spotter's searchlight, the billboard bots obey its crossing signals, its grid
fails mid-run and leaves the enemies the only lights, and the boss fight climbs out of the canyon onto the roofs, where
every hit turns a district's power back on. It is the only level ridden at the bottom of a canyon, so it is the only
one where getting out of it is the climax.

## Today's run, honestly

From the review (seed 1337, this session's Chrome, not `--match-ci`): nothing shootable 29% of 56 s (five gaps of
1.1–1.6 s, at 2.0, 5.5, 10.3, 20.6 and 25.3 s), the boss shootable 10.7 of 13 s and out of sight 0.5 s from 45.7 s,
base score share 70%, killed 81 of 126, bunching p90 2, the boss down in 12.7 s, the run ending 2.9 s after it. The
gates pass because level 7's `pacing` ceiling is the second loosest in the game (35% no-target share; level 8's is 50%): the towers hide 6 to 10
of the live drones in most frames from 6 to 18 s.

| Seconds | What happens | What is wrong |
|---|---|---|
| 0–2 | Station on the avenue, GO, "Billboard Bots!" walking up the pavements | Bots small and magenta against magenta signs; 0 shootable by 2 s. Every level opens on a target line down the rails |
| 2–8 | The lift beside the lift tower, "Drones Incoming!" (a V), "Surveillance Ring!", "Rooftop Patrol!" | A V and rings of drones: level 9's kite raider Vs and storm puff rings, level 1's balloon rings, in cyan. They leave on a timer, not because of anything the rider does |
| 6–12 | The lift's top, ×5 Frenzy | 0 shootable at 6, 8 and 12 s with 4–9 drones behind the towers. "Street March!" at 12 s shows none of its bots |
| 14–18 | The first drop between the drop towers, "Street Sweep!" | 1–2 shootable, 9–10 hidden; the drop faces a wall of windows |
| 20–22 | The head-chopper under the elevated highway, "Lockdown!" | The near miss has nothing on it (`RIDE-KIT.md` rule 3; the 1.6 s gap at 20.6 s); the highway's traffic doesn't read |
| 24–28 | The airtime crest, the hero tower ahead | 0 shootable at 26 and 28 s; the widest view of the run, and nothing happens in it |
| 30–38 | The helix round the hero tower | The best stretch (3–5 drones in view) but four bunched in one circle for 1 s at 35 s; the hero tower is one more dark box |
| 38–40 | Out of the helix, "Searchlight Incoming!" | 0 shootable at 38 and 40 s |
| 40–54 | The Helicopter over the avenue ahead, the car crawling south | Small far down the canyon; searchlight, tail rotor, then hub: the weak-point cycle every boss has, and the ride is a straight that does nothing when the phase changes |
| whole run | The city | The same windows and slabs on every tower; the traffic barely shows; no street, sign or light ever changes |

The flicker lines (up to 50 spikes from 0.8 s, bottom and top rows) are the neon's blink patterns (`cityNeon.ts`). The
blackout must not add to them, and should cut them after 26 s.

## Signature moments

**(a) Special mechanic: Spotted!** (#1404, built: `entities/spawning/surveillance.ts`, `EnemyWave.spotter` on the V, the lift rings and the drop rings; the street rings keep `DRONE_FLEE`). Every drone squad hunts with one spotter, a drone with a warm-white
searchlight sweeping the street ahead. While the beam is off the car the squad hovers in the canyon; when it finds the car
the spotter calls it ("Spotted!") and the squad climbs out of reach a second later. Shoot the spotter first and the squad
goes blind: eyes dim, they drift and never flee, and each blind kill pays a bonus. The beams stand above the roofs, so a
squad behind the towers shows where it is before it comes into view. The rider picks the light first, then cleans up.
This is what makes the city's drones fight unlike level 9's flyers: a squad in the canyons that acts on what its leader
sees, where Sky Harbour's formations fly through open sky.

**(b) Set pieces**
- **Don't Walk** (#1405, CUT, see the build order below; kept as the design it was: shoot to trigger, on a street stretch at 12–20 s): "Street March!" crosses a crosswalk the car rides
  straight at, on a lit WALK figure, the cross street's cars waiting at the red. Shoot the signal and it flips to the
  DON'T WALK hand: the cars pull away and bowl over the bots on the crossing ("Jaywalkers ×N!"), and the rest wait at
  the kerb for the light instead of escaping. The rider throws the city's own traffic at a pack by changing one light.
- **The Big Screen** (#1409, the surprise; built: on a frame off the hero tower's north face, turned to the street the ride runs west along from 22 to 30 s; from the helix no panel on the tower can be framed, every one is at least ~57° off the heading): the hero tower's giant screen shows the rider live, the car on the
  rails from a real drone's camera, "LIVE · NEON 7 NEWS" and the score under it. Shoot that drone and the screen cuts to
  static, then picks up the next drone's feed. In the blackout it is the one big light still on. The feed goes to a drone
  the rider can't see first (off the view, or one the car has passed, filming its tail, #2008), so it is on air a while before
  its drone is a target. Since #2019 it is 294 × 165 (its east end at the wall and its foot where they were), so its top
  clears the street's far towers and the wave banner from about 27 s; the lens frames 9 units round the car and its near
  plane sits 40 short of the car, so the towers between the drone and the car never fill the picture.

**(c) Mid-run twist: Grid Down** (#1406, 26 s on; **built**: `biomes/city/grid.ts`, `GridDown.tsx`, each hub hit relighting a district and the kill the rest since #1408). At the airtime crest a substation far ahead arcs blue-white and the power
fails in a front that rolls block by block across the city and past the car: windows, signs, lamps and traffic lights go
out, the cars stop in strings of red brake lights. Only the hero tower (on its generator) and the enemies stay lit: the
drones' cyan eyes, the bots' magenta faces, the spotters' beams. From 26 s on the brightest things on screen are what the
rider shoots, and the city after the crest is not the one seen from the lift.

**The surges** (#2461, built: `grid.ts` `SURGES`, `gridLights.ts` `surgeGlsl`): through the helix, transformers overload one after
another on the corners the car is about to look at. The blocks round each swell up lit, the blast washes walls and street in its own
colour (amber, green, gold, rose, green) and they die again, 2.4 s each, a slow swell and never a blink. The grid stays down: sky, traffic and
the rest of the city are dark throughout. They step on game time, as the ride does, so they stay with the view through slow-mo.

**"Lockdown!"** (#2291, 22 s; built: `highwayGeometry.ts` `lockdown`). As the car goes under the highway, red slats light up across the
deck's underside and a red-X gate and striped boom stand across each street the ride turns away from; a tight ring of drones hangs over
the closed corner. In the last of the blackout (30–38 s) pairs and threes of drones wait where the helix looks (`STRAGGLERS`).

**(d) The boss: the Helicopter climbs out** (#1407 the track, #1408 the fight). Phase 1 stays in the canyon, the Helicopter
low between the towers ahead. When its tail rotor goes it yaws about and climbs out of the canyon, and the car follows it
up a chain lift on a tower's face, the rider shooting straight up at its hub. Phase 2 is fought on a rooftop circuit, the
only stretch of the run above the city, the Helicopter circling at eye level over the dark city: every hub hit relights
the district under it, and its crash into the street lights the rest in a wave out from where it falls. The run ends there.

## Variety row

| Ride elements | Enemy behaviours | Boss mechanic | Special mechanic | Mid-run event |
|---|---|---|---|---|
| Station launch down an avenue, lift hill beside a tower, 66° first drop between two towers, head-chopper under the elevated highway, airtime crest, climbing helix round the hero tower, the canyon face-off, **the climb** (a chain lift up a tower's face out of the canyon), **the rooftop circuit**, brake run | Drone squads led by a spotter's searchlight that flee when it finds the car and go blind when it dies; billboard bots that obey the crossing signal (march on WALK, wait at the kerb on DON'T WALK) and are bowled over by released traffic; a drone that films the rider for the big screen | The Helicopter climbs out of the canyon and the car follows it up onto the roofs; every hub hit relights a district of the blacked-out city | **Spotted!** (kill a squad's spotter before its beam finds the car and the squad goes blind) | **Grid Down** (the city's power fails in a rolling front at the crest; the enemies are the only lights until the boss falls) |

Checked against `main` on 2 Dec 2026 (levels 1, 2, 4 and 5 merged; `docs/LEVEL-KIT.md` has no variety table yet, #1359)
and the open briefs for levels 3 (#1388) and 6 (#1397):

- **Spotted! vs the other special mechanics**: level 1's Barker's Call picks targets by a called colour, level 2's sand
  wakes are a trace in the ground, level 3's Live Water and level 4's Flash Freeze spread a kill to neighbours, level 5's
  lava bombs are an area weapon, level 6's pests hunt the climbers. None is a squad acting on what its leader sees. Kill
  chains were avoided on purpose (two levels have one): a blind squad is easier to finish, not killed by the spotter's death.
- **Don't Walk vs the other shoot-to-trigger pieces**: level 2's dune slip buries a pack, level 6's crash pads flip one,
  level 5's uncorking starts the eruption, level 1's bell sets off a show. Ours changes a rule the enemies obey and lets the
  city's own traffic act. The bots waiting at the kerb are an enemy behaviour no other level has.
- **Grid Down vs the other events**: level 2's haboob is weather blowing in that leaves the run in a red dusk, the same
  "light changes for the rest of the run" shape. Ours differs in cause (the world's own power, seen failing in a front),
  in effect (the dark shows the enemies up; the haboob's dust hides the far plain) and in ending (the rider turns it back
  on). The Haunted Mine (#1358) is dark from the start and its dark hides enemies (sonar): if its brief picks a lights-out
  *event*, the Mine's should give way, since a blackout is this world's and named in this issue. Level 6's fire alarm is
  a building's alarm lights and sprinklers, no power cut.
- **The climb out vs other bosses**: level 1's Blimp lifts the car off its rails, levels 4 and 6 stop the car, level 3's
  Kraken drags the track under, level 5's Titan chases it on a lava wave, level 2's Scorpion caves the ground in. Ours never
  stops or carries the car: the car climbs on its own rails out of the canyon and the arena changes from a corridor to an
  open ring. Level 1's tow and our climb both go up; theirs is the boss's doing and off the rails, ours is the ride's.
- **The Big Screen** has no counterpart on any merged or briefed level.
- **Ride elements**: the head-chopper, airtime crest and helix are shared kit elements (every level has some); the
  canyon and the climb out of it are this level's. The city has no inversion and no special ride mechanic (no drop track,
  jump gap, backwards or junction); the climb is a chain lift, a plain element. If the variety table (#1359) wants every
  level to own a ride mechanic, a later issue can add one; this brief doesn't take one from another level.
- **Dropped**: a searchlight that "reveals" hidden enemies (too close to the Mine's sonar), a falling billboard that
  crushes a pack (level 2's dune slip), branching streets picked by shooting (level 6's junction), and a chase where the
  boss pursues the car (level 5's).

## Build issues, in build order

All P1, M4, `agent:blocked` until this brief merges. Each PR shows the review sheet before and after, holds the `pacing`,
`bossFramedShare` and `challenge` gates and the `scene.level7` ceilings, and updates level 7's variety row.

1. #1404 Spotted!, the special mechanic (built).
2. #1405 Don't Walk, shoot the crosswalk signal: **cut** (Director, #1512's fallback). Three placements (the first drop's foot, the street after its corner, the launch avenue) never showed the hand and a car in frame: the avenue's towers, the highway deck and the launch's distance hide a crossing from the rider. "Street March!" stays as on `main`.
3. #1406 Grid Down, the mid-run twist (relights everything on the kill until #1408 makes it hit by hit). Built.
4. #1407 The Rooftops, the ride's new finale: the climb and the rooftop circuit (the track only). Built: the climb at 46 s, the circuit 51–60 s (`cityTrack.ts`); the Helicopter leans off the climb's rail (`helicopterMotion.hot.ts` `railRise`).
5. #1408 The Helicopter climbs out, the boss's ride-changing phase. Built: `helicopterMotion.hot.ts` `climbFloor` / `climbOutHeight` (out of the canyon ahead of the car, never over the middle of its view, #2259), `turnCircle` / `orbitAt` (round the circuit), `fallOut` (the crash ahead); each hub hit relights a district (`grid.ts` `relightDistrict`), the kill the rest, "Lights On!"; hub 18 hp (#2047: the pacing step lands one hit a 0.5 s step on it, so at 30 it was still up when the run ended; at 18 it falls at ~56 s), the fight ~14 s in the review.
6. #1409 The Big Screen, the surprise (built).

1, 2, 3, 4 and 6 are independent of each other; the beams (1) and the screen (6) read best after the blackout (3).
