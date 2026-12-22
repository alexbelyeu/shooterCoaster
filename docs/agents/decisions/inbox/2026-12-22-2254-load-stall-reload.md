## 2026-12-22 — A stalled load and a lost WebGL context recover by reloading into the ride (builder, #2254)

**Context:** The browser answers every `import()` of a URL with the request already in flight, so a hung chunk can't be asked for again from the same page. three re-creates its GPU objects after a restored context, but what was rendered once into a target (the baked sky environment) is gone.
**Decision:** Try again and Reload both reload the page; `app/rideAgain.ts` leaves the run in sessionStorage and the new page starts it. The lost-graphics board stays up even if the browser restores the context.
**Consequences:** No in-page retry or context-restore path to maintain. A run lost mid-play starts from its beginning, and the new page is silent until the first press unlocks audio.
