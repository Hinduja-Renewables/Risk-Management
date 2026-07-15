import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import RiskDashboard from '../pages/RiskDashboard';
import axios from 'axios';

vi.mock('axios');

const mockDashboardData = {
  portfolio_summary: [
    { id: 1, name: 'Project Alpha', stage: 'Pipeline', avg_score: 3.6, rating: 'Critical', critical_count: 1, high_count: 2, med_count: 5, low_count: 3 }
  ],
  category_intensity: [
    { name: 'Strategic Risk', avg_score: 2.5, intensity: 'Medium', exposed_projects: 3 }
  ],
  project_capacities: [
    { name: 'Project Alpha', capacity: 150 }
  ],
  project_stages: [],
  department_stats: [],
  all_risks: [],
  heatmap_data: [],
  risk_distribution: [],
  portfolio_trend: [],
  category_historical: [],
  department_historical: [],
  active_users_count: 0,
  total_risks_count: 0,
};

describe('RiskDashboard Component', () => {
  it('renders dashboard data correctly', async () => {
    axios.get.mockResolvedValue({ data: mockDashboardData });

    render(
      <BrowserRouter>
        <RiskDashboard />
      </BrowserRouter>
    );

    // Check loading state (optional, depends on implementation)
    // expect(screen.getByText(/Loading/i)).toBeDefined();

    await waitFor(() => {
      expect(screen.getByText('Dashboard')).toBeDefined();
    });

    expect(screen.getByText('Project Alpha')).toBeDefined();
    expect(screen.getAllByText('3.6')[0]).toBeDefined();
    expect(screen.getByText('Strategic Risk')).toBeDefined();
  });

  it('renders error state on API failure', async () => {
    axios.get.mockRejectedValue(new Error('API Error'));

    render(
      <BrowserRouter>
        <RiskDashboard />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Analytics Unavailable/i)).toBeDefined();
    });
  });
});
