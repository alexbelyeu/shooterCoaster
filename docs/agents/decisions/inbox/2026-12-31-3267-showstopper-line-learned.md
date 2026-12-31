## 2026-12-31 — The Showstopper's how-to line stays until one is fired (Builder, #3267)

**Context:** The line was marked seen after four seconds on screen, whether or not the player ever fired, and `showstopperHintSeen` in a save can't say which of the two set it.
**Decision:** A new flag, `showstopperFired`, set only by firing. The old one isn't read, so every older save starts as not yet fired. The line hangs top centre on a board, alone on every ride (#2966 held only a first ride to that).
**Consequences:** A player who had fired one before this shipped sees the line until they fire their next; those the timer had wrongly marked are taught at last. Until then, wave cards, Frenzy cards, milestones, trick calls and the barker's board give way to it for about four seconds, at most twice a ride. Scoring is unchanged.
