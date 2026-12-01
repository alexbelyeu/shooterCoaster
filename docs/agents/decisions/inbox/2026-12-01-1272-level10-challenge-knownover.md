## 2026-12-01 — Level 10's slice ships with `challenge.level10.knownOver: "#1269"` (Director, #1272, #1184)

**Context:** level 10's slice (#1184, PR #1268) reads base score 81% of max against the 0.8 `_default`, with its placeholder boss and starter roster. Adding bats made the run easier and bunchier, so the slice can't fix it alone. #1269 already holds the retune to the #937 / #1058 targets, which is how level 9's slice shipped (#1176).

**Decision:** `challenge.level10: { "knownOver": "#1269" }`, carried by #1268. It excuses the challenge gate only. `pacing.level10` gets real ceilings from two clean local pacing steps on the #1172 rule, not a `knownOver`.

**Consequences:** level 10 plays a little easy until #1269 lands. #1269 removes the entry.
