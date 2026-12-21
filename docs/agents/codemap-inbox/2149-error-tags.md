# scripts/ — builds tag thrown errors (#2149)

`scripts/errorTags.mjs` `tagThrows` (pinned by `scripts/errorTags.test.ts`), run by `vite.config.ts` `tagThrowsPlugin` on
builds only: in `src/` (not `src/testing/` or `src/dev/`), `throw new Error(<one string or template literal>)` throws
`Error('<file>:<line>')` instead, the file's name without its extension (`mechanics:21`). Dev and the unit tests keep the
full messages, so `toThrow(/…/)` tests are unaffected; a shipped error, a smoke `pageerror` or a telemetry error names
that line at the deployed commit. Keep throwing files' names unique, or the tag is ambiguous.
