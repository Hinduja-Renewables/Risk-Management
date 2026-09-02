import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const UI_STATE_KEY = 'enfa.ui.preferences';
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

  useEffect(() => {
    localStorage.setItem(UI_STATE_KEY, JSON.stringify(uiState));
  }, [uiState]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', uiState.darkMode);
  }, [uiState.darkMode]);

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
