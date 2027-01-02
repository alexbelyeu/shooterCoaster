/** How much of the picture one creature covers (#3403, `creatureCover.ts`), for the ride review. */
import { addAfterEffect } from '@react-three/fiber'
import { getCollisionTargets } from '@/combat/CollisionManager'
import { type Cover, type CoverSubject, measureCover } from '../creatureCover'
import { enemyRegistry } from '../e2eDefaults'
import { e2eBoss } from '../e2eState'
import { defineHook } from './defineHook'
import { gunMaterial, isBonus, probe } from './shared'

declare module '../e2eHook' {
  interface SCTestApi {
    /** Once the next frame is rendered, measures its creatures for `creatureCover`; the boss and the champion only with `giants` (#3403). */
    measureCreatures: (giants: boolean) => void
    /**
     * What `measureCreatures` read: the enemies covering a tenth of the picture or more, shootable or not, largest first, and
     * apart from them the boss and the champion, which are meant to be big (null when not asked for).
     */
    creatureCover: () => { enemies: Cover[]; giants: Cover[] | null }
  }
}

function giantSubjects(): CoverSubject[] {
  const found: CoverSubject[] = []
  if (e2eBoss.handle) found.push({ id: 'boss', type: 'boss', object: e2eBoss.handle.body })
  const champion = getCollisionTargets().find((t) => t.id.startsWith('champion-'))?.drawnBy?.()
  if (champion) found.push({ id: 'champion', type: 'champion', object: champion })
  return found
}

function readCreatures(withGiants: boolean): { enemies: Cover[]; giants: Cover[] | null } {
  const { gl, scene, camera } = probe
  if (!gl || !scene || !camera) return { enemies: [], giants: null }
  const bonus = getCollisionTargets().find(isBonus)?.id
  const enemies = [...enemyRegistry].filter(([id]) => id !== bonus).map(([id, { type, object }]) => ({ id, type, object }))
  const giants = giantSubjects()
  const creatures = [...enemies, ...giants].map((s) => s.object)
  const measure = (subjects: CoverSubject[]) => measureCover(gl, scene, camera, subjects, creatures, gunMaterial())
  return { enemies: measure(enemies), giants: withGiants ? measure(giants) : null }
}

export default defineHook({
  install: () => {
    let last: ReturnType<typeof readCreatures> = { enemies: [], giants: null }
    return {
      measureCreatures: (giants) => {
        // In the frame's own task: a commit after it would already have taken out the enemies its hits killed.
        const stop = addAfterEffect(() => {
          stop()
          last = readCreatures(giants)
        })
      },
      creatureCover: () => last,
    }
  },
})
