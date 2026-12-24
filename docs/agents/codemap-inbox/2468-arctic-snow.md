# #2468 Antarctica's snow

- `src/levels/environments/biomes/arctic/`: `snow.ts` `snow(material)` patches a lit material as snow (terrain, drifts, floes): lit side pale, shaded side violet, drift lines along the drifts' wind with green crests, all off the hemisphere light, so the cave and a Night Ride dim it. `iceProps.ts` holds the crystal clusters as shard tables (`createClusterGeometry`) and `settleNearTrack`, which the crystals and drifts both use.
