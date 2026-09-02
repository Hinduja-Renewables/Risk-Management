import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';

const UI_STATE_KEY = 'enfa.ui.preferences';
// These pages have a fixed, branded look and must never flip to dark mode,
// regardless of the signed-in app's theme preference.
const ALWAYS_LIGHT_ROUTES = ['/login', '/forgot-password', '/reset-password'];
const UiContext = createContext(null);

const readUiState = () => {
  try {
    const raw = localStorage.getItem(UI_STATE_KEY);
    if (!raw) {
      return { sidebarCollapsed: true, darkMode: true };
    }

    const parsed = JSON.parse(raw);
    return {
      sidebarCollapsed: true,
      darkMode: parsed.darkMode === undefined ? true : Boolean(parsed.darkMode),
    };
  } catch (_error) {
    return { sidebarCollapsed: true, darkMode: true };
  }
};

export const UiProvider = ({ children }) => {
  const [uiState, setUiState] = useState(readUiState);
  const { pathname } = useLocation();
  const forceLight = ALWAYS_LIGHT_ROUTES.includes(pathname);

  useEffect(() => {
    localStorage.setItem(UI_STATE_KEY, JSON.stringify(uiState));
  }, [uiState]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', uiState.darkMode && !forceLight);
  }, [uiState.darkMode, forceLight]);

  const value = useMemo(
    () => ({
      sidebarCollapsed: uiState.sidebarCollapsed,
      darkMode: uiState.darkMode,
      toggleSidebar: () => setUiState((prev) => ({ ...prev, sidebarCollapsed: !prev.sidebarCollapsed })),
      toggleDarkMode: () => setUiState((prev) => ({ ...prev, darkMode: !prev.darkMode })),
    }),
    [uiState],
  );

  return <UiContext.Provider value={value}>{children}</UiContext.Provider>;
};

export const useUi = () => {
  const context = useContext(UiContext);

  if (!context) {
    throw new Error('useUi must be used inside UiProvider');
  }

  return context;
};
