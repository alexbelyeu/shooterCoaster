/** Level 6's catch (`biomes/gym/TheCatch.tsx`). */
import { e2eCatch } from '../e2eState'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** Level 6's catch (#1393): when the climber fell and was caught (the level timer's seconds, as `sight().levelTime`) and its stage; null off level 6. */
    theCatch: () => typeof e2eCatch | null
  }
}

export default defineHook({
  install: () => ({
    theCatch: () => (e2eCatch.mounted ? { ...e2eCatch } : null),
  }),
})
