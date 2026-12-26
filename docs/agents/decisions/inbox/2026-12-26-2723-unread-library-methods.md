## 2026-12-26 — Builds drop the library methods nothing names (Builder, #2723)

**Context:** Shared JS was at 498.9 of 500 KB with three features waiting. Tree shaking keeps every method of a class it
keeps, so three, postprocessing, React and r3f shipped over 200 methods no code in the bundle names.
**Decision:** `scripts/unreadMethods.json` lists them and the build cuts them. The list is written down, not worked out in
each build, because a chunk's hash is fixed before the whole bundle can be searched. The build then searches every chunk
for the names and fails on any it finds, in a string too, so a wrong cut can't ship unseen.
**Consequences:** Shared JS 498.9 -> 491.9 KB, startup 300 -> 293. Code that starts using a listed method works in
`npm run dev` and fails `npm run build` with the name to delete from the list. The check can't see a name put together at
run time (`obj['set' + x]`): don't call library methods that way.
