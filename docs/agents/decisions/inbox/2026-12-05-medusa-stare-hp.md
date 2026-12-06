## 2026-12-05: the Medusa's stare is timed by the smoke's 20 s window, not the run's last 2 s (#1395)

#1395 asked for her kill in the run's last ~2 s for the model player (3 hits a second). The smoke's boss step (#452)
asks a 2-hits-a-second player to clear every boss inside its 20 s window. Her fight's waits (rise, uncoiling, the snakes
shut between strikes) count for both players, so a fight the 3-hit player ends at ~58 s is ~23 s for the 2-hit one
(measured: 40 hp failed the step at 23.0 s). The stare's jewels (5 hp each) and a crown of 6 hp (was 12) keep the
boss step at 19.0 s, and the model player's kill moves from 53.4 s to 55.4 s (review at 0.2 s steps, seed 1337). The
last 2 s needs either a wider window for level 6 or a stare that lasts on time rather than hp; a Director's call.
