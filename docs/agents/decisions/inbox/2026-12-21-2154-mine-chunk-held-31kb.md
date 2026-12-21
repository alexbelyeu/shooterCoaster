## 2026-12-21 — world-mine budget held at 31 KB; #2129 pays for itself (Director, #2154)

**Context:** #2154 asked to raise `worldChunkGzipKB.mine` from 31 to 32 KB for draft PR #2155 (#2129, P2: level 10's
tunnels and cavern roof as broken rock; +768 B gz, branch 32,343 B against main's 31,575 B, 599 B over). On 2026-12-19
(#1991) the mine chunk got its last raise for M4, and that entry says later mine work pays for itself.
**Decision:** refuse, as for jungle (#2139). The budget stays at 31 KB. #2129 goes back to `agent:ready` and must find
~0.6 KB inside the mine chunk. The roof criterion asks for depth; stalactites and recesses are examples, not both
required. Options, in order: derive the veins from the grain noise already in the rock shader (one threshold, no second
noise); build stalactites from a stock cone merged into the shell, or drop them if baked recesses alone give the roof
depth in the 24–40 s frames; as a last resort, cut a mine piece the level 10 review shows barely seen, named in the PR
with before and after frames.
**Consequences:** the mine has ~169 B of headroom on main and keeps it. Further mine raises this milestone are refused
the same way.
