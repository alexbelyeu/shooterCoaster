import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { stripBlockout } from './stripBlockout.mjs'

const source = readFileSync('src/levels/environments/biomes/gym/blockout.json', 'utf8')
const stripped = stripBlockout(source)

async function hallOf(blockout: object) {
  vi.resetModules()
  vi.doMock('@/levels/environments/biomes/gym/blockout.json', () => ({ default: blockout }))
  const { buildHall } = await import('@/levels/environments/biomes/gym/hallGeometry')
  const { gymShadowCasters } = await import('@/levels/environments/biomes/gym/shadows')
  const { solid, light, glass, holds } = buildHall()
  const hash = createHash('sha1')
  for (const g of [solid, light, glass]) for (const name of ['position', 'color']) hash.update(new Float32Array(g.attributes[name].array))
  return hash.update(JSON.stringify([holds, gymShadowCasters()])).digest('hex')
}

afterEach(() => vi.doUnmock('@/levels/environments/biomes/gym/blockout.json'))

it('builds the same hall, holds and shadows from what a build keeps of the blockout, but for the pieces out of sight', async () => {
  const { items, ...rest } = JSON.parse(source)
  const kept = new Set(JSON.parse(stripped).items.map((p: { x: number; z: number }) => `${p.x} ${p.z}`))
  const full = await hallOf({ ...rest, items: items.filter((p: { x: number; z: number }) => kept.has(`${p.x} ${p.z}`)) })
  const built = await hallOf(JSON.parse(stripped))
  expect(built).toBe(full)
})

it('keeps none of the notes', () => expect(stripped).not.toMatch(/"(note|notes|name)"/))
