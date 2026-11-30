import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import axios from 'axios';
import CompareSnapshotsModal from '../components/risk/CompareSnapshotsModal';

vi.mock('axios');

const projects = [{ id: 7, code: 'P1', name: 'Alpha' }];
const dates = ['2026-01-01', '2026-03-01', '2026-06-01'];

const diff = {
  project: 'all',
  project_name: 'All Projects',
  date_a: '2026-01-01',
  date_b: '2026-06-01',
  results: [
    { project_code: 'P1', sub_risk_name: 'Grid Delay', category_name: 'C1', status: 'changed', changed_fields: ['risk_score'], old: { risk_score: '2.00' }, new: { risk_score: '4.00' } },
    { project_code: 'P2', sub_risk_name: 'Land Issue', category_name: 'C1', status: 'changed', changed_fields: ['risk_score'], old: { risk_score: '3.00' }, new: { risk_score: '1.00' } },
  ],
};

const mockApi = () => {
  axios.get.mockImplementation((url) => {
    if (url.startsWith('/api/projects/snapshot_dates/')) return Promise.resolve({ data: dates });
    if (url === '/api/projects/compare_snapshots/') return Promise.resolve({ data: diff });
    return Promise.reject(new Error(`unexpected ${url}`));
  });
};

describe('CompareSnapshotsModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApi();
  });

  it('defaults to All Projects and loads dates as soon as it opens', async () => {
    render(<CompareSnapshotsModal isOpen onClose={() => {}} projects={projects} />);
    expect(screen.getByRole('combobox').value).toBe('');
    expect(screen.getByRole('option', { name: 'All Projects (System-Wide)' })).toBeDefined();
    await waitFor(() => expect(axios.get).toHaveBeenCalledWith('/api/projects/snapshot_dates/'));
  });

  it('does not fetch dates while closed', () => {
    render(<CompareSnapshotsModal isOpen={false} onClose={() => {}} projects={projects} />);
    expect(axios.get).not.toHaveBeenCalled();
  });

  it('refetches dates scoped to the selected project', async () => {
    render(<CompareSnapshotsModal isOpen onClose={() => {}} projects={projects} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '7' } });
    await waitFor(() => expect(axios.get).toHaveBeenCalledWith('/api/projects/snapshot_dates/?project=7'));
  });

  it('preselects oldest and latest so Compare is enabled without picking dates', async () => {
    render(<CompareSnapshotsModal isOpen onClose={() => {}} projects={projects} />);
    const compare = screen.getByRole('button', { name: 'Compare' });
    await waitFor(() => expect(compare.disabled).toBe(false));
    fireEvent.click(compare);
    await waitFor(() => expect(axios.get).toHaveBeenCalledWith('/api/projects/compare_snapshots/', {
      params: { date_a: '2026-01-01', date_b: '2026-06-01' },
    }));
  });

  it('Oldest vs Latest compares system-wide and shows executive insights', async () => {
    render(<CompareSnapshotsModal isOpen onClose={() => {}} projects={projects} />);
    fireEvent.click(await screen.findByRole('button', { name: /Oldest vs Latest/ }));

    await screen.findByText('Executive Insights & Snapshot Dynamics');
    const params = axios.get.mock.calls.find(([u]) => u === '/api/projects/compare_snapshots/')[1].params;
    expect(params).toEqual({ date_a: '2026-01-01', date_b: '2026-06-01' });

    // One escalated (+2), one mitigated (-2), net shift 0
    expect(screen.getByText('2 → 4 (+2)')).toBeDefined();
    expect(screen.getByText('3 → 1 (-2)')).toBeDefined();
    expect(screen.getByText('Net Shift: 0.00')).toBeDefined();
  });

  it('hides Oldest vs Latest when fewer than two snapshots exist', async () => {
    axios.get.mockResolvedValue({ data: ['2026-01-01'] });
    render(<CompareSnapshotsModal isOpen onClose={() => {}} projects={projects} />);
    await waitFor(() => expect(axios.get).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: /Oldest vs Latest/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Compare' }).disabled).toBe(true);
  });
});
