## 2026-12-31 — A run's first whipper is a warning (Builder, #3199)

**Context:** On seed 2027 a rat reached its climber at 15.3 s and a 41 chain died (40 on the Night Ride) while the default player was hitting everything: nine rats alike on screen, nothing saying which one mattered. Every other hazard has warned first since #3091; belay duty still broke the chain at once.
**Decision:** A whipper is a hazard like the others (`hazardHit('whipper')`): the run's first keeps the chain, each later one breaks it. The climber's fall and "Whipper!" are the warning, with no new sign. Shooting a climber still costs the chain every time.
**Consequences:** A save is still worth its bonus from the first pest on. The hunting pest itself still looks like the rest of its wave: a separate issue.
