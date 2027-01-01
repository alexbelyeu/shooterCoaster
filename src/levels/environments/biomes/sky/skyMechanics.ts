import { worldMechanics } from '@/levels/levelMechanics'

/**
 * Sky Harbour's level mechanics (#1726): every `mechanics/<id>.ts`, so a new one needs no line here. Apart from `world.ts`, where Vite
 * puts a glob's modules ahead of every import, so that they can stand where the chunk gzips smallest (#3328).
 */
export const mechanics = worldMechanics(import.meta.glob(['./mechanics/*.ts', '!./mechanics/*.test.ts'], { import: 'mechanic', eager: true }))
