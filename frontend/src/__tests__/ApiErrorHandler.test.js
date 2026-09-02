import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';
import { createResponseErrorHandler } from '../components/common/ApiErrorHandler';

// Explicit factory mock (rather than the bare `vi.mock('axios')` automock):
// axios's default export is itself callable (`axios(config)`), and automocking
// doesn't reliably give that callable the full vi.fn() mock API (mockResolvedValue
// etc.) -- only its object properties (get/post/...) get that treatment. A factory
// makes `axios` a real vi.fn() so `axios(config)` retry calls are assertable too.
vi.mock('axios', () => {
  const mockAxios = vi.fn();
  mockAxios.get = vi.fn();
  mockAxios.post = vi.fn();
  mockAxios.defaults = {};
  mockAxios.interceptors = { response: { use: vi.fn(), eject: vi.fn() }, request: { use: vi.fn(), eject: vi.fn() } };
  return { default: mockAxios };
});

describe('createResponseErrorHandler', () => {
  let pushToast, logout, navigate, refreshPromiseRef;

  beforeEach(() => {
    pushToast = vi.fn();
    logout = vi.fn().mockResolvedValue();
    navigate = vi.fn();
    refreshPromiseRef = { current: null };
    axios.mockReset();
    axios.post.mockReset();
  });

  const makeHandler = (isAuthenticated = true) =>
    createResponseErrorHandler({ pushToast, logout, navigate, isAuthenticated, refreshPromiseRef });

  it('shows a connection-problem toast when there is no response at all (network failure)', async () => {
    const handler = makeHandler();
    await expect(handler({ response: undefined, config: {} })).rejects.toBeDefined();
    expect(pushToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'error', title: 'Connection problem' }));
  });

  it('silently refreshes and retries the original request on a 401 while authenticated', async () => {
    axios.post.mockResolvedValue({ data: { access: 'new-token' } });
    axios.mockResolvedValue({ data: 'retried-ok' });

    const handler = makeHandler(true);
    const config = { url: '/api/risks/', _retriedAfterRefresh: false };
    const result = await handler({ response: { status: 401 }, config });

    expect(axios.post).toHaveBeenCalledWith('/api/auth/refresh/');
    expect(axios).toHaveBeenCalledWith(config);
    expect(result).toEqual({ data: 'retried-ok' });
    expect(logout).not.toHaveBeenCalled();
  });

  it('logs out and redirects to login when the refresh itself fails', async () => {
    axios.post.mockRejectedValue(new Error('refresh token expired'));

    const handler = makeHandler(true);
    const config = { url: '/api/risks/', _retriedAfterRefresh: false };
    await expect(handler({ response: { status: 401 }, config })).rejects.toBeDefined();

    expect(logout).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('/login');
    expect(pushToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'error', title: 'Session expired' }));
  });

  it('does not attempt a refresh for a 401 on the login endpoint itself', async () => {
    const handler = makeHandler(true);
    const config = { url: '/api/auth/login/', _retriedAfterRefresh: false };
    await expect(handler({ response: { status: 401 }, config })).rejects.toBeDefined();

    expect(axios.post).not.toHaveBeenCalled();
    expect(logout).not.toHaveBeenCalled();
  });

  it('does not attempt a refresh for a 401 when not authenticated (expected pre-login 401s)', async () => {
    const handler = makeHandler(false);
    const config = { url: '/api/profiles/me/', _retriedAfterRefresh: false };
    await expect(handler({ response: { status: 401 }, config })).rejects.toBeDefined();

    expect(axios.post).not.toHaveBeenCalled();
  });

  it('does not retry a request twice (avoids an infinite loop if the retried request 401s again)', async () => {
    const handler = makeHandler(true);
    const config = { url: '/api/risks/', _retriedAfterRefresh: true };
    await expect(handler({ response: { status: 401 }, config })).rejects.toBeDefined();

    expect(axios.post).not.toHaveBeenCalled();
  });

  it('de-dupes concurrent 401s into a single refresh call', async () => {
    let resolveRefresh;
    axios.post.mockReturnValue(new Promise((resolve) => { resolveRefresh = resolve; }));
    axios.mockResolvedValue({ data: 'ok' });

    const handler = makeHandler(true);
    const configA = { url: '/api/risks/', _retriedAfterRefresh: false };
    const configB = { url: '/api/projects/', _retriedAfterRefresh: false };

    const p1 = handler({ response: { status: 401 }, config: configA });
    const p2 = handler({ response: { status: 401 }, config: configB });

    expect(axios.post).toHaveBeenCalledTimes(1); // second call reused the in-flight promise

    resolveRefresh({ data: { access: 'tok' } });
    await Promise.all([p1, p2]);
  });
});
