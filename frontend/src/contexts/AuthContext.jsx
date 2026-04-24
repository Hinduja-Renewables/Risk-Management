import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { loginWithPassword, logout as logoutApi } from '../services/authService';

const AUTH_KEY = 'risk.session.user';
const AuthContext = createContext(null);

const readSession = () => {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_error) {
    return null;
  }
};

const writeSession = (user) => {
  if (!user) {
    localStorage.removeItem(AUTH_KEY);
    return;
  }
  localStorage.setItem(AUTH_KEY, JSON.stringify(user));
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(readSession);

  const login = useCallback(async (credentials) => {
    const response = await loginWithPassword(credentials);
    setUser(response.user);
    writeSession(response.user);
    return response;
  }, []);

  const logout = useCallback(() => {
    logoutApi();
    setUser(null);
    writeSession(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      login,
      logout,
    }),
    [user, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

export { AuthContext };
