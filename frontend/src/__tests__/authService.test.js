import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  loginWithPassword,
  logout,
  getAzureAuthUrl,
  loginWithAzure,
  forgotPassword,
  resetPassword,
} from '../services/authService';

describe('loginWithPassword', () => {
  it('returns the hardcoded CEO/control-group user for admin/admin', async () => {
    const { user } = await loginWithPassword({ username: 'admin', password: 'admin' });
    expect(user.isCEO).toBe(true);
    expect(user.groups).toEqual(['Control Group']);
  });

  it('returns a generic user for any other credentials', async () => {
    const { user } = await loginWithPassword({ username: 'jdoe', password: 'whatever' });
    expect(user.username).toBe('jdoe');
    expect(user.name).toBe('Jdoe');
    expect(user.isCEO).toBe(false);
    expect(user.groups).toEqual([]);
  });
});

describe('logout', () => {
  it('clears the token from localStorage', () => {
    localStorage.setItem('token', 'abc123');
    logout();
    expect(localStorage.getItem('token')).toBeNull();
  });
});

describe('fetch-backed auth helpers', () => {
  beforeEach(() => {
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('getAzureAuthUrl returns the auth_url from the response', async () => {
    global.fetch.mockResolvedValue({ json: () => Promise.resolve({ auth_url: 'https://login.example/oauth' }) });
    const url = await getAzureAuthUrl();
    expect(url).toBe('https://login.example/oauth');
    expect(global.fetch).toHaveBeenCalledWith('/api/auth/azure-login/');
  });

  it('loginWithAzure posts the code and returns the parsed body on success', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ access: 'token123' }),
    });
    const result = await loginWithAzure('the-code');
    expect(result).toEqual({ access: 'token123' });
    const [, options] = global.fetch.mock.calls[0];
    expect(JSON.parse(options.body)).toEqual({ code: 'the-code' });
  });

  it('loginWithAzure throws the server error message on failure', async () => {
    global.fetch.mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({ error: 'User is not registered in this system.' }),
    });
    await expect(loginWithAzure('bad-code')).rejects.toThrow('User is not registered in this system.');
  });

  it('forgotPassword throws a default message when the server omits one', async () => {
    global.fetch.mockResolvedValue({ ok: false, json: () => Promise.resolve({}) });
    await expect(forgotPassword('x@example.com')).rejects.toThrow('Failed to request password reset link');
  });

  it('resetPassword resolves with the parsed body on success', async () => {
    global.fetch.mockResolvedValue({ ok: true, json: () => Promise.resolve({ status: 'ok' }) });
    const result = await resetPassword('uid1', 'tok1', 'newpass123');
    expect(result).toEqual({ status: 'ok' });
  });
});
