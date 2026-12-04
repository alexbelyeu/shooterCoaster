/**
 * Page navigation that survives a dropped connection (#1483). The 3 Dec deploy check failed its `level` check on one
 * `page.goto: net::ERR_CONNECTION_RESET` from the runner to scoaster.com, between a `title` and a `phone` check that
 * loaded the same page fine (the 23 Nov nightly lost its steps to the same error, #707). A connection dropped before
 * any response says nothing about the deployment, so the navigation is tried again, at most `attempts` times, and
 * only for those errors: an HTTP error status, a timeout or a page that throws still fails at once, and a site that
 * keeps dropping connections still fails after the last attempt. Each retry is logged.
 *
 * `onRetry()` runs before each retry: callers clear the errors their listeners recorded for the failed attempt (its
 * `requestfailed`), so a navigation that went through on the retry doesn't fail the check anyway.
 */

/** Chromium's errors for a connection that dropped before the page's response arrived. */
const DROPPED = /net::ERR_(CONNECTION_(RESET|CLOSED|ABORTED)|EMPTY_RESPONSE|NETWORK_CHANGED)\b/

export const isDroppedConnection = (message) => DROPPED.test(String(message))

export async function gotoPage(page, url, options, { attempts = 3, waitMs = 2000, onRetry = () => {}, log = console.log } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await page.goto(url, options)
    } catch (e) {
      const message = String(e?.message ?? e).split('\n')[0]
      if (attempt >= attempts || !isDroppedConnection(message)) throw e
      log(`goto ${url}: ${message.match(DROPPED)[0]}, retrying (${attempt}/${attempts - 1})`)
      onRetry()
      await new Promise((resolve) => setTimeout(resolve, waitMs))
    }
  }
}
