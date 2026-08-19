import React from "react";
import {
  clearStoredSession,
  getStoredSession,
  loginWithUsernamePassword,
} from "../services/authService";
import type { AuthSession, AuthUser, LoginPayload } from "../types/auth";

type AuthContextValue = {
  isLoading: boolean;
  isAuthenticated: boolean;
  token: string | null;
  user: AuthUser | null;
  login: (payload: LoginPayload) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = React.createContext<AuthContextValue | undefined>(
  undefined,
);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isLoading, setIsLoading] = React.useState(true);
  const [session, setSession] = React.useState<AuthSession | null>(null);

  React.useEffect(() => {
    const bootstrap = async () => {
      const stored = await getStoredSession();
      setSession(stored);
      setIsLoading(false);
    };

    void bootstrap();
  }, []);

  const login = React.useCallback(async (payload: LoginPayload) => {
    const nextSession = await loginWithUsernamePassword(payload);
    setSession(nextSession);
  }, []);

  const logout = React.useCallback(async () => {
    await clearStoredSession();
    setSession(null);
  }, []);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      isLoading,
      isAuthenticated: Boolean(session?.token),
      token: session?.token ?? null,
      user: session?.user ?? null,
      login,
      logout,
    }),
    [isLoading, login, logout, session],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = React.useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth harus dipakai di dalam AuthProvider");
  }

  return context;
}
