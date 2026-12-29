# Level 1, Theme Park: design brief (#1348)

Steering #1347: the ten levels must stop feeling like the same thing in a different world. This brief says what only the
Theme Park has and turns it into build issues. Before: `level1-sheet-before.jpg` (the ride review, 2 Dec 2026, a frame every 2 s).

## Identity

The other nine worlds are wild places: sand, sea, ice, fire, a gym wall, a city, a jungle, the sky and a mine. The Theme
Park is the only one built by people for fun, and it belongs to the showman whose shooting gallery the whole game is
(`docs/art/PERSONALITY.md`). Its targets are the fair's own, the showman calls the game, and its set pieces are the
fair's rides doing what rides should never do. It is the first 30 seconds every new player sees, so it should
teach the game's promise early: the world reacts when you shoot it.

## Today's run, honestly

From the review (seed 1337, this session's Chrome, not `--match-ci`): nothing shootable 6% of the run, boss framed 97%,
base score share 77%, bunching p90 3 (4 in one aim circle for 1 s from 21 s), the boss down in 10.7 s. Level 1 has no
`challenge` override and CI's `pacing` reads it inside the defaults (p90 2, 12 s); this Chrome reads it over both, so the
build issues hold it with margin.

| Seconds | What happens | What is wrong |
|---|---|---|
| 0–2 | Station, GO, "Pop em!": a line of 20 balloons across the midway | A fine opener |
| 3–12 | Lift hill, rings of balloons either side, FRENZY by 6 s | Rings up the lift: the Desert's crow Vs up its lift (level 2) in another colour. The Ferris wheels and the carousel pass below as scenery. Since #2412 the top opens on a far fairground: a 120-radius wheel facing the rider and rows of tents, with a ring of balloons over them. Since #2567 the lift itself passes the fair: up through the open middle of a turning great carousel (~8 s), the first ring of balloons hung in it, then past a drop tower as its car falls (~9.5 s). Before / after: `level1-first-climb-before-after.jpg`, `level1-first-climb-phone-before-after.jpg` |
| 13–15 | The first drop past the big Ferris wheel | The wheel is a backdrop; nothing on the drop to shoot |
| 15.5–17 | The tunnel under the midway | A black tube, 0 shootable for 1.4 s (the run's one gap); the dark section every level has (Desert's tomb, Ocean's glass tunnel, Antarctica's ice cave, Jungle's temple, Sky Harbour's whiteout), and the emptiest |
| 17–26 | Camelbacks, balloon Vs, the golden target (17–20 s) | The V from here to 40 s is the same formation ten times |
| 26 (28 before #2557) | The near miss past the small wheel's gondolas | A thrill with nothing on it (`RIDE-KIT.md` rule 3) |
| 27–32 | The loop (#2557): right over, balloons hung round its inside and on into the bend. Frames: `level1-sheet-loop.jpg`, `level1-sheet-loop-phone.jpg` | Was a level line north |
| 34–40 (30–40 before #2557) | Second lift between a circus big top and the park, rings of five over the rails, the Blimp crossing low overhead on its way in (#2466) | Was the same Vs in a park that never changed; the Blimp overhead is now its own moment |
| 40–51 | The Golden Blimp: five golden balloons, then its gondola | A big thing hovering ahead with weak points to cut, like the Kraken (3) or the Yeti (4); the ride doesn't change |
| 51–60 | After the blimp falls: 9.2 s to the end | 0 shootable in the 52, 54, 56 and 58 s frames; the run ends on a cruise, not the fight (rule 4) |

One enemy (the balloon) all run, and nothing happens *to* the rider: the wheels, the carousel, the swing ride and
the teacups are passed, never used.

## Signature moments

**(a) Special mechanic: the Barker's Call** (#1367). Every ~6 s a painted board names a colour: "Reds pay double!".
Called balloons score double, the rest their usual. The rider stops sweeping and starts picking; no other level scores
by which target you choose. No penalty for a wrong colour: this is the first level.
Built (#1367): five balloon colours round the wheel in every wave, a call every 6 s from 3 s to the boss's tell; after:
`level1-sheet-barker.jpg` (a called balloon shootable in 6 of 6 calls, seed 1337).
On a rider's first ride (#2966) the board and bell start at the fourth call, at 21 s, and the earlier ones pay unannounced; before
and after: `level1-first-ride.jpg`, `level1-first-ride-phone.jpg`.

**(b) Set pieces**
- **Ring the Bell** (#1368, shot to trigger, 5–15 s): a High Striker beside the lift hill. Hits on its pad drive the
  puck up; ring the bell before the crest and the fireworks battery fires over the first drop, shells rising as
  targets. The first thing a new player does *to* the park.
  Built (#2009): a strike counts once per mallet swing (0.25 s) and eight notches ring it, so the review's model player
  (3 hits a second) rings it at 6.1 s after 3 s of the puck climbing in view; 2 hits a second rings it at 7.5 s.
- **The Hall of Mirrors** (#1369, 15.5–17 s): the tunnel becomes the fair's mirror maze. Balloons hang in it with
  their reflections in the panels; shoot the real one, and a shot reflection shatters its mirror. It fills the run's
  one gap, and it is the only level where you tell a target from its double.
  Built: eight balloons hang in the tube from 14 s (`TUNNEL_BALLOONS_AT`, `mirrorMaze.ts` `placeInTube`); in the
  review (seed 1337) one to three are shootable every step through the tunnel, with their reflections in the panels.
  The last hangs at the exit on every seed (#3033).

**(c) Mid-run twist: the Runaway Wheel** (#1372, 30–40 s). The Golden Blimp's first pass, high and far, snags the big
wheel with its anchor line; the wheel tears off its stand and rolls west across the park, tipping stalls and
spilling prize balloons, and comes to rest against the carousel, where the fight then happens over the wreck. The
park you finish in is not the park you started in, and the boss is foreshadowed ten seconds early.
Shipped (#1372) with the axle giving on its own at 30 s (a snap and a puff of steam) in place of the blimp's anchor
line, and the wheel rolling south through the midway's east row to the carousel at (360, 320); its balloons are a `spill`
wave flung toward the rider from the second lift. Sheet after it: `level1-sheet-wheel.jpg`.
The blimp's snag shipped (#1463): a distant, unshootable pass of the boss's own hull (`themePark/blimpFlyover.ts`, timed
on ride distance) comes on behind the rider at 20 s and crosses the view's left side at 22–25 s, its anchor line
trailing; the line catches the wheel's top at 29.3 s, holds until the axle gives at 30 s and parts, and the blimp
carries on south, back in view at 34–36 s, gone at 38 s. The snag itself is behind the rider (the car is facing north
up the straight, then upside down in the loop); the sheet shows the approach and the parted line.

**(d) The boss: the Golden Blimp's tow** (#1370, 40–58 s). Phase 1 as today, its golden balloons cut. Then "Hold on!":
its grapple drops onto the train and lifts the car off the rails. The rider hangs under it, swinging slowly over the
park, and shoots its gondola and gas cells from below; it sags and sets the car back on the track for the last hill
and the brake run. The ride itself changes, the fight lasts 12 s or more, and the run ends on it.

## Variety row

| Ride elements | Enemy behaviours | Boss mechanic | Special mechanic | Mid-run event |
|---|---|---|---|---|
| Station launch, lift hill over the park, 60° drop past the big wheel, mirror-maze dark ride, camelbacks, near miss through a wheel's gondolas, second lift, **the tow** (carried off the rails by the boss), brake run | Balloons that drift up and slip away; called colours; reflections that are decoys; fireworks shells that rise and burst; prize balloons spilled from a rolling wheel | The Golden Blimp lifts the car and is shot down from below while it carries it | **The Barker's Call** (a called colour pays double) | **The Runaway Wheel** (a ride tears loose and rolls across the park) |

Checked against `docs/RIDE-KIT.md` and the levels' configs on main (no `docs/levels/level*.md` brief and no LEVEL-KIT
variety table were merged when this was written; #1359 adds the table, #1360 compares the briefs):
- **The tow is not a jump gap** (levels 2, 6, 8, 9: a booster and a ballistic arc in a second). It is slow, carried by
  the boss, and faces it for its whole length. If level 7's brief has the helicopter grab the car, level 7 gives way: the
  tow is the fair's (a blimp is the gentlest thing that could carry a coaster car).
- **The Hall of Mirrors is a dark section with a rule** (decoys), not a look; every other level's dark section only lights
  its targets differently. The Haunted Mine (10) should not take a ghost-train or mirror ride; it is ours.
- **The Runaway Wheel rolls across the park, never after the car**: the Inferno's rising lava (Alex's idea) chases;
  a rolling boulder, if level 8 picks one, is a trap on the track, where ours is the world changing round it.
- **No weather, no blackout, no night**: storms, sandstorms (2), blizzards (4), whiteouts (9) and darkness (10, and the
  Night Rides) belong to the others.
- **Ring the Bell and the Barker's Call** are the fair's games; no other world has a game booth.

## Build issues, in build order

1. #1367 The Barker's Call (special mechanic)
2. #1368 Ring the Bell (shoot-to-trigger set piece)
3. #1369 The Hall of Mirrors (set piece; the tunnel's gap)
4. #1370 The Golden Blimp's tow (boss phase that changes the ride)
5. #1372 The Runaway Wheel (mid-run twist; waits on #1370, whose finale changes the track it must clear)

Each waits on this brief; 1–4 are independent of each other. Each PR shows the review sheet before and after, holds
`RIDE-KIT.md` "What the rider must see" and the `challenge` gate, and updates level 1's variety row.
