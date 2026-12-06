# The sinkhole opens outside the final lift's turn, not inside it (#1365)

The brief put the Giant Scorpion's funnel inside the final lift's climbing turn. A point inside a turn sits at right
angles to the rider's heading for the whole turn, outside a 16:9 frame's ~56° half width (and far outside a phone's),
so the stinger there would be out of sight through the climb. The funnel (`scorpionSinkhole.ts`, `SINKHOLE`) sits on
the outside of the turn, where the lift heads: ahead of the rider from 46 to 53 s and its rim passed by the rails at
~54 s. `scorpionSinkhole.test.ts` checks both against the shipped track.

The hole in the ground is a `discard` in the desert's own sand shader (`SINKHOLE_HOLE`, radius 0 until the dive), so
the funnel mesh under it shows and no terrain is re-meshed; it costs the desert terrain early-z on GPUs that drop it for
a shader with `discard`.
