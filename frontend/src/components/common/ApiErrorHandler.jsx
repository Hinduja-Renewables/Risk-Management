import { useEffect, useRef } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';

// Exported separately from the component so it can be unit-tested without
// going through axios's real interceptor plumbing (which vi.mock('axios')
// replaces with no-ops -- there's nothing to meaningfully exercise there).
export const createResponseErrorHandler = ({ pushToast, logout, navigate, isAuthenticated, refreshPromiseRef }) => {
  return async (error) => {
    const { response, config } = error;

    if (!response) {
      pushToast({
        type: 'error',
        title: 'Connection problem',
        message: "Couldn't reach the server. Check your connection and try again.",
      });
      return Promise.reject(error);
    }

    const url = config?.url || '';
    const isAuthEndpoint = url.includes('/api/auth/login/') || url.includes('/api/auth/refresh/') || url.includes('/api/auth/logout/');

    if (response.status === 401 && isAuthenticated && config && !config._retriedAfterRefresh && !isAuthEndpoint) {
      config._retriedAfterRefresh = true;
      try {
        if (!refreshPromiseRef.current) {
          refreshPromiseRef.current = axios.post('/api/auth/refresh/').finally(() => {
            refreshPromiseRef.current = null;
          });
        }
        await refreshPromiseRef.current;
        return axios(config);
      } catch (refreshErr) {
        await logout();
        pushToast({
          type: 'error',
          title: 'Session expired',
          message: 'Please log in again to continue.',
        });
        navigate('/login');
        return Promise.reject(error);
      }
    }

    return Promise.reject(error);
  };
};

// No UI of its own -- registers a global axios response interceptor so two
// classes of error that previously failed silently (or just left the app in a
// broken-looking state) get handled consistently everywhere:
//
// 1. Access-token expiry (401): the access-token cookie is only 1 day and
//    nothing was calling the refresh endpoint, so a session just silently died
//    -- every subsequent API call 401'd with no explanation. Now it tries a
//    silent refresh once; if that succeeds the original request quietly
//    retries. If the refresh token is *also* expired/blacklisted, the user is
//    logged out and told clearly, instead of the app just looking broken.
// 2. Network failures (no response at all -- server unreachable, CORS, a
//    dropped connection): a clear "can't reach the server" toast instead of
//    whatever ad hoc (or missing) handling the calling component had.
const ApiErrorHandler = () => {
  const { logout, isAuthenticated } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  // De-dupes concurrent 401s: if five requests fail at once, only one refresh
  // call goes out and everyone waits on the same promise.
  const refreshPromiseRef = useRef(null);

  useEffect(() => {
    const handler = createResponseErrorHandler({ pushToast, logout, navigate, isAuthenticated, refreshPromiseRef });
    const interceptorId = axios.interceptors.response.use((response) => response, handler);
    return () => axios.interceptors.response.eject(interceptorId);
  }, [logout, navigate, pushToast, isAuthenticated]);

  return null;
};

export default ApiErrorHandler;
