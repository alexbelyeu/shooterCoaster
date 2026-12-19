## 2026-12-19 — The Big Screen's feed goes to a drone the rider can't see; the review counts it on air (Builder, #2008)

**Context:** the review reported the Big Screen live for 0.0 s. Two causes: the review renders at `--quality low`, which
shows the still card by design (#1409), and on medium the model player shot each feed drone within about a second of it
going on air (2.5 s live in 23–29 s, cut by kills).
**Decision:** the feed takes the nearest drone the rider can't see (outside the view's diagonal cone, widened by its
body; `bigScreen.hot.ts` `riderSees`), in front of the car before behind it (a passed drone films the car's tail),
one in view only when none is hidden, and one hiding the screen last; after `HOLD_SECONDS` a drone that comes into view
gives way to a hidden one. Shooting it, once it is in view, still cuts to static. The review's `big screen:` live
seconds count the feed on air with the screen in view (`bigScreen().onAir`), the same on every tier; its feed
pictures are still 0 on low.
**Consequences:** a filming drone behind the car is allowed (it was not before). Restoring "only drones ahead" brings
the kills back to the feed. The low tier still draws no feed.
