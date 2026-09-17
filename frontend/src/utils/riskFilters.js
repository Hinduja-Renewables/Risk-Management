// Multi-select filters for the project risk sheet. An empty array means that
// facet is off, so every facet is an AND of an OR.
export const matchesRiskFilters = (row, { intensity = [], score = [], dept = [], category = [] }) =>
  (intensity.length === 0 || intensity.includes(row.intensity))
  && (score.length === 0 || score.includes(Number(row.score).toFixed(1)))
  && (dept.length === 0 || dept.includes(row.owner))
  && (category.length === 0 || category.includes(row.category));
