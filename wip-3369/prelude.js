window.__SC_TWEAK = (L) => {
  const id = window.__LEVEL
  const h = {
    look: (type, formation, spread, count, ahead, side, up) => ({ type, count, formation, formationSpread: spread, formationOrigin: { ahead, side, up, onLook: true } }),
    rail: (type, formation, spread, count, ahead, side, up) => ({ type, count, formation, formationSpread: spread, formationOrigin: { ahead, side, up } }),
  }
  for (const l of L) {
    if (l.id !== id) continue
    const e = l.enemies
    // at([s..], wave): append; set(i, patch): edit wave i of the list as printed; cut(i, n)
    h.at = (secs, w) => { for (const s of [].concat(secs)) e.push({ ...w, spawnDelay: s, ...(w.type === 'bat' && s >= 9 ? { echo: true } : {}) }) }
    h.cut = (i, n = 1) => { e[i].count -= n; if (e[i].count <= 0) throw new Error('cut to none: ' + i) }
    h.set = (i, p) => Object.assign(e[i], p)
    h.drop = (is) => { for (const i of is.sort((a, b) => b - a)) e.splice(i, 1) }
    window.__EDIT(l, e, h)
    window.__W = e.map((w) => ({ ...w }))
  }
}
