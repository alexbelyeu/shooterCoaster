Row: `src/canvas/` (post), build cuts in `scripts/glslMinify.mjs`

- `dropBloomKawaseBlur` (`minifyGlslPlugin` in `vite.config.ts`) swaps the Kawase blur postprocessing's `BloomEffect` always builds for a stub, so ~0.7 KB gz of startup JS never ships. The game's bloom must keep `mipmapBlur: true`; `scripts/shaderCuts.test.ts` holds `src/` to it, and the build throws if postprocessing moves the line (#2597).
- `src/levels/environments/shared/fillInstances.ts`: sets an InstancedMesh's matrices, optional colours and bounds once (`StaticInstances`, the runaway wheel's tipped stalls).
