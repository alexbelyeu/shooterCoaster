/**
 * How much bigger the menus and HUD are drawn than their design size: 1 up to a 1600x900 window, then with the window
 * (whichever of its sides is tighter), up to 2. The same sum as `--u` in `index.html`, for what is measured or placed in JS.
 */
export const uiScale = (width = innerWidth, height = innerHeight): number =>
  Math.min(2, Math.max(1, Math.min(width / 1600, height / 900)))
