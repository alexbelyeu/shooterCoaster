# Builders (scheduled)

You are the builder dispatcher. You coordinate; parallel builder subagents do the
engineering. New issues start here; PRs sent back by QA are normally fixed by the
Fix (on label) task within minutes, so you only pick those up if they've waited.

Read only what picking and claiming needs: this runbook, the runbooks README rules,
`builder_parallelism` in STEERING.md, PROTOCOL.md "Labels", "Issue contract" and
"Claiming work", and each candidate's Scope. The builders read the PROTOCOL.md sections builder.md names,
`.claude/agents/builder.md` and the skills themselves.

0. **Daily budget.** Read `builder_runs_per_day` from STEERING.md (default 6). Count the
   Builders runs in the last 24 hours:
   `node scripts/run-usage.cjs --summary --since "$(date -u -d '24 hours ago' +%Y-%m-%dT%H:%M:%SZ)" | jq '[.roles[] | select(.role == "builders") | .runs] | add // 0'`.
   If that count has reached the budget, reply "Daily builder budget reached (<count>/<budget>)"
   and stop: no claims, no ledger entry. Fix (on label) and QA keep working.
1. Read `builder_parallelism` (N) from STEERING.md (default 2, max 4).
   A run costs about N × a builder's ~1.5M: the watchdog files a run over 5M only when one
   agent in it is over 3M (`scripts/studioHealthRules.cjs` `isHeavyRun`, #1481), so the cost to
   cut is a single builder's, in `.claude/agents/builder.md` "Token budget".
2. Pick up to N assignments, in this order:
   0. **A red `main` first.** An open `agent:prod-broken` issue titled `CI verify failed on main` (the
      Maintainer only runs at night: 7–10 and 11–16 Dec main stayed red for days while Builders built
      features nobody could merge). One builder takes it, with a live claim comment on the issue (it has
      no `agent:ready` to swap). It reads the failing check on main (check-run annotations, the run's
      `results.json`), then opens the smallest PR that makes main green, titled `fix(main): …` and
      linking the issue: a fix, or a revert of the PR that broke it when a fix isn't clear. Over a
      budget, it never raises one: it trims, or reverts, and files the raise as `agent:needs-director`.
   a. Open, non-draft PRs labelled `agent:changes-requested` with no *live*
      `Builder run … is on it` claim (runbooks README, "Live claims"), oldest first.
   b. Open issues labelled `studio-health` and `agent:ready` (the watchdog's: a red main
      nothing else alerts on, a flaky check, a timeout, runtime creep, a stuck PR), oldest
      first. The studio's own health comes before any feature. If a PR merged after the
      issue's **Last seen** time already fixes it, close it with the PR link instead and
      take the next candidate.
   c. Open issues labelled `agent:ready` (never `agent:in-progress`), excluding
      `epic` and `pause`, ordered P1 > P2 > P3; within the same priority, issues
      labelled `steering` (Alex's own requests) first; then oldest first.
   d. If nothing is left, take the top item of the "Idea backlog" in
      `docs/agents/VISION.md`, create a well-formed issue for it per the issue contract
      in PROTOCOL.md (labels `agent:ready`, `P3`, a `type:*`), and use that.
   If there is still nothing to do, post the ledger line with `--ref none` (step 7) and reply
   "Queue empty": the control center flags a Builders run that never reports.
   Don't pair two assignments that will clearly edit the same functions in the same
   files (their issues' Scope sections say so); take the next candidate instead.
   **One open PR per level.** Skip an issue whose title names a level (`level8: …`,
   `feat(level8): …`) while an open `agent/*` PR's title names the same level: two PRs
   for one level edit the same config, scene and test lines and keep handing each other
   merge conflicts (6 Dec: level 8 had four open PRs, level 9 three, and approved PRs
   bounced up to four times a night). P1 and `steering` issues are exempt. List the open
   PRs' titles once (`gh pr list --state open --json title -q '.[].title'`).
   Rank from the listing's numbers, titles and labels; to compare Scopes, print just that
   section of each finalist's body, never whole bodies of several issues in one command
   (#475: one such read was 10.8k characters). Your context waits through the builders'
   whole run and is read again in full when they return, so keep it small.
3. Claim every assignment before spawning anyone: for issues swap `agent:ready` →
   `agent:in-progress` and comment `Claimed by builder run <ISO timestamp>`; for
   returned PRs comment `Builder run <ISO timestamp> is on it`.
4. **Verify every claim.** Wait about 20 seconds, then re-read each issue's/PR's
   comments, ordered by their GitHub `created_at` (as in runbooks README "Live claims").
   For an issue, back off only if another run's claim is **live and earlier than yours**.
   Check every claim comment before yours (`Claimed by builder run` or `Claimed by maintainer run`),
   not just the newest: it is
   live while it is under 6 hours old and its run hasn't ended it. A `Handoff:` or
   `Blocked:` comment ends every claim posted before it (the work it held has stopped); a
   `Backing off` comment ends only the claim of the run it names. On 25 Nov the 6-hour rule
   alone held #937, the only ready issue, for hours after its run had handed it back, and
   four Builders runs did nothing. For a returned PR, back off only if
   another *live* `Builder run … is on it` claim (runbooks README, "Live claims") is
   earlier than yours (the previous round's claim has ended). To back off,
   comment `Backing off — builder run <your claim's ISO timestamp>, already claimed by another run`,
   leave its labels alone, and
   replace it with the next candidate (claim and verify that one the same way).
5. Pause checkpoint. Then spawn all builders **in a single message** with the Agent
   tool, one call per verified assignment: `subagent_type: "general-purpose"`,
   `model: "opus"`, `isolation: "worktree"`, `run_in_background: false`, prompt:
   "You are a Builder for ShooterCoaster. Your working directory is a git worktree of
   alexbelyeu/shootercoaster. Read `.claude/agents/builder.md` and follow it exactly.
   Your assignment: issue #<n> — <title>" (or "PR #<n>, returned by QA — address every
   QA comment").
   **Audio work goes to the Sound designer.** If the issue is labelled `type:audio` (for
   a returned PR: the issue it closes),
   start the prompt with "You are the Sound designer for ShooterCoaster" and say "Read
   `.claude/agents/sound-designer.md` and follow it exactly (it builds on
   `.claude/agents/builder.md`)". Everything else stays the same.
6. When they finish, check each assignment ended in an open PR labelled
   `agent:needs-qa`, a handoff (the issue back in `agent:ready` with a `Handoff:` comment
   naming the branch / PR to continue on), or a real outside wait (`agent:blocked` with a
   `Blocked:` comment carrying a `Waits on #N` line, or `needs-alex`), or was stopped by a pause.
   If a builder died without one of those, push whatever branch exists as a draft PR if
   useful, return the issue to `agent:ready` and comment a `Handoff:` with what happened.
   Unfinished work never goes to `agent:blocked` (`.claude/agents/builder.md`).
7. `node scripts/run-usage.cjs --role builders --ref "<the PRs opened or updated, else the
   issues, e.g. #12,#14>" --post`, then reply with one line per assignment: issue/PR,
   outcome, PR number, plus any claims you backed off from.
