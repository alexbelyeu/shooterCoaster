# Marketing

Owned by the weekly **Marketer** (`.claude/agents/marketer.md`). Alex reads this folder,
the `marketing` / `needs-alex` issues, and the metrics section of the weekly report.

- **Public name:** ShooterCoaster. **Home:** https://scoaster.com
  (https://shooter-coaster.vercel.app keeps working).
- **Analytics:** Vercel Web Analytics only (Alex's decision, 2026-10-22). The team is on
  Pro, so custom events (with their properties) are available. **UTM dimensions are not:**
  the query API answers `402 … UTM dimensions require an Enterprise plan or the Web Analytics
  Plus add-on` (read 2026-10-26), so `utm_*` parameters on our links are invisible to us.
  Campaign attribution uses the **referrer hostname** and the **request path**: every link we
  hand out points at a campaign landing path `https://scoaster.com/go/<campaign>` (the
  `vercel.json` `/go/(.*)` rewrite serves the game there and the page view records it as
  `requestPath`). Any other unknown path is a real 404 since #193, so campaign links must start
  with `/go/`. The smoke `landing` step (#171) pins it: `/go/smoke-check` must boot to the
  title with no failed request and keep its path, and `robots.txt` keeps `/go/` out of search
  results. Don't redirect these paths to `/`: the page view would lose them. One campaign
  name per post or placement: `showcase`, `webgames`, `playmygame`, `share` (the results-screen
  share menu, #87 / #271), `crazygames` … Keep the `utm_*` parameters on the
  links anyway: they cost nothing and other tools read them. Test traffic (`?e2e=1`) and
  internal browsers are never counted (`src/app/analyticsGate.ts`). Custom events (`src/app/analyticsEvents.ts`; at most
  two per run: `level_start` and one of complete / quit / abandon, plus one `ride_smoothness` per level per page load; at most 2 properties each, the Pro limit):

  | Event | Properties | Sent when |
  |---|---|---|
  | `level_start` | `level` (`level1`…), `from` (from #329: `title` = title PLAY, `select` = a level select card, `results` = Replay / Next Level, `pause` = Restart in the pause menu, `daily` = any Daily Run start, `rule` = any start under a called house rule, from #2540; `challenge` = any start on a shared link's dare, its Replays and a Daily Run opened from a link included, from #2559; `pass` = any turn of a passed gun, whichever screen started it, from #2623: a round of three is three starts; it replaced `mode` (`campaign` / `daily`, 2026-10-31 to #329; earlier starts have none) within the 2-property limit, `from` `daily` ⇔ `mode` `daily` until #2559) | A run begins: from title PLAY (the player's next level straight away, #329), from level select (a level card, or the Daily card: `mode` `daily`), Replay or Next Level; from 2026-11-16 (#235) also a Restart from the pause menu. From 2026-10-24 it fires when the Ready / Set / GO countdown starts, so a player who leaves during it still counts as a start; from 2026-11-19 (#674) it fires when the loading screen opens, before the level's intro tour, so a player who leaves while it loads or during the tour counts as a start too (the completion rate dips from that day) |
  | `level_complete` | `level`, `stars` (0–3) | The timer runs out and the results screen opens |
  | `level_quit` | `level`, `progress_pct` (0, 10 … 100: share of the level timer used) | Quit to Menu from the pause screen |
  | `level_abandon` | `level`, `stage` (on the loading screen `loading_<wait>_<waiting on>`, e.g. `loading_10_shaders`, listed under this table; `intro`, `countdown`, or `playing_0` … `playing_100` once the ride has started: the ride's share of the level timer used, `level_quit`'s `progress_pct`, folded into one property within the 2-property limit; a run paused when it went away reports the stage it paused in. From #2986, a run that broke names what broke it instead: `chunk`, a part of the game the run needs didn't download, and the player is back on the title; `context_lost`, the browser took the graphics away; `error`, an error in the game's own code, which the ride may survive) | From #1208: the page went away (`pagehide`: the tab or window closed, a reload, a navigation elsewhere) during a run that sent no `level_complete` / `level_quit`. Hiding the tab alone (a phone switching apps) sends nothing; a phone that kills a backgrounded tab without a `pagehide` still sends nothing. A Boss Rush sends none. From #2986 the three broken stages are sent the moment they happen, not at `pagehide`; the first ends the run, so one that plays on after an `error` sends no `level_complete`. Before it, a chunk that failed to load read as a `level_quit` at `progress_pct` 0. **Delivery:** `track()` hands the event to Vercel's own `/_vercel/insights/script.js`, which is not in this repo; it is reported to post it with `fetch` and `keepalive: true` (not `sendBeacon`), which a browser finishes after the page is gone. That is second-hand (a GitHub issue on `vercel/analytics`), not read from the live script: agent sessions can't reach it. To confirm, search the live `script.js` for `keepalive`. A run restored from the back/forward cache after its `level_abandon` sends nothing more, even if it then finishes, so a run never has two endings |
  | `share` | `level`, `method` (`native`, `copy`, `x`, `reddit`, `bluesky`, `threads`, `whatsapp`, `facebook`, `linkedin`, `email`; from 2026-11-02, before which it carried `stars` instead; `image_native`, `image_download`, `image_copy` from #272; `clip_native`, `clip_download` from #2692, the boss clip sent through the share sheet or saved; `level` is `daily` for a Daily Run's share from 2026-11-24, #268, before which a daily share carried its level and can't be told apart) | A share went out from the results screen: the phone share sheet completed (`native`; with the score card picture, `image_native`; a dismissed sheet sends nothing), Copy link copied the line (`copy`), Save image / Copy image saved or copied the score card picture (`image_download`, `image_copy`), or the player opened a network's share link from the desktop menu (the network; whether they then posted is unknown). Rare and player-initiated, so it sits outside the ≤ 2 per run count |
  | `ride_smoothness` | `level`, `p95` (the ride's p95 frame time: `le17` up to 17 ms, a steady 60 fps; `le25` up to 25; `le34` up to 34, 30 fps; `le50` up to 50; `gt50` slower) | From #2967: beside the `level_complete` of a campaign ride (called house rules and shared dares included; no Daily Run, passed gun, two guns, Boss Rush or Grand Tour), at most once per level per page load, so the first finish counts and a replay adds nothing. Play only: no countdown or pause. A quit or abandoned ride sends none, so a phone too slow to finish on doesn't show here: read it beside `level_abandon` |

  **Who left on the loading screen, and what they waited for** (M5): `level_abandon`'s `stage` there is
  `loading_<wait>_<waiting on>`.

  | Part | Value | Meaning |
  |---|---|---|
  | wait | `0` / `3` / `10` / `30` | under 3 s, 3 to 10 s, 10 to 30 s, 30 s or more since that run's loading screen opened |
  | waiting on | `chunk` | the download: the level's code and the run's screens |
  | | `scene` | building the ride: its scene mounting |
  | | `shaders` | building the ride: its shaders compiling, until the scene says it is ready |
  | | `audio` | the sounds, with all else done. Never while audio is locked or too late to wait for: the ride starts without it, so it isn't the wait |
  | | `frames` | nothing: all is loaded and the level's first frames are drawing before the screen lifts |

  It is the first unfinished part in that order, the loading screen's own rule (`pendingStage` in `src/core/loadProgress.ts`),
  read as the page goes; `audio` loading alongside the shaders reads `shaders`. Plain `chunk`, without `loading_`, is a download that failed.

  To compare weeks, add up a wait's five values: `loading_10` = `loading_10_chunk` + `_scene` + `_shaders` + `_audio` + `_frames`.

  | Abandons on the loading screen say | From |
  |---|---|
  | `loading` | #1208 |
  | `loading_0`, `loading_3`, `loading_10`, `loading_30` | #2226, built 2026-12-21, live with the first deploy after it merged |
  | `loading_0_chunk` … `loading_30_frames` | #3017, built 2026-12-29, live with the first deploy after it merges |

  **How smooth rides are on phones** (M5): count `ride_smoothness` by `eventData/p95`, filtered to `deviceType` `mobile`; add
  `eventData/level` to find the slow worlds. The share in `le17` is the rides at 60 fps; `le50` + `gt50` are the ones under 30.

  Completion rate per level = `level_complete` / `level_start`; both mix campaign, Daily Run and called house
  rule runs of the level (such a start is `from` `daily`, `rule` or `challenge`, its completion has no mark), so split those starts out
  only as a check of how many there are. The Share button (#87, #271,
  copy in `src/ui/share.ts`) opens the phone's share sheet on touch devices that have one (with
  the 1080×1920 score card picture where the sheet takes files, #272), and everywhere else a menu
  of Save image / Copy image (the 1200×630 card; 1080×1920 on phones), Copy link plus share
  links for X, Reddit, Bluesky, Threads, WhatsApp, Facebook, LinkedIn and Email. It shares "I scored 1,240 ★★☆ on Theme Park in
  ShooterCoaster 🎢 — beat me:" with `https://scoaster.com/go/share?utm_source=share&utm_medium=organic&utm_campaign=share_<method>`
  (`share_native`, `share_copy`, `share_x`, `share_image_native` …; `results` before 2026-11-02; from #2559 the link ends in `&dare=<level>.<score>.<seed>`, which opens that ride with the score to beat), so its visits show
  as `requestPath` `/go/share`. Once a campaign run's online submission comes back placed on the World top 10, the line reads
  "I'm #3 in the world on Theme Park — 1,240 ★★☆ in ShooterCoaster 🎢 — beat me:" and the card carries a `WORLD #3` ribbon (#445;
  shared before that answer, or off the World board: the plain line). A Daily Run's line names its day: "I scored 1,240 ★★☆ on the
  Nov 4, 2026 Daily Run (Theme Park) in ShooterCoaster 🎢 — same ride for everyone, beat me:" (#268). The portal build
  (`build:portal`) has no Share button (#254), so every `/go/share` visit comes from scoaster.com. Pausing and resuming send nothing; closing
  the tab mid-run sends `level_abandon` from #1208 (before it, starts minus completes minus quits ≈ abandons; starts minus
  completes minus quits minus abandons is now what is left: tabs a phone killed in the background, and runs replaced
  by Restart in the pause menu, which sends no ending for the run it replaces: count the starts `from` `pause`).
- **Internal traffic (Alex's devices).** Open **https://scoaster.com/?internal=1** once in
  each browser and on each device you play on. The browser remembers it (localStorage), the
  parameter disappears from the address bar, and from then on that browser sends no page
  views and no events, including that first visit. The title screen shows a small
  "Internal device, not tracked" in the top-right corner while it's on. **https://scoaster.com/?internal=0**
  turns it off; any other value (`?internal=false`) changes nothing. Clearing site data or a
  private window forgets it, so open the link again.
  The second way, without the URL: **Settings → Data → Internal device**
  on the title's Settings (not the pause menu's) sets or clears the same flag; it applies from the next page load.
  Vercel Web Analytics has no IP or user exclusion, so this is the only filter.
- **2026-10-22 and 2026-10-23 traffic is internal.** Every visitor and every level event on
  those two days was Alex setting up and testing on his own devices. They are not players:
  never report them as such. The baseline starts on the first day after his browsers carry
  the `?internal=1` flag (2026-10-24 at the earliest).
- **Ignore bounce rate.** The game is one page: title, levels and results never load a new
  page, so Vercel counts nearly every visit as a "bounce" however long it plays (81% on
  2026-10-23 meant nothing). Engagement = `level_start` / visitors and the completion rate
  above.
- **Querying.** Team `team_krR6Pnp5Vum0BzUHDl5TSjOK` ("Belyeu's projects"), project
  `prj_dJiZbChPwWWNFzebuIjEGcypBOpP`. The API worked with `teamId` from the first page view
  (2026-10-26 run). It snaps `since` / `until` to **UTC days**, so a New York week is queried
  as `2026-10-19T04:00Z … 2026-10-26T04:00Z` and the daily rows come back as UTC days; say so
  in the metrics file rather than pretending they are New York days. Available breakdowns:
  `day`, `country`, `deviceType`, `osName`, `browserName`, `referrerHostname`, `requestPath`;
  events by `eventName` and `eventData/<property>` (`level`, `from`, `stars`, `progress_pct`, `method` on `share` from 2026-11-02, `stage` on `level_abandon` from #1208, and `p95` on `ride_smoothness` from #2967).
  Bounce rate is not in the API (and meaningless here, below).
- **If the Vercel connector answers "Web Analytics not found"** while the dashboard shows
  data, the connector can't see the "Belyeu's projects" team: say so in the metrics file and
  the report (no invented numbers) and ask Alex to reconnect it with that team granted.
- **Spend:** the cap is `ad_budget_usd_per_month` in `docs/agents/STEERING.md`. Agents never
  spend, post or create accounts: the Marketer drafts, Alex approves and places, until an ad
  platform is connected and STEERING.md says the Marketer may run campaigns within the cap.
- **Portal zip (itch.io / Newgrounds / CrazyGames):** GitHub → Actions → `CI` → the latest
  green run on `main` → Artifacts → `dist-portal` (kept 30 days; it unzips to
  `dist-portal.zip`, the file to upload); the run's summary gives its commit, build date,
  size and file count. Only builds that passed the portal smoke are kept.

| File | What |
|---|---|
| `STRATEGY.md` | Positioning, audience, channel ranking, launch stage, experiment queue |
| `BUDGET.md` | Monthly cap, proposed / approved / spent ledger |
| `CHANNELS.md` | Every post or campaign and what it did to traffic |
| `SEO.md` | Search + link-preview checklist with sources, the Lighthouse gate and its baseline |
| `metrics/<YYYY>-W<ww>.md` | Weekly numbers from Vercel Web Analytics |
