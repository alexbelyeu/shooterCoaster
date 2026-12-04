/** The scores the variety gate compares (#1434): the title, every level and the theme options, not the results screen's two short cuts. */
export const varietyIds = (ids: readonly string[]): string[] => ids.filter((id) => !id.startsWith('results-')).sort()
