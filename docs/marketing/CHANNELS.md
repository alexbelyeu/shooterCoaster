# Channel log

One row per post or campaign, filled in by the Marketer from the closed `marketing`
issues and the weekly metrics. Empty until the first post goes out (Stage 1 in
STRATEGY.md). Setup asks (analytics, domain) are not channel actions and are not logged here.
Attribution per row = visitors on the campaign landing path (`requestPath = /go/<campaign>`)
plus visitors with the channel's referrer hostname, both from the weekly metrics file; UTM
parameters are on the links but Vercel Pro cannot break them down (README).

| Date | Channel | Action (issue) | Link / UTM | Result (visitors, notes) |
|---|---|---|---|---|
| – | – | No posts or campaigns yet (as of 2026-12-28), and none before ten levels at Alex's bar (his answer on #610, 18 Nov; M4, due 7 Jan, a release candidate waiting on his sign-off #2203; the first post is M5's last exit criterion, due 31 Jan). #102 (three.js Showcase) was closed unposted on 16 Nov, #308 (Reddit) on 23 Nov; their texts stay in the closed issues as the starting point for the launch drafts. **Baseline for every row below, nine weeks with no posts: 37, 28, 26, 19, 23, 17, 11, 5, 18 visitors a week, direct bar 19 github.com / google.com / bing.com / gemini.google.com visits in all; strangers who started a level: 4 in W46, 2 in W47, 6 visitor-days in W48, 4 in W49 (all from search), 6 visitor-days in W50 (one of them a player in Italy with 35 runs), 2 visitor-days in W51 (every visit direct), 5 visitor-days in W52 (none finished a ride; 7 more visitor-days were unflagged US iPhones)** (metrics/2026-W44.md – 2026-W52.md) | – | – |
| 12 Nov | SEO (google.com) | Search Console + Bing set up by Alex (#274, 9 Nov) | – | First search referral: 1 visitor in W46; 0 in W47; 1 in W48 (26 Nov, Windows, US), who started a level and finished it; **4 in W49** (Chrome OS US 1 Dec; a Mac in Croatia, a US Mac and a US iPhone 4 Dec): all four started level1, one finished (0★), three left mid-ride. **2 in W50** (Spain, Windows, 7 Dec: pressed PLAY, left on the loading screen; the Croatian Mac again, 11 Dec: no run). **0 in W51** (no search, Bing or assistant visit at all). **1 in W52** (UK, Chrome OS, 21 Dec: pressed PLAY twice, left on the loading screen). google.com series 1, 0, 1, 4, 2, 0, 1. **bing.com: first visitor in W50** (Italy, Windows / Edge, 10 Dec), who played 35 runs over two days, 21 finished, and did not return in W51; a second bing.com visitor in W52 (Germany, Windows, 21 Dec: no run). Tracked weekly |
