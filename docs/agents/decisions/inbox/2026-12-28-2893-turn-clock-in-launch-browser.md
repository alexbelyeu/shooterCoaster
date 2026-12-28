## 2026-12-28 — The turn clock also runs in `launchBrowser` (Builder, #2893)

**Context:** A builder cost 4.0M weighted tokens: its largest cache misses followed idle gaps of 5–8 minutes after commands that began with a scratchpad path. The ledger cut the commands off there, so which script ran, and whether it went through `quiet.sh`, is not known. Two leaks were found: a browser script run without `quiet.sh` has no cap, and `run-usage.cjs`, called from outside the worktree, read the dispatcher's transcript, so `--self` said "within budget" and `--turn-start` said nothing.
**Decision:** `launchBrowser` stops an agent's script (exit 124) when its message's 270 s are up. `run-usage.cjs` also knows the builder by the worktree the script sits in. The ledger names the command after any `cd` or variable.
**Consequences:** A foreground browser run in an agent session that must be longer needs `QUIET_CAP=0`, as with `quiet.sh`. A script that calls Playwright directly is still not capped.
