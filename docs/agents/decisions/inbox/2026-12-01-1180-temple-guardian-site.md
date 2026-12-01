# The temple guardian wakes ahead of the finale, not out of the hero temple (#1180)

Date: 2026-12-01. Issue #1180.

- The issue asked for the guardian to tear out of the hero temple's upper tier. Through level 8's finale (40–60 s, the
  straight west) the hero temple is ~2 km away and 70–100° right of the rider's heading, out of the frame, so a boss
  anchored on it could never meet `pacing.bossFramedShare` 0.6.
- It wakes instead at `GUARDIAN_SITE` (`jungle/config.ts`), dead ahead of the finale's straight (within 0.1 rad of the
  rider's heading through the fight) and 400+ from every rail (`guardianMotion.test.ts`). It wears the top tier of a buried
  temple of its own round its chest, which it heaves up as it rises.
- It is built ~830 tall and scaled 0.95× in the world (1.4× put its brow over the screen's top edge by 54 s) (`GUARDIAN_SCALE`): it is 1.4–2.1 km ahead through the fight.
