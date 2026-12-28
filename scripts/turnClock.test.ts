import { describe, expect, it } from 'vitest'
import { turnSecondsLeft } from './turnClock.mjs'

const sent = JSON.stringify({
  type: 'assistant',
  timestamp: new Date(1_000_000).toISOString(),
  message: { id: 'm1', content: [{ type: 'tool_use', name: 'Bash', id: 't1' }] },
})
const answered = JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1' }] } })
const left = (env: Record<string, string>, transcript = () => sent) => turnSecondsLeft({ env, now: 1_100_000, transcript })

describe('turnSecondsLeft (#2893)', () => {
  it('counts from when the message was sent', () => {
    expect(left({ CLAUDE_CODE_SESSION_ID: 's1' })).toBe(170)
    expect(left({ CLAUDE_CODE_SESSION_ID: 's1', QUIET_CAP: '90' })).toBe(-10)
  })

  it('sets no clock in CI, with QUIET_CAP=0, for a backgrounded command or without a transcript', () => {
    expect(left({})).toBeNull()
    expect(left({ CLAUDE_CODE_SESSION_ID: 's1', QUIET_CAP: '0' })).toBeNull()
    expect(left({ CLAUDE_CODE_SESSION_ID: 's1' }, () => `${sent}\n${answered}`)).toBeNull()
    expect(
      left({ CLAUDE_CODE_SESSION_ID: 's1' }, () => {
        throw new Error('no transcript')
      }),
    ).toBeNull()
  })
})
