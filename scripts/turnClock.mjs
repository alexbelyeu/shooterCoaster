/** The agent's turn clock (`quiet.sh`) for scripts that launch a browser without it. */
import { readFileSync } from 'node:fs'
import { findSelf, turnStart } from './run-usage.cjs'

/**
 * Seconds left of the 270 (`QUIET_CAP`) the calling agent's message has for all its commands. null = no
 * clock: outside an agent session (CI, a person), with QUIET_CAP=0, or for a backgrounded command.
 */
export function turnSecondsLeft({ env = process.env, now = Date.now(), transcript = () => readFileSync(findSelf(), 'utf8') } = {}) {
  const cap = Number(env.QUIET_CAP ?? 270)
  if (!env.CLAUDE_CODE_SESSION_ID || !(cap > 0)) return null
  let start
  try {
    start = turnStart(transcript())
  } catch {
    return null // no transcript to read
  }
  return start === null ? null : cap - (now - start) / 1000
}
