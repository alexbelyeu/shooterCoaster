## 2026-12-24 — `same picture longest` keeps the rails in the picture (builder, #2474)

**Context:** Level 7's blackout held one picture for 9.4 s on a phone, and the rails in the bottom half, which never change, were the suspect.
**Decision:** The measure (`scripts/stillPicture.mjs`) stays as it is. With the rails masked the phone still read 9.0 s: the cause was the frame's own layout, black sky over lit towers at every surge. Two of the five surges now go up behind the skyline, bright sky over dark towers.
**Consequences:** Every level's figures stay comparable. A long still stretch is fixed by moving where the light is; a change of colour alone does not count, since the probe is greyscale.
