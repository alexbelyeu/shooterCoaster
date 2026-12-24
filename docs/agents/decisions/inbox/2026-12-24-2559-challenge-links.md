## 2026-12-24 — A shared link's ride is `level_start` `from: 'challenge'`, and a guest ride saves nothing (builder, #2559)

**Context:** shared links now open the sender's ride with the score to beat, on worlds the visitor may not have opened.
**Decision:** every start on a link's dare sends `from: 'challenge'`, ahead of `daily`, with no new event. A world still
locked is ridden as a guest: no score, star, medal, ghost, board entry or `lastLevel`. On an open world the run counts as
any campaign run, World board included, on the sender's seed. The link's own score is only shown: it is never saved or sent.
A link from a Daily Run with a house rule shows no score once its day is over, as a called rule's link never does.
**Consequences:** `from: 'daily'` no longer counts every daily start; dailies opened from links are in `challenge`.
`level_complete` and `level_quit` stay unmarked, as for dailies and rules.
