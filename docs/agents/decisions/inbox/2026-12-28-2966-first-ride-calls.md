## 2026-12-28 — A first ride is told less, and scores the same (builder, #2966)

**Context:** a stranger's first ride showed up to four calls at once. Leaving out the Barker's calls before 20 s cost a weak rider (0.4 hits a second) a tenth of their score, 0.10x to 0.09x `maxScore`, with one star at 0.08x.
**Decision:** on a first ride every call and trick still pays; only the board, the bell and the trick's words wait. Two calls at most are up at once, and the Showstopper's how-to line is alone. A timed call with no room is dropped, not queued. "First" is level 1 missing from `savedScores`, so a rider who first earns a Showstopper on a later ride meets its line among the usual calls.
**Consequences:** for its first 20 s a first ride can pay double for a colour nothing on screen has named. Leaderboards, stars and "beat me" links need no new-rider case.
