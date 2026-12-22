`src/entities/bosses/` — the Giant Scorpion's limbs up close (#2265): `giantScorpionAssets.ts` `limb` turns a table of
[y, radius] rings into a plated, spined unit segment for `setLimb`, bent and amber at its joint. `SCORPION_FEMUR_GEO` (the
legs' upper halves and both halves of the arms) and `SCORPION_TIBIA_GEO` (shin, ankle and pointed foot) are the two instanced
meshes in `GiantScorpion.tsx`'s limb group; the pincers' fingers are slimmer copies of the tibia. Looks only: hit spheres
(`bossSpecs.ts`) and motion (`scorpionMotion.hot.ts`) don't read them. Pinned by `giantScorpionAssets.test.ts`.
