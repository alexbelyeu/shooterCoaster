# Level 9: Sky Harbour, the brief

Steering #1347: no level should feel like "the same thing in a different world". This brief (#1357) says what only
Sky Harbour has and turns it into the build issues at the end. `level9-review.jpg` next to it is today's run (the review
sheet, `npm run review -- --level level9`, 2 Dec 2026: a frame every 2 s, red where nothing is shootable).

## Identity

Sky Harbour is the world with **nothing under it**. Every other level has a floor (grass, sand, sea, ice, rock, mats);
here the islands are moored in the air like boats, and below them is a sea of cloud that is not a floor at all. So the air
is the element: the wind pushes the shots and the puffs, the airship rides on a line, the clouds can open. And a world with
no ground is the one where the ground can be taken away, from under the rider and from under the rails.

## Today's run, honestly

From the sheet and `review.json` (#1498, 0.5 s steps: 60 s ridden, 6% with nothing shootable, longest gap 1.5 s on the lift,
boss down in 18.0 s, killed 122 of 168 (two Vs of five kite raiders fly in the Roc's fight at 44 and 51 s, to fill its carries
over the slow finale); the `challenge` gate's figures are near their limits: base score 78% of 80%, bunching p90 2 of 2):

- **0–8 s, the station and the lift.** Kite raiders and storm puffs ahead while the chain climbs past the lighthouse:
  well paced (5–10 targets), but it is level 1's lift with kites for balloons and level 2's with crows. At 8 s the
  lighthouse fills the right of the frame and one target is left.
  Since #2908 the launch runs along a planked quay round a bay bitten out of Harbour Island's south shore: open air and cloud
  left and ahead of the rider from the first second (`2908-harbour-bay.jpg`: before, after, night, phone).
- **10–14 s, the crest and the drop.** "Round the Islands!" sends 30 kites in a spiral: 23 shootable at 14 s, a cloud of
  red specks rather than a moment.
- **16–17 s, the whiteout.** "Into the Storm!" over a blank white frame: the dip under the cloud sea is a dark section in
  white, the same rule as level 4's ice cave and level 8's temple passage with another fog colour.
- **18–22 s, the climb out and the golden target.** The waterfall isle is the best image in the level, but nothing
  happens there. 22 s, the jump gap (the same element as levels 2, 6 and 8): one target.
- **24–28 s, "The Whole Harbour!".** The busiest stretch (12–17 targets) and the most generic: a ring of kites over
  islands that all wear the same green turf and brown underside.
- **30–38 s, the corkscrew at the mast and the helix.** The moored airship is pure scenery; the helix is the thinnest
  stretch of the run (2–4 targets a frame).
- **40–52 s, the Storm Roc** (the Kite Fortress since #1755, below). It rises out of the cloud sea ("Thunder Below!", 0 shootable at 40 s) and is framed well
  (shootable 11.1 of 13 s), but it is every boss's dance: circle ahead, dive after a tell, throw ball lightning. The ride
  and the world are the same after it as before.
- **53–59 s, after the boss.** The run rolls on 6.3 s past the kill with nothing to shoot (54–58 s red), against RIDE-KIT's
  "the run ends on the fight".
- **Enemy behaviour.** Kites and puffs get away unscored (`KITE_FLEE`, `PUFF_FLEE`), the slip-away every level has, and
  none of them knows another is there. The sky is still: nothing in it changes how you shoot.

## Signature moments

**(a) Special mechanic: crosswind.** Three times a run a gust crosses the ride, seen coming: cloud streamers race across
the sky, the windsocks and pennants on the lighthouse, the mast and the pier snap round, a windsock tick on the crosshair swings to it. While it
blows every shot bends downwind, more the farther the target: you lead into the wind, and a kill carried onto its target
by the gust pays "Read the Wind!" (on touch, aim assist snaps a tap onto the lead, so only a tap that itself led
upwind of the target pays it, #1473). Kites surge with it. Alex's idea, kept: no other level changes where a shot goes (#1398).

**(b) Set pieces.**
- **Slip the moorings** (shoot to trigger): on the corkscrew round the mast, three brass shackles hold the raiders' prize
  airship. Shoot all three and it swings free, drifts over the helix and drops its hold: crates on striped parachutes fall
  past the car all the way down ("Cargo Away!") and the raiders aboard bail out on kites. It fills the run's thinnest
  stretch (#1399).
- **Thunderheads** (enemies reacting to each other): storm puffs drift together, faster on a gust, and three that touch
  merge into a crackling thunderhead that throws bolts past the car and pays more than the puffs it ate. Every puff wave
  is a choice: pop them small, or let them grow into a target that hits back (#1401).

**(c) Mid-run twist: the clouds part.** As the car lands the jump (~25 s) the wind tears the cloud sea open; by the
corkscrew the islands hang over nothing, the world two kilometres below (fields, a coastline, a toy town) through the
hole. The rider was inside that floor ten seconds earlier (the whiteout). Corkscrew, helix and fight are ridden over the
drop, and the Storm Roc rises up out of the hole instead of out of the clouds (#1400).

**(d) The boss: it breaks the rails.** With both storm lanterns broken, the Kite Fortress (#1755; the Storm Roc before) tears a
small island out of the harbour, carries it over the track ahead and lets it fall: shoot it apart before it lands, or it
smashes a span of rails and the car jumps the break. Twice on the finale, and each island it takes is gone from the
skyline. Its storm core opens only while its crane claws are full. The kill drops the last rock and the run ends on it, not 6 s
later (#1402).
Built in part (#1402's first slice): the carries (a rock torn up from below, its chest gem open only while the rock is in its talons, the
rock dropped onto the rails ahead, shootable as it falls, smashing onto the track with debris and a camera shake if not).
Then #1498: the finale's straight has two breakable spans (51.5 s and 56.4 s, short jumps whose rails show until a rock
breaks them; the car flies the same hump either way), each rock aims at the first whole span far enough ahead, and the
Roc's defeat ends the run 2 s after the kill. Then #1531: each carry takes a real island, the small one nearest its span
ahead of the rider (`carriedIslands` in `skyLayout.ts`: islands 11 and 33, east of the finale's straight, left bare of
props and waterfall), torn off in a puff of dust and flown up into the claws, gone for the rest of the run and back on a
restart (`islandCarries.ts`). **#1402 is fully built.**
Then #2565: the place changes with him. His first gust swings an island over the rails, its waterfall across the car; as he
climbs for the rocks six more rise out of the hole on both sides, a pass he hangs at the end of; then he pulls them on up
and the cloud sea shut under the ride (`hauledIslands.hot.ts`). The sun he hid breaks out low behind him as
he arrives (#2622): a gold skyline and cloud floor under a deep blue sky, so his white checks are the brightest thing in it.
Struck down he lets go of all of it (#2947): he tumbles off to the right through the cloud sea as it springs open, the pass comes
down round the car again and the dawn sky comes back (`2947-fortress-falls.jpg`: before and after, day, night, phone).

**Sky mantas (#1344): changed, not dropped.** As filed they were a third enemy with no reason to be there. Now they are
what lives under the cloud sea: never seen until the clouds part, then gliding up out of the hole and across the drop under
the corkscrew and the helix. #1344 waits on #1400 and says so.

## Variety row

| Ride elements | Enemy behaviours | Boss mechanic | Special mechanic | Mid-run event |
|---|---|---|---|---|
| Station launch along the harbour, lift past the lighthouse, 60° drop off the island's edge into the cloud sea, whiteout dip under it, climb out past the waterfall, jump gap between isles, airtime hill, corkscrew round the mooring mast, helix over the drop, finale with **rail breaks the car jumps** | Kites that surge on the gust; storm puffs that drift together and **merge into thunderheads** that hit back; raiders bailing out of a freed airship; mantas rising out of the hole (#1344) | The Storm Roc drops islands on the track: shot apart, or the rails break and the car jumps the gap | **Crosswind**: gusts bend every shot; lead into the wind | **The clouds part**: the floor tears open and the rest of the run hangs over a two-kilometre drop |

Checked against `main` on 2 Dec 2026 (`docs/LEVEL-KIT.md` has no variety table yet, #1359; `level1.md` and `level2.md`
merged) and the open briefs for levels 3 (#1388) and 6 (#1397):

- **Crosswind** is the only mechanic that changes the shot itself. Level 1's Barker's Call changes what pays, level 2's
  sand wakes what you aim at, level 3's Live Water what a kill sets off, level 6's belay duty whom you protect.
- **Boss**: the first idea was the Roc's headwind blowing the car backwards up the finale; level 5's Titan is already fought
  backwards (`infernoTrack.ts`), so it was dropped. Level 1's Blimp lifts the car off the rails, level 2's sinkhole caves in
  the ground beside the ride, level 3's Kraken drags the track under the sea. Only the Roc breaks the rails ahead. The car's
  jump over a break reuses the jump gap element (#699); the element repeats, the cause is the Roc's.
- **The clouds part** is not weather (level 2's haboob, level 4's blizzard) and not water (level 3's maelstrom reshapes the
  sea round one point and says the water does not rise). Here the floor goes away and the world under it shows. If #1360
  finds another level opening its floor, Sky Harbour keeps this one: it is the only world whose floor is not solid.
- **Thunderheads** are not Live Water's chain (level 3) or level 2's carrion (crows answer a kill): enemies combine before
  they are shot, and the rider chooses whether to let them. Their bolts pass the car; nothing jumps between targets.
- **Slip the moorings** frees a vehicle that becomes the next stretch's set piece; level 1's Ring the Bell, level 2's dune
  slip and level 6's crash pads set off scenery or bury or flip enemies. The crates fall; level 1's prize balloons rise.
- **Shared and kept**: the whiteout is a dark section like levels 2, 4 and 8 have; it stays because the twist needs
  the rider to have been inside the clouds. The jump gap is shared with levels 2, 6 and 8 and is not this level's signature.

## Build issues, in build order

All P1, M4, `agent:blocked` until this brief merges. Each PR shows the review sheet before and after and holds the
`pacing`, `bossFramedShare` and `challenge` gates.

1. #1398 Crosswind, the special mechanic: **built** (`combat/crosswind.ts`). Its world tells (#1468): **built**: cloud streamers race across the view downwind for each gust, the windsocks and pennants on the lighthouse, the mast head and the pier stream downwind with it (limp between gusts), and kite raiders drift and lean downwind (`biomes/sky/WindTells.tsx`, `KiteRaider.tsx`).
2. #1399 Slip the moorings, shoot the airship free (set piece). Shipped.
3. #1400 The clouds part, the mid-run twist. **Built** (`cloudParting.ts`, `groundBelow.ts`).
4. #1401 Thunderheads, puffs that merge: **built** (`entities/enemies/puffMerge.ts`, `StormPuff.tsx`; the `merge` waves from the second puff wave on, two thunderheads each, the first puff wave left to introduce the puff alone).
5. #1402 The Storm Roc drops islands on the track, and the run ends on the kill (the boss's ride-changing phase). **Built** (#1499, #1534, #1531).
6. #1344 Sky mantas, changed to rise out of the hole (after #1400).
7. #1755 The Kite Fortress replaces the Storm Roc (Alex's playtest: a boss bird among the birds felt off): the raiders' box-kite mothership, storm lanterns then storm core, its crane claws carrying the rocks. Same id, timeline and carries. Shipped. #2460 gives it company: a pair of raiders peels off each wing sail as its lantern breaks and two pairs come out of its hangar, all flying in its slipstream till they are shot or it falls ([before and after](level9-fortress-company-before-after.jpg)).
