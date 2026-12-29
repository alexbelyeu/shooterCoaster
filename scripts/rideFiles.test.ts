import { describe, expect, it } from 'vitest'
import { rideFiles } from './rideFiles.mjs'

const chunk = (name: string, module: string, imports: string[] = [], isEntry = false) => ({
  type: 'chunk',
  fileName: `assets/${name}.js`,
  isEntry,
  facadeModuleId: `/repo${module}`,
  imports: imports.map((i) => `assets/${i}.js`),
})
const bundle = (...chunks: ReturnType<typeof chunk>[]) => Object.fromEntries(chunks.map((c) => [c.fileName, c]))

const app = [
  chunk('index-1', '/src/main.tsx', ['three-1'], true),
  chunk('three-1', '/node_modules/three', []),
  chunk('LevelScene-1', '/src/canvas/LevelScene.tsx', ['index-1', 'break-1']),
  chunk('break-1', '/src/track/break.ts'),
  chunk('playScreens-1', '/src/app/playScreens.ts', ['index-1', 'photo-1']),
  chunk('photo-1', '/src/ui/PhotoMode.tsx'),
  chunk('player-1', '/src/audio/scrim/player.ts', ['synth-1']),
  chunk('synth-1', '/src/audio/scrim/synth.ts'),
  chunk('engine-1', '/src/audio/arcade/engine.ts', ['synth-1']),
  chunk('world-desert-1', '/src/levels/environments/biomes/desert/world.ts', ['lawn-1', 'break-1', 'photo-1']),
  chunk('world-ocean-1', '/src/levels/environments/biomes/ocean/world.ts', ['lawn-1']),
  chunk('lawn-1', '/src/lawn.ts'),
]

describe('rideFiles', () => {
  it("lists each file once, with its imports, and none the title already loaded", () => {
    expect(rideFiles(bundle(...app))).toEqual({
      ride: ['playScreens-1', 'photo-1', 'player-1', 'synth-1', 'engine-1'],
      worlds: { desert: ['world-desert-1', 'lawn-1'], ocean: ['world-ocean-1', 'lawn-1'] },
    })
  })

  it('finds a module folded into another chunk', () => {
    const folded = app.map((c) => (c.fileName.includes('LevelScene') ? { ...c, facadeModuleId: null, moduleIds: ['/repo/src/canvas/LevelScene.tsx'] } : c))
    expect(rideFiles(bundle(...(folded as typeof app)))).toEqual(rideFiles(bundle(...app)))
  })

  it('fails the build when a module it follows is gone', () => {
    expect(() => rideFiles(bundle(...app.filter((c) => !c.fileName.includes('engine'))))).toThrow('/src/audio/arcade/engine.ts')
  })
})
