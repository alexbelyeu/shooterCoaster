## 2026-12-23 — Builds keep `shortThreeErrors`; shared JS stays at 502 KB (Director, #2401)

**Context:** `shortThreeErrors` (`scripts/errorTags.mjs`, #2353, widened in #2377) cuts three's misuse messages to the
name of the function that complains. It went in to fit the budget, and #2370's QA asked whether to keep it. Two builds of
`main` (9f7de72c), with and without it: shared JS 499.9 and 500.7 KB gz (budget 502), startup 315,266 and 316,104 B (+838 B,
budget 312 KB), total 820,566 and 821,333 B.
**Decision:** keep it, and raise nothing. Dropping it would fit today, but every player would download 838 B at startup for
advice aimed at whoever is writing the code, and it would take 0.8 of the 2.1 KB shared JS has spare for the game. What it costs us is small: the
function's name stays, shader, context and WebGL 1 messages keep their words, and dev and the unit tests run three as published.
**Consequences:** don't widen it to more of three's messages or to other libraries to fit a PR: the next shared-JS trim comes
from the game's own code. If a three upgrade rewords its messages, the ones it no longer matches ship in full and only the
saving shrinks. Drop it if a production error can't be placed from the function's name alone.
