## 2026-12-26 — The spotter's book saves its finds beside the medals (Builder, #2656)

**Context:** The book needs one saved record of the sights and champions shot per world. Hidden Gold is already saved in
`savedMedals`, a list of ids per level with its own merge and check, and every reader of it asks for ids it knows.
**Decision:** A find is an id in that list (`rareSight`, `nightSight`, `champion`), not a new persisted field. It is
saved at the shot, not with the results, so a ride quit after a visitor that comes one ride in four keeps it.
The book's pictures are one SVG file, not JSX: they cost no JS.
**Consequences:** No store change, no migration; "Clear local data" clears the book too. No medal may take one of those
three ids, and code that counts `savedMedals` must count known ids, never the list's length.
