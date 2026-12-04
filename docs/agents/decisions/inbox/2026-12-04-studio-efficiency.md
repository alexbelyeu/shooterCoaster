# Studio efficiency: smaller context, union-merged docs, fewer repeat sessions (Alex, chat, #1620)

4 Dec 2026, week of 27 Nov: 559M weighted tokens for 187 merged PRs (~3M per merged PR). 70% of it
was agents re-reading their own context; every session started at ~60k tokens; 1,047 sessions, of
which 629 were QA/Fix runs under 250k (mostly merging main after a conflict, and re-runs that found
nothing to do); 45 of 57 open PRs conflicted with main, CODEMAP.md in 43 of them.

- CLAUDE.md (loaded into every session and subagent) is an index now (26 KB → 8 KB); its reference
  moved verbatim to `docs/COMMANDS.md` and `docs/PLATFORM.md`.
- Roles read only the PROTOCOL.md sections their role file names (Director, Maintainer, Reporter,
  Marketer read it whole).
- The busiest docs merge by keeping both sides (`.gitattributes` `merge=union`, `scripts/merge-main.sh`
  for older branches); the Maintainer tidies duplicated rows when it folds the inbox.
- `scripts/ship-check.sh`: the builder's pre-push checks in one command and one line.
- `pr-consistency` runs on Sonnet; `pr-correctness`, QA and builders stay on Opus.
- `builder_parallelism` 4 → 3; the control center holds new Builders while 15 agent PRs are open and
  stops re-running QA/Fix on a PR whose run already reported (studio-control #13).
- QA still reviews every line an agent writes: no approval is restored without a QA session.
