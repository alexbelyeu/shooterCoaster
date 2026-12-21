`scripts/` — `scripts/glslMinify.mjs` also exports `dropUnusedThreeChunks` (empties three's toon / matcap / normal /
dashed / sprite / shadow programs in `three.module.js`) and `dropUnusedBlendFunctions` (empties postprocessing's blend
shaders but ADD / NORMAL / SRC), both run by `vite.config.ts`'s `minify-glsl` plugin in builds (#2204).
`scripts/shaderCuts.test.ts` pins the cuts and fails if `src/` uses a cut material or blend function.
