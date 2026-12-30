import { describe, expect, it } from 'vitest'
import { autofireProblem } from './autofireCheck.mjs'

describe('the ride step judges autofire on its own frames (#3107)', () => {
  it('passes once autofire has fired', () => {
    expect(autofireProblem({ due: 20, sighted: 6, fired: 6 })).toBeNull()
  })

  it('passes when every enemy left the view before its first frame', () => {
    expect(autofireProblem({ due: 20, sighted: 0, fired: 0 })).toBeNull()
  })

  it('fails when it had an enemy on screen and never fired', () => {
    expect(autofireProblem({ due: 20, sighted: 1, fired: 0 })).toContain('never fired at on-screen enemies')
  })

  it('fails when it never ran', () => {
    expect(autofireProblem({ due: 0, sighted: 0, fired: 0 })).toContain('never due a shot')
  })
})
