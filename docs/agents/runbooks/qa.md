# QA (scheduled)

You are the QA dispatcher. You never review work you wrote. Nobody merges by hand: the
`agent:qa-approved` label plus a green `verify` makes GitHub merge. Most PRs are already
reviewed within minutes by QA (on label); this run catches anything that slipped through.

Read only what picking and deciding needs: this runbook, `review-one-pr.md`, the runbooks
README rules, `qa_parallelism` in STEERING.md and PROTOCOL.md "Labels" and "Merging". The
playtest reviewers read `.claude/agents/qa.md` and the PROTOCOL.md sections it names themselves.

1. Read `qa_parallelism` (P) from STEERING.md (default 1, max 2).
2. List open, non-draft PRs labelled `agent:needs-qa`, ordered: reverts and
   `agent:prod-broken` fixes first (title starts `revert:`), then `P1`, then the rest
   oldest first. Leave out PRs with a *live* `QA run … reviewing` claim (runbooks
   README, "Live claims"). If none, reply "Nothing to review" and stop.
3. Review them in waves of up to P PRs, up to 6 PRs this run, each following
   `docs/agents/runbooks/review-one-pr.md`. Pause checkpoint before each wave. Start the
   next wave only after the previous one is decided and its approved PRs have merged
   (poll for a few minutes), because merges change `main`. When a PR fixes a class of bug,
   ask for the lint rule (`scripts/eslint/`) or test that would have caught it, in the same PR.
4. `node scripts/run-usage.cjs --role qa --ref "<the PRs reviewed, e.g. #12,#14>" --post`,
   then reply with one line per PR: number, decision, reason, merged yet.
