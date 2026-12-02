## 2026-12-02 — BossBase runs boss tells; a tell's bus event is spec data (builder, #358)

**Context:** six bosses (Scorpion, Yeti, Titan, Medusa, Helicopter, Guardian) each ran their tell in a `useFrame` of their own with their own game-clock reader, and the Scorpion and the Titan latched and emitted their tell's bus event from the component. The smoke's `summonBoss()` skipped the tell entirely (waiting → active in one frame).

**Decision:** a boss passes `tell(dt)` to `BossBase`, which calls it from its one `useFrame` while `incoming`, with `move`'s gating (paused / `timeScale` 0 hold it, the first tell frame always runs, e2e `bossStep`) and the same game-clock reader, so no boss has a tell `useFrame`. A tell's world event is `BossSpec.tell.event` (+ `eventArg`), emitted by `BossSpawner` next to `wave:incoming`. A summoned boss (e2e) stays `incoming` until its tell has run a frame (`e2eBoss.told`), and the boss step checks the event reached the bus. The Yeti's aurora stays in its component: its roar drives the same event.

**Consequences:** a new boss gets its tell timing for free and declares its world event in its spec; don't add a tell `useFrame` to a boss component. The smoke's boss step now plays the tell's first frame (the Titan's final eruption fog, the Scorpion's dust boost) before the arrival.
