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
