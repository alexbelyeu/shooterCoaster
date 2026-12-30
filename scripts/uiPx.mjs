/**
 * PostCSS plugin (#3101): every `px` length in a stylesheet grows with the window as rem does, by `--u` (`index.html`),
 * which is 1px up to a 1600x900 window. `calc(var(--u)*14)` for `14px`. Media queries keep their px, and so does a length
 * written `PX`: one inside an SVG, whose viewBox already scales it.
 */
const KEPT = /url\((?:"[^"]*"|'[^']*'|[^)]*)\)|"[^"]*"|'[^']*'/
const LENGTH = /(?<![\w.#-])(-?(?:\d+\.?\d*|\.\d+))px\b/
const TOKENS = new RegExp(`${KEPT.source}|${LENGTH.source}`, 'g')

export const scalePx = (value) =>
  value.replace(TOKENS, (text, n) => (n === undefined || Number(n) === 0 ? text : `calc(var(--u)*${n})`))

export const uiPx = () => ({
  postcssPlugin: 'ui-px',
  Once(root) {
    root.walkDecls((decl) => {
      if (decl.value.includes('px')) decl.value = scalePx(decl.value)
    })
  },
})
