/** Disposes what `owned` holds, walking arrays and plain records at any depth: numbers, canvases and meshes in them are passed over. */
export function disposeAll(owned: unknown): void {
  if (!owned || typeof owned !== 'object') return
  if ('dispose' in owned) (owned as { dispose(): void }).dispose()
  else if (Array.isArray(owned) || owned.constructor === Object) Object.values(owned).forEach(disposeAll)
}
