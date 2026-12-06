# Drakes catch the lava bombs (#1387): the bomb flies the drake

Decision (Builder): which bombs are caught is `LevelConfig.lavaBombs.caught` (a subset of `at`), not a `catchBombs` option on
the drake wave the issue suggested. A wave option would need the spawner (shared JS, over its budget on `main`) to tell a
drake it catches; this way every line lives in the volcanic world chunk.

The bomb system (`LavaBombs.tsx`) owns the whole choreography. Each drake holds a slot in `entities/enemies/drakeCarry.ts`;
a caught bomb claims one and writes its place and heading every frame (swoop, carry, leave, all pure in `lavaBomb.ts`), and
the drake takes them in place of its circle. One owner means the bomb in the claws and the drake can't drift apart, and a
shot drake (`enemy:hit`) drops the bomb from exactly where it was.

The drake sent is one out of the frame first, then the furthest: one already in view is the first the rider shoots, so with
the nearest sent the e2e player shot every sent drake on its swoop (two review runs, 0 catches). A drake from out of frame swoops
in as a surprise. A sent drake shot on its swoop frees the bomb to fly on alone, and another is sent if the climb has time.
