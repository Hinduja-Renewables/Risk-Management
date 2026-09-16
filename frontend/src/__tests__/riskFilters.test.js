import { describe, it, expect } from 'vitest';
import { matchesRiskFilters } from '../utils/riskFilters';

const row = { intensity: 'High', score: 2.95, owner: 'Finance', category: 'Regulatory' };

describe('matchesRiskFilters', () => {
  it('passes everything when no facet is set', () => {
    expect(matchesRiskFilters(row, {})).toBe(true);
  });

  it('ORs within a facet and ANDs across facets', () => {
    expect(matchesRiskFilters(row, { intensity: ['Critical', 'High'] })).toBe(true);
    expect(matchesRiskFilters(row, { intensity: ['Critical'] })).toBe(false);
    expect(matchesRiskFilters(row, { intensity: ['High'], owner: [], dept: ['Legal'] })).toBe(false);
    expect(matchesRiskFilters(row, { intensity: ['High'], dept: ['Finance'], category: ['Regulatory'] })).toBe(true);
  });

  it('matches scores on the same 1-decimal label the options are built from', () => {
    expect(matchesRiskFilters(row, { score: ['3.0'] })).toBe(true);
    expect(matchesRiskFilters(row, { score: ['2.9'] })).toBe(false);
  });
});
