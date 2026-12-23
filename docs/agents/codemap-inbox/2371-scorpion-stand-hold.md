- `src/entities/bosses/`: in a wide view the Giant Scorpion looks for a spot that shows it whole (`StandView.whole`, `PerchInput.seen`'s third
  argument) only when it bursts out; `standOnLook` then holds, or steps from, that spot by its claws alone, and backs off from the near sand (`STAND.crowds`) once a spot farther off stays clear (#2371). Pinned by `scorpionMotion.test.ts`
  "keeps its distance in a wide view", which rides the shipped track at 60 fps.
