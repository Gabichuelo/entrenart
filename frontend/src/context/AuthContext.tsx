import * as React from 'react';
import {
  apiClient,
  getStoredTokens,
  getStoredUser,
  isDemoModeActive,
  subscribeDemoMode,
} from '@/lib/api';
import type { User } from '@/types/erp';

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isDemoMode: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<User | null>(() => getStoredUser());
  const [isLoading, setIsLoading] = React.useState<boolean>(() => Boolean(getStoredTokens().accessToken));
  const [isDemoMode, setIsDemoMode] = React.useState<boolean>(() => isDemoModeActive());

  React.useEffect(() => {
    const unsubscribe = subscribeDemoMode(setIsDemoMode);
    return unsubscribe;
  }, []);

  React.useEffect(() => {
    let mounted = true;
    const { accessToken } = getStoredTokens();
    if (!accessToken) {
      setIsLoading(false);
      return;
    }

    apiClient
      .getMe()
      .then((me) => {
        if (!mounted) return;
        setUser(me);
        setIsDemoMode(isDemoModeActive());
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const login = React.useCallback(async (email: string, password: string) => {
    const { auth, demoMode } = await apiClient.login(email, password);
    setUser(auth.user);
    setIsDemoMode(demoMode);
    return auth.user;
  }, []);

  const logout = React.useCallback(async () => {
    await apiClient.logout();
    setUser(null);
    setIsDemoMode(false);
  }, []);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      isDemoMode,
      login,
      logout,
    }),
    [user, isLoading, isDemoMode, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe utilizarse dentro de AuthProvider');
  }
  return ctx;
}
