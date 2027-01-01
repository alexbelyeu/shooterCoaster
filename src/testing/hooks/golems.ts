/** Lava golems fed by fire imps (#1611). */
import { e2eGolemFeeds } from '../e2eDefaults'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** Each lava golem fed by fire imps this run (#1611), its feeds by id. */
    golemFeeds: () => Record<string, number>
  }
}

export default defineHook({
  install: () => ({
    golemFeeds: () => Object.fromEntries(e2eGolemFeeds),
  }),
})
