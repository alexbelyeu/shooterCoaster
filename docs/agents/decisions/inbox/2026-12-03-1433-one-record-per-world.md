## 2026-12-03 — One record per world: the sound bible's template is gone (Sound designer, #1433)

**Context:** Alex, #1430: levels 2–10's music is "all variations of the same thing" and tiring after
a few levels. The sound bible and composer prompt had written one template into the rules (134–176
BPM, a hook-first A / B / lift loop over a kit, a Phrygian boss over orchestral stabs, a major sting),
and every score and theme round followed it.
**Decision:** `docs/audio/SOUND-BIBLE.md` now holds a world sound table, one row per world: genre,
tempo and feel (~70–190), meter (3/4, 6/8, 12/8, 7/8 allowed), groove, a lead no other world leads
with, form, boss treatment, sting, SFX colour and layers, each saying how it differs from its
neighbours. Shared rules are only arcade confidence, a mix that reads under gunfire, originality and
the mix targets. The composer prompt keeps its technical rules and takes the world's row instead of
a style. The Sound designer role is a music producer: genre groove and production first, a "how it
differs" section before composing, and an eyes-closed test. Rescores ship straight into their level
with before / after on the listening issue (#1436), no three-option rounds. The title and level 1
stay. `STEERING.md`'s "arcade rail-shooter style" line is overridden in genre by #1430 (Alex to reword).
**Consequences:** Don't put a tempo band, a form or a boss recipe back as a rule for every world; a
row may change with its reason, as long as the table stays unique. The variety gate (#1434) enforces
it on scores; the bible's "What the table needs that the synth lacks" list is the spec for #1435.
