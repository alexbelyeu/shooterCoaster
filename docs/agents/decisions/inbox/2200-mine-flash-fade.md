# Mine flash fade 0.8 s -> 1.2 s (#2200)

Once shot flashes age on the level step under the stepper (#2200), level10's pacing step read 12-13 flicker spikes against a ceiling of 11 (the old wall-clock aging hid them). The cave's `flashFade` goes from 0.8 to 1.2 s so a 0.5 s step no longer drops the glow back inside one step: pacing step 13 -> 9 locally, seed 1337. No budget changed.
