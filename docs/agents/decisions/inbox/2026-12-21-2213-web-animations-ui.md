## 2026-12-21 — The UI's fades run on the Web Animations API, not framer-motion's animation features (Builder, #2213)

**Context:** #2213 asked for shared JS ≤ 520 KB gz (525.3 on main). framer-motion's `domAnimation` features (the lazy
`motionFeatures` + `MainThreadAnimation` chunks, ~18 KB gz) plus its `m` / `LazyMotion` / `MotionConfig` code at startup
drove a dozen opacity fades and short slides, and the late-loading features caused #367 / #938's stuck presences.

**Decision:** `src/ui/Animated.tsx` plays each element's enter, rest changes and exit with `element.animate()` and framer's
ease curves by name; framer-motion stays only for `AnimatePresence` (its presence bookkeeping, which `Animated` completes).
Shared JS 525.3 → 501.1 KB gz, startup 317 → 310.7; budgets lowered to 502 / 312 / 810.

**Consequences:** Don't bring back `m.*` elements or `LazyMotion`: a new animated UI element is an `Animated` (or CSS).
Under reduced motion the caller drops the translate (framer skipped positional values; opacity, scale and blur still play).
The Web Animations fades follow the document clock, so `npm run clip`'s fake clock no longer steps them frame by frame.
