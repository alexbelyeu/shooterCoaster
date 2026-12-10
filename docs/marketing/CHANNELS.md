# Channel log

One row per post or campaign, filled in by the Marketer from the closed `marketing`
issues and the weekly metrics. Empty until the first post goes out (Stage 1 in
STRATEGY.md). Setup asks (analytics, domain) are not channel actions and are not logged here.
Attribution per row = visitors on the campaign landing path (`requestPath = /go/<campaign>`)
plus visitors with the channel's referrer hostname, both from the weekly metrics file; UTM
parameters are on the links but Vercel Pro cannot break them down (README).

| Date | Channel | Action (issue) | Link / UTM | Result (visitors, notes) |
|---|---|---|---|---|
| – | – | No posts or campaigns yet (as of 2026-12-07), and none before ten levels at Alex's bar (his answer on #610, 18 Nov; M4, due 8 Jan). #102 (three.js Showcase) was closed unposted on 16 Nov, #308 (Reddit) on 23 Nov; their texts stay in the closed issues as the starting point for the launch drafts. **Baseline for every row below, six weeks with no posts: 37, 28, 26, 19, 23, 17 visitors a week, direct bar 11 github.com / google.com visits in all; strangers who started a level: 4 in W46, 2 in W47, 6 visitor-days in W48, 4 in W49 (all from search)** (metrics/2026-W44.md – 2026-W49.md) | – | – |
| 12 Nov | SEO (google.com) | Search Console + Bing set up by Alex (#274, 9 Nov) | – | First search referral: 1 visitor in W46; 0 in W47; 1 in W48 (26 Nov, Windows, US), who started a level and finished it; **4 in W49** (Chrome OS US 1 Dec; a Mac in Croatia, a US Mac and a US iPhone 4 Dec): all four started level1, one finished (0★), three left mid-ride. Series 1, 0, 1, 4. Tracked weekly |
