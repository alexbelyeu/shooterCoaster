#!/usr/bin/env node
// Read or fold the code map (docs/CODEMAP.md and the inbox beside it, #3022).
//   node scripts/codemap.mjs src/combat/echo.ts     every fact that names the file
//   node scripts/codemap.mjs src/entities/bosses    a big folder: how many facts each file has, to ask again
//   node scripts/codemap.mjs src/combat medusa      facts that name both
//   node scripts/codemap.mjs --fold                 the Maintainer's nightly fold: inbox facts into the map, their files removed
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { answer, foldFacts, formatMap, parseMap } from './codemapLines.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const MAP = join(root, 'docs/CODEMAP.md')
const INBOX = join(root, 'docs/agents/codemap-inbox')

const inbox = readdirSync(INBOX).filter((f) => f.endsWith('.md') && f !== 'README.md').sort().map((f) => join(INBOX, f))
const args = process.argv.slice(2)

if (args[0] === '--fold') {
  let map = parseMap(readFileSync(MAP, 'utf8'))
  for (const f of inbox) {
    try {
      map = foldFacts(map, readFileSync(f, 'utf8'))
    } catch (e) {
      console.error(`${f}: ${e.message}`)
      process.exit(1)
    }
  }
  writeFileSync(MAP, formatMap(map))
  for (const f of inbox) rmSync(f)
  console.log(`folded ${inbox.length} inbox files into docs/CODEMAP.md`)
} else if (args.length && !args[0].startsWith('--')) {
  const facts = [MAP, ...inbox].flatMap((f) => readFileSync(f, 'utf8').split('\n')).filter((l) => l.startsWith('- `') || l.startsWith('`'))
  console.log(answer(facts, args).join('\n'))
} else {
  console.error('usage: node scripts/codemap.mjs <path or word> [another word …] | --fold')
  process.exit(1)
}
