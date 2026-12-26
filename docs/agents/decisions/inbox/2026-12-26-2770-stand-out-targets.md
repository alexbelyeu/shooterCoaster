## 2026-12-26 — The target edge is drawn from the scene's alpha, not on the enemies (Builder, #2770)

**Context:** Stand-out targets needs a light edge with a dark line outside it on every enemy, open weak point, projectile and
bonus, at a steady width, with no change at all while it is off. The issue suggested the material enemies already use. A
fresnel edge there follows the surface's angle, so a drone's flat sides would get none, and nothing in it can draw outside
the shape. A second mesh each would have broken the 15% draw limit.
**Decision:** While it is on, targets write 0 into the alpha of the frame the composer already renders, through blend state
alone, and one more effect in the existing pass draws the edge round it. What is a target comes from the collision
registry: a new target can't be registered without saying what draws it.
**Consequences:** Same draw calls on and off, any shape, instanced or not. Targets that overlap share one outline. The edge is per draw, not per
instance: a fleet, or a pooled prop's `InstancedMesh`, is edged whole while any of its instances is a target, so an enemy
still flying in, or a spent knot, shares the edge of its shootable neighbours. A lone enemy has none until a shot can hit it. Two private calls of three's renderer are wrapped; a test fails if an
upgrade moves them.
