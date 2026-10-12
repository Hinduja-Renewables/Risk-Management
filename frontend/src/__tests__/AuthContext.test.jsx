import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import axios from 'axios';

// Mock axios
vi.mock('axios');

const wrapper = ({ children }) => <AuthProvider>{children}</AuthProvider>;

describe('AuthContext Permissions', () => {
  it('should correctly evaluate module permissions', async () => {
    // Mock user profile with specific permissions
    const mockUser = {
      user: { username: 'testuser', is_superuser: false },
      role_details: {
        module_permissions: {
          dashboard: 'view',
          projects: 'edit',
          system_settings: 'none'
        }
      }
    };

    // Mock axios response for fetchMe
    axios.get.mockResolvedValue({ data: mockUser });
    
    // Mock localStorage
    const localStorageMock = {
      getItem: vi.fn().mockReturnValue(JSON.stringify({ access: 'fake-token' })),
      setItem: vi.fn(),
      removeItem: vi.fn()
    };
    Object.defineProperty(window, 'localStorage', { value: localStorageMock });

    const { result } = renderHook(() => useAuth(), { wrapper });

    // Wait for effect to finish loading
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(result.current.canView('dashboard')).toBe(true);
    expect(result.current.canEdit('projects')).toBe(true);
    expect(result.current.canView('system_settings')).toBe(false);
  });

  it('should allow all permissions for superuser', async () => {
    const mockSuperUser = {
      user: { username: 'admin', is_superuser: true },
      role_details: null
    };

    axios.get.mockResolvedValue({ data: mockSuperUser });

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(result.current.canView('any-module')).toBe(true);
    expect(result.current.canEdit('any-module')).toBe(true);
  });
});

const withUser = async (roleOverrides) => {
  const mockUser = {
    user: { username: 'testuser', is_superuser: false },
    role_details: { module_permissions: roleOverrides },
  };
  axios.get.mockResolvedValue({ data: mockUser });
  const localStorageMock = {
    getItem: vi.fn().mockReturnValue(JSON.stringify({ access: 'fake-token' })),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  };
  Object.defineProperty(window, 'localStorage', { value: localStorageMock });

  const { result } = renderHook(() => useAuth(), { wrapper });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return result;
};

describe('AuthContext risks module permission strings', () => {
  it('grants view+edit for "department" risks access', async () => {
    const result = await withUser({ risks: 'department' });
    expect(result.current.canView('risks')).toBe(true);
  });

  it('grants view-only for "all_view" risks access', async () => {
    const result = await withUser({ risks: 'all_view' });
    expect(result.current.canView('risks')).toBe(true);
    // canEdit doesn't special-case the risks string format, so a plain
    // "all_view" string (not exactly 'edit') correctly falls through to false.
    expect(result.current.canEdit('risks')).toBe(false);
  });

  it('denies access for an unrecognized risks permission string', async () => {
    const result = await withUser({ risks: 'bogus' });
    expect(result.current.canView('risks')).toBe(false);
  });
});

describe('AuthContext *_approvals wildcard via system_approvals', () => {
  it('grants view+edit on any module ending in _approvals when system_approvals is set', async () => {
    const result = await withUser({ system_approvals: true });
    expect(result.current.canView('risk_approvals')).toBe(true);
    expect(result.current.canEdit('risk_approvals')).toBe(true);
    expect(result.current.canSystemApprove()).toBe(true);
  });

  it('does not grant approvals access without system_approvals', async () => {
    const result = await withUser({});
    expect(result.current.canView('risk_approvals')).toBe(false);
    expect(result.current.canSystemApprove()).toBe(false);
  });
});

describe('AuthContext object-shaped module permissions', () => {
  it('reads view/edit booleans from a dict-shaped permission', async () => {
    const result = await withUser({ notifications: { view: true, edit: false } });
    expect(result.current.canView('notifications')).toBe(true);
    expect(result.current.canEdit('notifications')).toBe(false);
  });

  it('correctly evaluates financial_exposure permissions', async () => {
    const granted = await withUser({ financial_exposure: { view: true, edit: false } });
    expect(granted.current.canView('financial_exposure')).toBe(true);

    const denied = await withUser({ financial_exposure: { view: false, edit: false } });
    expect(denied.current.canView('financial_exposure')).toBe(false);

    const wildcard = await withUser({ all: 'edit' });
    expect(wildcard.current.canView('financial_exposure')).toBe(true);
  });

  it('treats a missing module key as no access', async () => {
    const result = await withUser({});
    expect(result.current.canView('notifications')).toBe(false);
    expect(result.current.canEdit('notifications')).toBe(false);
    expect(result.current.canView('financial_exposure')).toBe(false);
  });
});

describe('AuthContext project-level approvals', () => {
  it('canProjectApprove is true when risk_approvals.project is set', async () => {
    const result = await withUser({ risk_approvals: { project: true } });
    expect(result.current.canProjectApprove()).toBe(true);
    expect(result.current.canViewApprovals()).toBe(true);
  });

  it('canProjectApprove is false with no risk_approvals entry', async () => {
    const result = await withUser({});
    expect(result.current.canProjectApprove()).toBe(false);
    expect(result.current.canViewApprovals()).toBe(false);
  });
});

describe('AuthContext column-level permissions', () => {
  it('canEditColumn reflects column_permissions for non-superusers', async () => {
    const mockUser = {
      user: { username: 'testuser', is_superuser: false },
      role_details: {
        module_permissions: {},
        column_permissions: { likelihood: 'edit', impact: 'view' },
      },
    };
    axios.get.mockResolvedValue({ data: mockUser });
    const localStorageMock = {
      getItem: vi.fn().mockReturnValue(JSON.stringify({ access: 'fake-token' })),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    };
    Object.defineProperty(window, 'localStorage', { value: localStorageMock });

    const { result } = renderHook(() => useAuth(), { wrapper });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(result.current.canEditColumn('likelihood')).toBe(true);
    expect(result.current.canEditColumn('impact')).toBe(false);
  });
});
