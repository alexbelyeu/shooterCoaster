## 2026-12-19 — world-mine 29 → 30 KB for the Ghost Shift (Director, #1982)

**Context:** PR #1817 (the Ghost Shift, #1411) measures world-mine 30058 B gz against 29 KB, 362 B over. #1951 sized mine 29
from main's 26.3 KB, but main's mine grew to 27.2 KB with the Mine Wyrm (#1718) before the shift landed. The builder already
cut 222 B (stamp lift into the shader, `/* glsl */`-tagged snippets, `tAtDistance` reuse); what remains is the feature itself
(the ore stamp alone is ~0.45 KB), and shared JS (527.8 / 528) has no room to move code into.

**Decision:** `worldChunkGzipKB.mine` 29 → 30, `jsTotalGzipKB` 825 → 826 (the sum). Keeping the whole shift, ore stamp included,
over cutting a machine from a finished P-level set piece.

**Consequences:** Mine has ~0.6 KB left after #1817. This is the mine chunk's fourth raise for the same level (25 → 28 → 29 → 30):
the next mine set piece that doesn't fit gets a trim issue first, not another raise.
