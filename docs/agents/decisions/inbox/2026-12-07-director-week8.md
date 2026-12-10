## 2026-12-07 — Week 8: Alex's playtest of every level leads; themePark chunk 16 → 19 KB gz (Director)

**Context:** Alex played all ten levels on 7 Dec (#1728–#1736). His notes are about finish, not new mechanics:
the Blimp and the gym's rats clip the ground, level 4 scores 17k against ~5k elsewhere, level 7 reports "91 of 88
hit", the Kraken is fought unseen underwater, the Medusa's finale lets you shoot her face, level 9 is bare islands
with a bird for a boss, level 10's Echo rings strobe, and the level 9 and 10 scores are boring. Meanwhile #1347's
set pieces are piling up: 18 open PRs, 13 of them sent back, most for conflicts between PRs on the same level.
Moving level 10 off the Golden Blimp (#1337) moves the Blimp's code from a shared chunk into `world-themePark`,
2.3 KB over its 16 KB budget (#1717).

**Decision:**
- This week's order: production and the gates (#1203, #1692, #1739, #1543), then Alex's playtest issues
  (#1737, #1738, #1745–#1758), then landing the set-piece PRs already open, then the collision-stopping splits
  (#1621, #1622, #1726). New #1347 set pieces wait until their level has no open PR.
- The Medusa's stone gaze moves onto her snakes (#1752); its crawl and stone pests (#1627) are parked behind it.
- Level 9's boss becomes the **Kite Fortress** (#1755), the kite raiders' mothership, keeping the Roc's rock-carry fight.
- Echo's rings go (#1756): a shot in the dark lights where it lands, capped under three flashes a second.
- Every level's model-player score must sit in one band (#1746).
- `worldChunkGzipKB.themePark` 16 → 19, `jsTotalGzipKB` 799 → 802. `sharedJsGzipKB` stays at 530: the Blimp leaving
  the shared chunk and #1742 make room for the ambience beds (#1698 closed without a raise).

**Consequences:** Fewer new set pieces start this week. Alex's notes are the first thing in the report's screenshots.
