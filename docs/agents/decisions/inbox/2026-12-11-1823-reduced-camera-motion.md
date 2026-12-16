## 2026-12-11 — Reduced camera motion rides inversions facing the way in (builder, #1823)

**Context:** With the horizon held (world-up), a loop's look turns through vertical and comes out facing backwards over the top: a plain world-up `lookAt` flips 180° there.
**Decision:** `comfortLook` keeps a compass heading frame to frame and takes a look whose heading would reverse mirrored, so a loop tips the view up, levels it at the top and tips it down, never turning round; pitch is capped at 60° and the heading holds while the look is near vertical. The switch also zeroes everything `effectiveShakeScale` scales (rig lean, FOV kick, rumble, shake, wind streaks), like reduced motion.
**Consequences:** A track that truly reverses through a vertical (a shuttle spike) would be ridden still facing the way in. The intro tour and photo camera keep their own motion.
