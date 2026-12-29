## 2026-12-28 — The loading screen waits for a ride's opening sounds, not all of them (Builder, #2996)

**Context:** A first ride waited about 7 s for its SFX after the world was ready: the title's bank (42 s of audio) and the level's (79 s) baked side by side.
**Decision:** A level is baked in two renders: about 19 s of audio a ride can play in its first seconds, which the loading screen waits for, then the rest while the shaders warm up and the tour runs. The menus bake only their UI sounds, and PLAY bakes none of them. Rejected: baking level 1 on the idle title, since the audio chunks load only after a gesture and the context's sample rate is unknown until then.
**Consequences:** It narrows #674's "nothing heavy runs in the intro": the later render may end inside the tour, off the main thread, its graph and cutting in 8 ms tasks (#625). A cue that can sound within seconds of GO belongs in `OPENING_SOUNDS`; a run that starts part-way through a level waits for everything.
