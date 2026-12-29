## 2026-12-29 — CI retries a stalled checkout, and nothing else (Builder, #3045)

**Context:** `git fetch` inside `actions/checkout` sometimes stalls without an error: 10 of 2,404 checkouts on 28-29 Dec took 10 to 29 minutes, against 35 s at most for the rest. Seven of the ten ended cancelled, and six jobs ran out their whole limit.
**Decision:** In `ci.yml`, git gives up on a stalled fetch (`GIT_HTTP_LOW_SPEED_*`), each checkout step has a 2-minute limit, and a failed one is followed by one second checkout. "No known flakes" still holds: a checkout runs before any of our code and checks nothing about the game, so retrying it can't hide a fault. No other step may be retried or carry on after failing (`scripts/ciCheckout.test.ts`).
**Consequences:** A job whose two checkouts both fail still goes red, within about 4 minutes. The other workflows keep a plain checkout.
