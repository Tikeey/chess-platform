import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { api } from "../api/client.js";
import i18n, { changeLanguage } from "../i18n";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // undefined = still loading, null = anonymous, object = logged-in user.
  const [user, setUser] = useState(undefined);

  const applyUser = useCallback((next) => {
    setUser(next);
    if (next?.language && next.language !== i18n.resolvedLanguage) {
      changeLanguage(next.language);
    }
  }, []);

  useEffect(() => {
    api("/auth/me/")
      .then((data) => applyUser(data.user))
      .catch(() => setUser(null));
  }, [applyUser]);

  const login = useCallback(
    async (identifier, password) => {
      const data = await api("/auth/login/", {
        method: "POST",
        body: { login: identifier, password },
      });
      applyUser(data.user);
      return data.user;
    },
    [applyUser],
  );

  const register = useCallback(
    async (payload) => {
      const data = await api("/auth/register/", { method: "POST", body: payload });
      applyUser(data.user);
      return data.user;
    },
    [applyUser],
  );

  const logout = useCallback(async () => {
    await api("/auth/logout/", { method: "POST" });
    setUser(null);
  }, []);

  // Switches the UI language and, for a logged-in user, saves it to the profile.
  const setLanguage = useCallback(
    async (code) => {
      await changeLanguage(code);
      if (!user) return;
      try {
        const data = await api("/auth/me/", { method: "PATCH", body: { language: code } });
        setUser(data.user);
      } catch {
        // The UI already switched; the profile will catch up next time.
      }
    },
    [user],
  );

  // Every move returns the current rating, level and onboarding status; keep them in sync.
  const updateProgress = useCallback((progress) => {
    setUser((current) => (current ? { ...current, ...progress } : current));
  }, []);

  // A page that got a fresh user object from the API (e.g. after onboarding).
  const updateUser = useCallback((next) => setUser(next), []);

  const value = useMemo(
    () => ({ user, loading: user === undefined, login, register, logout, setLanguage, updateProgress, updateUser }),
    [user, login, register, logout, setLanguage, updateProgress, updateUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}
