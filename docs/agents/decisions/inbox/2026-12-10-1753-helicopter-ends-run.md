## 2026-12-10 — Level 7: the Helicopter's fall ends the run, its hub shut longer, escorts in its fight (Builder, #1753, #1720)

**Context:** Alex found Neon Metropolis easier than the others (#1734). The review read nothing shootable for 27% of the
run (levels 1–6: 1–9%), 126 enemies (others 160–188), and the run ending 5.2 s after the Helicopter's kill, which fell
as the car reached the rooftop circuit (#1720). The boss step's 20 s window at 2 hits a second holds its hp at 36 (it
reads exactly 20.0 s), and at the review's 3 hits a second that falls at ~54 s whatever the arrival: no hp fits both.
**Decision:** rings of nine (from seven) down the street and a longer Street March before the boss (the lift's waves stay
as they were: at 10 s the scene's triangles are at their 210k budget); the Helicopter
`endsRun` (#1498, like the Magma Titan and the Storm Roc), so drones still up are a lost score, not 5 s of empty sky;
its hub opens 2.5 s of each 3.5 (from 3), which keeps it up onto the roofs (review: kill at 57.0 s, run end 1.9 s later)
without changing the boss step's hp; and a ring of five escorts at 43, 47 and 51 s (`withWavesAt`, as level 2's crows)
to shoot while the hub is shut. The hub's shut time lowers the share of the fight it is shootable (72–75%), so level 7's
`bossFramedShare` floor goes from 0.8 to level 6's 0.7 (the default is 0.6), with its gap and share ceilings tightened
from 3.5 s / 35% to 2.5 s / 20%.
**Consequence:** the boss step's estimate ignores shut lunges, as for every boss; a player at 2 hits a second now
rarely beats the Helicopter before the timer (the pacing step's model player at 0.5 s steps did not), like level 8's and
level 9's bosses.
