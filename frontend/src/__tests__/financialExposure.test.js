import { describe, it, expect } from 'vitest';
import { exposureBandFor } from '../utils/financialExposure';

describe('exposureBandFor', () => {
  it('puts each boundary in the band above it', () => {
    expect(exposureBandFor(0)).toBe('< 1 Cr');
    expect(exposureBandFor(0.99)).toBe('< 1 Cr');
    expect(exposureBandFor(1)).toBe('1–5 Cr');
    expect(exposureBandFor(50)).toBe('50 Cr+');
    expect(exposureBandFor(9999)).toBe('50 Cr+');
  });
});
