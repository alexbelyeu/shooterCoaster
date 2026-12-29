## 2026-12-29 — After dark the balloons glow in their own colour, with the day's rim (builder, #3014)

**Context:** on level 1's Night Ride the showman pays double for a called colour, but the white rim, lifted 2.5 times,
and too little light on the body made every balloon a dark ball with a white edge.
**Decision:** a balloon gives off its own colour at night (`LANTERN_GLOW`), as a paper lantern would, and its rim opts
out of the night's lift (`withRim`'s `lifted: false`). The body now does what the lifted rim was for: it stands out from
the sky. The lift stays as it was for every other enemy and world.
**Consequences:** an enemy whose colour the player must name should glow in it at night, not take the lifted rim.
