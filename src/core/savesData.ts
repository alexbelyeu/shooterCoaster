/** Whether the player asked the browser to spare their data: nothing is fetched before it is needed. */
export const savesData = (): boolean => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true
