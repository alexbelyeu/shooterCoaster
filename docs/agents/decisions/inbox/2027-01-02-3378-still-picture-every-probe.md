## 2027-01-02 — The same-picture figure reads every probe (Builder, #3378)

**Context:** `scripts/stillPicture.mjs` compared every second 0.1 s probe. Flashes and shots alias with that: one level 8 ride read 4.8 s from one starting step and 3.4 s from the next, either side of the 4.5 s limit issues are written against.
**Decision:** It reads every probe. The threshold (0.35), the cells and the 1 s median are unchanged.
**Consequences:** The figure no longer depends on the starting step. It is not simply lower: of ten level 8 rides some read shorter (4.8 to 4.3 s) and some longer (3.4 to 4.7 s), and two slow-player rides went over 4.5 s, which the stone frog's late leap fixes. Other levels' figures can move the same way; no gate reads them.
