## 2026-12-21 — The build empties three's and postprocessing's shaders the game never uses (Builder, #2204)

**Context:** Shared JS sat at 527.4 / 528 KB gz. Three's `WebGLPrograms` keeps every `ShaderLib` program and
postprocessing's `blendFunctions` map keeps all ~30 blend shaders, whatever the game draws with, so tree-shaking
can't drop them.
**Decision:** `vite.config.ts`'s `minify-glsl` plugin empties, in builds only, the GLSL of three's toon, matcap,
normal, dashed-line, sprite and shadow-catcher programs (`dropUnusedThreeChunks`) and of every postprocessing blend
function but ADD, NORMAL and SRC (`dropUnusedBlendFunctions`), both in `scripts/glslMinify.mjs`. Each throws if a
three / postprocessing upgrade moves what it cuts. `scripts/shaderCuts.test.ts` fails if `src/` starts using one of
those materials or another blend function. Also: `build.target` lost its `es2020` entry, which made esbuild lower
class fields to `__publicField` calls in every browser; and `use-sync-external-store/shim/with-selector` aliases to
the non-shim build (React 19 has `useSyncExternalStore`). Together: shared JS 527.4 -> 525.2 KB gz, startup 319 -> 317.
**Consequences:** Using `MeshToonMaterial`, `MeshMatcapMaterial`, `MeshNormalMaterial`, `LineDashedMaterial`,
`Sprite`, `ShadowMaterial` or a new `BlendFunction` means removing it from the cut list in `glslMinify.mjs` in the
same PR (the test says so). `npm run dev` is unaffected (the plugin is build-only).
