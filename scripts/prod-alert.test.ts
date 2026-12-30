import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import alert from './prod-alert.cjs'

const prodCheck = (checks: { id: string; ok: boolean; problems?: string[] }[], running?: string) => ({ checks, running })

describe('decide', () => {
  it('alerts only on green → red and closes on red → green', () => {
    expect(alert.decide(true, undefined, 'deploy')).toBe('open')
    expect(alert.decide(true, { number: 1 }, 'deploy')).toBe('none')
    expect(alert.decide(false, { number: 1 }, 'deploy')).toBe('close')
    expect(alert.decide(false, undefined, 'deploy')).toBe('none')
  })

  it('brings the open issue up to date on a nightly still red (#3171)', () => {
    expect(alert.decide(true, undefined, 'nightly')).toBe('open')
    expect(alert.decide(true, { number: 1 }, 'nightly')).toBe('update')
  })

  it('says nothing either way on an inconclusive run (#822: production redeployed mid-run)', () => {
    expect(alert.decide(null, undefined, 'nightly')).toBe('none')
    expect(alert.decide(null, { number: 1 }, 'nightly')).toBe('none')
  })

  it('owns only the issue with its own marker (not CI\'s red main, not the other suite\'s)', () => {
    const issues = [
      { number: 1, body: 'CI `verify` failed on main' },
      { number: 2, body: `x\n${alert.marker('nightly')}` },
      { number: 3, body: `y\n${alert.marker('deploy')}` },
    ]
    expect(alert.ownIssue(issues, 'deploy')?.number).toBe(3)
    expect(alert.ownIssue(issues, 'nightly')?.number).toBe(2)
    expect(alert.ownIssue(issues.slice(0, 1), 'deploy')).toBeUndefined()
  })
})

describe('whatHappened', () => {
  it('names the failed check and its problems', () => {
    const results = prodCheck([{ id: 'title', ok: true }, { id: 'assets', ok: false, problems: ['/assets/synth-x.js: HTTP 404 (want 200)'] }])
    const text = alert.whatHappened({ exitCode: 1, capMinutes: 8, results })
    expect(text).toBe('Check failed:\n- **assets**: /assets/synth-x.js: HTTP 404 (want 200)')
  })

  it('says a timeout with no failed check is just that, and where it was', () => {
    const results = prodCheck([{ id: 'assets', ok: true }], 'phone')
    expect(alert.whatHappened({ exitCode: 124, capMinutes: 8, results })).toBe('Timed out after 8 min while running **phone**, no check failed.')
    expect(alert.whatHappened({ exitCode: 137, capMinutes: 60, results: [] })).toBe('Timed out after 60 min, no check failed.')
    expect(alert.whatHappened({ exitCode: 124, capMinutes: 60, results: null })).toBe('Timed out after 60 min before the suite reported any result.')
  })

  it('reads the full smoke\'s results.json array and caps long problem lists', () => {
    const results = [{ id: 'level2', ok: false, problems: ['a', 'b', 'c', 'd', 'e'] }, { id: 'level3', ok: true, problems: [] }]
    expect(alert.whatHappened({ exitCode: 1, capMinutes: 60, results })).toBe('Check failed:\n- **level2**: a; b; c (+2 more)')
  })

  it('tells a crash from a failed check', () => {
    expect(alert.whatHappened({ exitCode: 1, capMinutes: 8, results: null })).toMatch(/^Exited with code 1 before any check failed/)
  })
})

function fakeGitHub() {
  const issues: { number: number; title: string; body: string; state: string; labels: string[] }[] = []
  const comments: { id: number; issue: number; body: string; user: { login: string } }[] = []
  const github = {
    paginate: async (fn: (p: object) => Promise<{ data: unknown[] }>, params: object) => (await fn(params)).data,
    rest: {
      issues: {
        listForRepo: async ({ labels }: { labels: string }) => ({
          data: issues.filter((i) => i.state === 'open' && i.labels.includes(labels)),
        }),
        create: async ({ title, body, labels }: { title: string; body: string; labels: string[] }) => {
          const issue = { number: 100 + issues.length, title, body, labels, state: 'open' }
          issues.push(issue)
          return { data: issue }
        },
        createComment: async ({ issue_number, body }: { issue_number: number; body: string }) => {
          comments.push({ id: 1 + comments.length, issue: issue_number, body, user: { login: 'github-actions[bot]' } })
        },
        listComments: async ({ issue_number }: { issue_number: number }) => ({ data: comments.filter((c) => c.issue === issue_number) }),
        updateComment: async ({ comment_id, body }: { comment_id: number; body: string }) => {
          comments.find((c) => c.id === comment_id)!.body = body
        },
        update: async ({ issue_number, state }: { issue_number: number; state: string }) => {
          issues.find((i) => i.number === issue_number)!.state = state
        },
      },
    },
  }
  return { github, issues, comments }
}

describe('a run sequence against GitHub', () => {
  const summary = { addHeading: () => summary, addRaw: () => summary, write: async () => {} }
  const core = { info: () => {}, summary }
  const context = (runId: number) => ({
    repo: { owner: 'alexbelyeu', repo: 'shootercoaster' },
    serverUrl: 'https://github.com',
    runId,
    sha: 'abcdef1234567',
    eventName: 'deployment_status',
  })

  it('a broken check opens exactly one issue naming it, a second red run stays quiet, and green closes it', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prod-alert-'))
    const write = (results: object) => fs.writeFileSync(path.join(dir, 'prod-check.json'), JSON.stringify(results))
    const env = (exitCode: number) => ({ SUITE: 'deploy', EXIT_CODE: String(exitCode), CAP_MINUTES: '8', RESULTS_DIR: dir })
    const { github, issues, comments } = fakeGitHub()
    issues.push({ number: 7, title: 'CI verify failed on main @ 1234567', body: 'CI `verify` failed', state: 'open', labels: ['agent:prod-broken'] })

    write(prodCheck([{ id: 'routes', ok: false, problems: ['/nope: HTTP 200 (want 404)'] }]))
    await alert({ github, context: context(1), core, env: env(1) })
    await alert({ github, context: context(2), core, env: env(1) })
    const opened = issues.filter((i) => i.title === 'Production deploy check failing')
    expect(opened).toHaveLength(1)
    expect(opened[0].body).toContain('**routes**: /nope: HTTP 200 (want 404)')
    expect(opened[0].labels).toEqual(['agent:prod-broken', 'P1', 'type:bug'])
    expect(comments).toHaveLength(0)

    write(prodCheck([{ id: 'routes', ok: true }]))
    await alert({ github, context: context(3), core, env: env(0) })
    expect(opened[0].state).toBe('closed')
    expect(comments).toMatchObject([{ issue: opened[0].number, body: expect.stringContaining('green again') }])
    expect(issues.find((i) => i.number === 7)!.state).toBe('open')

    await alert({ github, context: context(4), core, env: env(0) })
    expect(comments).toHaveLength(1)
  })

  it('names the build the suite tested (TESTED_SHA, the nightly\'s prod-ref), not the workflow\'s commit', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prod-alert-'))
    fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify([{ id: 'pacing', ok: false, problems: ['no target 15%'] }]))
    const { github, issues, comments } = fakeGitHub()
    const env = (exitCode: number) => ({ SUITE: 'nightly', EXIT_CODE: String(exitCode), CAP_MINUTES: '60', RESULTS_DIR: dir, TESTED_SHA: '42c8130ffff' })
    await alert({ github, context: context(1), core, env: env(1) })
    expect(issues[0].body).toContain('`42c8130`')
    expect(issues[0].body).not.toContain('abcdef1')
    await alert({ github, context: context(2), core, env: env(0) })
    expect(comments[0].body).toContain('green again at `42c8130`')
  })

  it('keeps one comment on the open nightly issue at the latest red run, its capped part and link (#3171)', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prod-alert-'))
    const { github, issues, comments } = fakeGitHub()
    const night = (runId: number, exitCode: number, checks: object[]) => {
      fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(checks))
      return alert({ github, context: context(runId), core, env: { SUITE: 'nightly', EXIT_CODE: String(exitCode), CAP_MINUTES: '60', RESULTS_DIR: dir } })
    }
    await night(1, 1, [{ id: 'audio', ok: false, problems: ['silent'] }])
    const agents = { id: 1, issue: issues[0].number, body: 'quoting <!-- prod-smoke:nightly:latest -->', user: { login: 'alexbelyeu' } }
    comments.push({ ...agents })
    await night(2, 1, [{ id: 'race', ok: false, problems: ['no gap line'] }])
    await night(3, 124, [{ id: 'part main', ok: false, problems: ['stopped at the 60 min cap'] }])
    expect(issues).toHaveLength(1)
    expect(comments).toHaveLength(2)
    expect(comments[0]).toEqual(agents)
    expect(comments[1].body).toContain('**part main**: stopped at the 60 min cap')
    expect(comments[1].body).toContain('/actions/runs/3')
    expect(comments[1].body).not.toContain('race')
  })

  it('ignores a TESTED_SHA that is no commit (deployedRef prints `main` when it finds none)', () => {
    const context = { sha: 'abcdef1234567' }
    expect(alert.testedSha({ TESTED_SHA: 'main' }, context)).toBe('abcdef1234567')
    expect(alert.testedSha({ TESTED_SHA: '' }, context)).toBe('abcdef1234567')
    expect(alert.testedSha({}, context)).toBe('abcdef1234567')
    expect(alert.testedSha({ TESTED_SHA: '42c8130ffff' }, context)).toBe('42c8130ffff')
  })
})
