## 2026-12-22 — One turn's `quiet.sh` runs share 270 s (Builder, #2347)

**Context:** A Builders run cost 7.0M weighted tokens, half of it 22 prompt-cache misses, all idle. The ledger shows
gaps of 5–9 minutes there, and up to 12 in that day's other runs, after commands already under `timeout 270`. The
likeliest cause (inferred from the ledger, not from a transcript) is several capped runs in one turn: a chain, a loop,
or parallel calls. The written rule against chaining didn't hold.
**Decision:** `scripts/quiet.sh` keeps a clock per working directory. A run that starts within a second of the last
one's end is the same turn and gets what is left of 270 s, or isn't started. `QUIET_CAP=0` lifts it.
**Consequences:** Exit 124 can mean "sent with other runs": send it alone. Runs that must be longer
(`npm run verify` by QA and the Maintainer) set `QUIET_CAP=0`. A long command not run through `quiet.sh` isn't counted.
