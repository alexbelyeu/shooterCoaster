## 2027-01-01 — Full Steam's slow-mo runs at the ride's pace (builder, #3335)

**Context:** A slow-mo holds the car back while level time runs on. Timed on real seconds, each frenzy held a Full Steam car back a third more level seconds than a plain ride's, and the cooldown let frenzies come sooner in the level. By 26 s the car on level 8 was 0.6 s behind the plain ride, which opened its gaps.
**Decision:** The slow-mo envelopes and the frenzy's cooldown run at the run's pace, so a frenzy lasts 1.1 s of the rider's time under Full Steam. The ride review steps 0.1 s of level time at any pace. The Hidden Gold keeps its 2.5 s of the rider's own time, and has a second spot (`GoldenTargetSpot.fast`) where the plain one can't give that.
**Consequences:** A wave placed for the plain ride needs no second placement for Full Steam. Reviews of Full Steam from before this stepped 0.133 s of level time and don't compare.
