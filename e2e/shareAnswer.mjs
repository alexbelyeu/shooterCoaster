// What a share menu copy answered its click, read off the page (the smoke's results and world share checks).

/** Watches the share menu for share item `target`'s answer to its next click, from before the click (#464): the share
 *  anchor's `data-answer` (`<target> copied|failed <n>`), which stays after the plate's 2 s "Copied!", and the plate's
 *  label in that same commit (#2055: a slow runner's look for the 2 s label missed it while the copy had worked).
 *  The returned wait gives `{ ok, label }`, or null when the click got no answer in `timeout` ms. The time is up on the
 *  runner's clock, not the page's, so it then asks the page once more, which a page too busy to answer does as soon as it
 *  is free: a copy that worked behind a block longer than `timeout` read as "no answer" (#1203, nightly of 21 Dec). */
export async function watchAnswer(page, target) {
  await page.evaluate((t) => {
    const anchor = document.querySelector('.share-anchor')
    const answers = (window.__SC_SHARE_ANSWER__ ??= {})
    answers[t] = null
    if (!anchor) return
    const before = anchor.dataset.answer
    const observer = new MutationObserver(() => {
      const a = anchor.dataset.answer
      if (a === before || !a?.startsWith(`${t} `)) return
      answers[t] = { ok: a.split(' ')[1] === 'copied', label: document.querySelector(`.share-menu [data-target="${t}"]`)?.textContent ?? null }
      observer.disconnect()
    })
    observer.observe(anchor, { attributes: true, attributeFilter: ['data-answer'] })
  }, target)
  const answered = (t) => window.__SC_SHARE_ANSWER__[t]
  return (timeout) =>
    page.waitForFunction(answered, target, { timeout, polling: 100 }).then((h) => h.jsonValue(), () => page.evaluate(answered, target))
}

/** Which half of a watched copy went wrong (#2055): no answer, a failed copy, a plate not reading "Copied!", or (with
 *  `want`) the clipboard. */
export function copyProblems(label, answer, timeout, clip, want) {
  const clipboard = want === undefined ? '' : ` (clipboard ${clip === want ? 'right' : JSON.stringify(clip)})`
  if (!answer) return [`${label}: the click got no answer in ${timeout / 1000} s${clipboard}`]
  if (!answer.ok) return [`${label}: the copy failed, its plate read ${JSON.stringify(answer.label)}${clipboard}`]
  if (answer.label !== 'Copied!') return [`${label}: copied, but its plate read ${JSON.stringify(answer.label)}, not "Copied!"`]
  if (want !== undefined && clip !== want) return [`${label}: clipboard ${JSON.stringify(clip)}, expected ${JSON.stringify(want)}`]
  return []
}
