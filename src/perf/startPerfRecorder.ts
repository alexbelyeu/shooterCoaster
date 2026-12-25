/** What `main.tsx` loads under `?perf=1`: importing `perfRecorder.ts` itself would have the build keep an object of all its exports. */
export { startPerfRecorder } from './perfRecorder'
