## 2026-12-27 — A binding the chunks share has one name in the whole build (Builder, #2851)

**Context:** Rollup names each chunk's exports from `a` on. A world imports from about eleven chunks, so most of what it took came in under an alias (`e as te`): 107 to 189 B gz a world.
**Decision:** The build's last step gives every shared binding its own name, the most imported ones the shortest (`uniqueNames` and `renameLinks` in `scripts/linkNames.mjs`). three and r3f keep Rollup's names.
**Consequences:** Total JS is about 1.8 KB gz lower. A new or removed export can rename others, so more chunks can change hash in a deploy; three and r3f, 210 KB of the download, stay cached because they are left out. A link the step can't rename fails the build.

## 2026-12-27 — World code reads a constant object's fields directly (Builder, #2851)

**Context:** Terser turns the fields of a module-level `const X = { … } as const` into plain numbers, but only while every use reads `X.field`. One `const B = X` or `const { a, b } = X` keeps the whole object and all its field names in the chunk.
**Decision:** In the arctic, jungle and sky worlds and their enemies, read `X.field` and don't alias or destructure a constant object. About 40 places no longer do, spreads into a call or an object among them.
**Consequences:** About 595 B gz back in arctic, 474 in jungle, 276 in sky. The lines are longer. Passing the object whole or spreading it (`{ ...X }`) also keeps it. The other worlds still have such aliases, a cheap place to look for room.
