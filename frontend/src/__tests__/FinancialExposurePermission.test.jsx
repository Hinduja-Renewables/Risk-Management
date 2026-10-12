import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import axios from 'axios';
import FinancialExposurePage from '../pages/FinancialExposurePage';
import AdminRoles from '../pages/admin/AdminRoles';
import { AuthProvider } from '../contexts/AuthContext';
import { ToastProvider } from '../contexts/ToastContext';
import { UiProvider } from '../contexts/UiContext';
import { RealtimeProvider } from '../contexts/RealtimeContext';

vi.mock('axios');

global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const renderWithProviders = (ui, userProfile) => {
  axios.get.mockImplementation((url) => {
    if (url === '/api/profiles/me/') {
      return Promise.resolve({ data: userProfile });
    }
    if (url === '/api/roles/') {
      return Promise.resolve({
        data: [
          {
            id: 1,
            name: 'Risk Officer',
            permissions: {
              financial_exposure: { view: true, edit: false },
            },
          },
        ],
      });
    }
    if (url === '/api/risks/' || url === '/api/projects/') {
      return Promise.resolve({ data: [] });
    }
    return Promise.resolve({ data: [] });
  });

  return render(
    <BrowserRouter>
      <UiProvider>
        <AuthProvider>
          <ToastProvider>
            <RealtimeProvider>
              {ui}
            </RealtimeProvider>
          </ToastProvider>
        </AuthProvider>
      </UiProvider>
    </BrowserRouter>
  );
};

describe('Financial Exposure Permission Wiring', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders Access Denied on FinancialExposurePage when user has no financial_exposure permission', async () => {
    const userWithoutPerm = {
      user: { username: 'testuser', is_superuser: false },
      role_details: {
        module_permissions: {
          financial_exposure: { view: false, edit: false },
        },
      },
    };

    renderWithProviders(<FinancialExposurePage />, userWithoutPerm);

    await waitFor(() => {
      expect(screen.getByText('Access Denied')).toBeDefined();
    });

    expect(screen.getByText(/You do not have the required permissions to view Financial Exposure/i)).toBeDefined();
    // Verify no risk or project data calls were made
    expect(axios.get).not.toHaveBeenCalledWith('/api/risks/');
    expect(axios.get).not.toHaveBeenCalledWith('/api/projects/');
  });

  it('renders Financial Exposure page content when user has financial_exposure view permission', async () => {
    const userWithPerm = {
      user: { username: 'testuser', is_superuser: false },
      role_details: {
        module_permissions: {
          financial_exposure: { view: true, edit: false },
        },
      },
    };

    renderWithProviders(<FinancialExposurePage />, userWithPerm);

    await waitFor(() => {
      expect(screen.getByText('Total exposure')).toBeDefined();
    });

    expect(axios.get).toHaveBeenCalledWith('/api/risks/');
    expect(axios.get).toHaveBeenCalledWith('/api/projects/');
  });

  it('displays Financial Exposure in the AdminRoles permissions matrix', async () => {
    const adminUser = {
      user: { username: 'admin', is_superuser: true },
      role_details: {
        module_permissions: { all: 'edit' },
      },
    };

    renderWithProviders(<AdminRoles />, adminUser);

    await waitFor(() => {
      expect(screen.getByText('Risk Officer')).toBeDefined();
    });

    // Verify Financial Exposure is rendered in the permissions matrix badge column
    expect(screen.getByText('Financial Exposure')).toBeDefined();
  });
});
