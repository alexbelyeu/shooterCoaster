## 2026-12-28 — The drop tower's guide posts are gone; the cone's rock is one list (Builder, #2949)

**Context:** in level 5's volcano the rider saw a red wall and the drop track's two black guide posts, edged with light in
#2325. Rock grown over the posts was tried: they are 8 units from the car, so any sheath was still a slab across a quarter of the view.
**Decision:** drop tracks have no guide posts (only level 5 has a drop track). The fall is read from rock 200–300 units away
that the car passes, in `volcanic/throat.ts`, drawn in the two rock and lava meshes that existed (no new draw call).
The plug's flood leaves the wall's foot dark: lit to the floor, the exit wall read as the same picture as the plain after it on a phone.
**Consequences:** a new drop track elsewhere needs scenery near its shaft, or the fall reads as standing still. `world-volcanic`
has about 10 bytes left under its 32.5 KB: the next thing added there has to pay for itself.
