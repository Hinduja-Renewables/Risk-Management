import { describe, it, expect } from 'vitest';
import { formatCurrency, formatDate, formatDateTime, titleCase } from '../utils/formatters';

describe('formatCurrency', () => {
  it('formats a positive number as INR with no decimals', () => {
    expect(formatCurrency(150000)).toBe('₹1,50,000');
  });

  it('treats null/undefined/empty as zero', () => {
    expect(formatCurrency(null)).toBe('₹0');
    expect(formatCurrency(undefined)).toBe('₹0');
    expect(formatCurrency('')).toBe('₹0');
  });

  it('coerces numeric strings', () => {
    expect(formatCurrency('2500')).toBe('₹2,500');
  });

  it('formats negative numbers', () => {
    expect(formatCurrency(-500)).toBe('-₹500');
  });
});

describe('formatDate', () => {
  it('formats an ISO date string as DD MMM YYYY', () => {
    expect(formatDate('2026-03-05')).toBe('05 Mar 2026');
  });

  it('returns the raw value unchanged when it cannot be parsed', () => {
    expect(formatDate('not-a-date')).toBe('not-a-date');
  });

  it('formats null as the epoch date (new Date(null) is a valid date, not NaN)', () => {
    expect(formatDate(null)).toBe('01 Jan 1970');
  });
});

describe('formatDateTime', () => {
  it('formats a valid ISO datetime string', () => {
    const result = formatDateTime('2026-03-05T14:30:00Z');
    expect(result).toMatch(/2026/);
    expect(result).toMatch(/Mar/);
  });

  it('returns the raw value unchanged when it cannot be parsed', () => {
    expect(formatDateTime('garbage')).toBe('garbage');
  });
});

describe('titleCase', () => {
  it('title-cases a lowercase sentence', () => {
    expect(titleCase('financial impact')).toBe('Financial Impact');
  });

  it('title-cases an all-caps string', () => {
    expect(titleCase('RISK OWNER')).toBe('Risk Owner');
  });

  it('collapses repeated whitespace-separated words', () => {
    expect(titleCase('multiple   spaces here')).toBe('Multiple Spaces Here');
  });

  it('defaults to empty string when called with no argument', () => {
    expect(titleCase()).toBe('');
  });

  it('handles a single word', () => {
    expect(titleCase('mitigation')).toBe('Mitigation');
  });
});
