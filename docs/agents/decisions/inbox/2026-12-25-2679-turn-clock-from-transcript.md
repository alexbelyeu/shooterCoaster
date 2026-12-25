## 2026-12-25 — `quiet.sh` counts a turn from when its message was sent (Builder, #2679)

**Context:** Two Builders runs cost 6.2M and 6.5M weighted tokens, 4.5M of it 23 cache misses, all after idle gaps of
5–14 minutes. #2347's clock took a run starting over a second after the last one's end for a new turn. Several of the
commands before the misses start with `sleep 2;`, which reset it: Bash calls sent in one message run one after another,
so the second call got a fresh 270 s.
**Decision:** in an agent session the clock starts at the timestamp of the message whose Bash call is running, read from
the agent's transcript (`run-usage.cjs --turn-start`). Without a transcript, or with no Bash call waiting, the old rule
stands. `--self` also names the cache misses so far.
**Consequences:** a pause inside a message no longer buys time, and time spent before the first run of a message counts.
Runs started together with `&` share the clock without adding up. A command not run through `quiet.sh` still isn't
capped itself, but the time it took is taken off the next `quiet.sh` run in its message.
