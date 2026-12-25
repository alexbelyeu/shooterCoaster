/** A score or count with thousands separators, the same on every screen and share card. Pure, or it would keep small shared chunks from folding (vite.config.ts). */
export const fmt = /* @__PURE__ */ new Intl.NumberFormat('en-US').format
