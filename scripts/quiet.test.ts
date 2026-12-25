import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

// quiet.sh holds one turn's runs to one clock, so chained `timeout 270`s can't outlast the prompt cache (#2347).
// `date` and `timeout` are stubs on a fake clock: `work N` takes N seconds, and `timeout` cuts it at its limit.
const quiet = join(__dirname, 'quiet.sh')
let dir = ''

const stub = (name: string, body: string) => {
  writeFileSync(join(dir, name), `#!/bin/bash\n${body}\n`)
  chmodSync(join(dir, name), 0o755)
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'quiet-'))
  writeFileSync(join(dir, 'now'), '1000')
  stub('date', 'cat "$FAKE/now"')
  stub('work', 'echo $(( $(cat "$FAKE/now") + $1 )) > "$FAKE/now"')
  stub(
    'timeout',
    `limit=$3; shift 3
echo "$limit" >> "$FAKE/limits"
if [ "$1" = work ] && [ "$2" -gt "$limit" ]; then work "$limit"; exit 124; fi
exec "$@"`,
  )
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const run = (script: string, env: Record<string, string> = {}) => {
  const r = spawnSync('bash', ['-c', script.replaceAll('quiet ', `bash ${quiet} `)], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, FAKE: dir, QUIET_LOG_DIR: dir, QUIET_CAP: '270', CLAUDE_CODE_SESSION_ID: '', ...env },
  })
  const limits = join(dir, 'limits')
  return { ...r, limits: existsSync(limits) ? readFileSync(limits, 'utf8').trim().split('\n') : [] }
}

describe('quiet.sh turn clock', () => {
  it("passes the command's exit code through", () => {
    expect(run('quiet work 5').status).toBe(0)
    expect(run('quiet sh -c "exit 3"').status).toBe(3)
  })

  it('gives a chained run only what the turn has left', () => {
    const r = run('quiet work 200; quiet work 200')
    expect(r.limits).toEqual(['270', '70'])
    expect(r.status).toBe(124)
    expect(r.stdout).toContain('this run had 70 s')
  })

  it('does not start a run when the turn has nothing left', () => {
    const r = run('quiet work 300; quiet work 1')
    expect(r.limits).toEqual(['270'])
    expect(r.status).toBe(124)
    expect(r.stdout).toContain('NOT STARTED')
  })

  it('starts a new clock after a pause', () => {
    expect(run('quiet work 200; work 2; quiet work 200').limits).toEqual(['270', '270'])
  })

  it('in an agent session, a pause between two runs of one message does not reset the clock (#2679)', () => {
    const project = join(dir, 'projects', 'p')
    mkdirSync(project, { recursive: true })
    const sent = {
      type: 'assistant',
      timestamp: new Date(990_000).toISOString(),
      message: { id: 'm1', content: [{ type: 'tool_use', name: 'Bash', id: 't1' }] },
    }
    writeFileSync(join(project, 's1.jsonl'), JSON.stringify(sent))
    const r = run('quiet work 200; work 2; quiet work 200', { CLAUDE_CONFIG_DIR: dir, CLAUDE_CODE_SESSION_ID: 's1' })
    expect(r.limits).toEqual(['260', '58'])
    expect(r.status).toBe(124)
  })

  it('QUIET_CAP=0 turns it off', () => {
    const r = run('quiet work 900; quiet work 900', { QUIET_CAP: '0' })
    expect(r.status).toBe(0)
    expect(r.limits).toEqual([])
  })
})
