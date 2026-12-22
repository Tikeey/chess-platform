import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { api, timedApi } from "../api/client.js";
import usePolling from "../hooks/usePolling.js";
import i18n, { changeLanguage } from "../i18n";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { t } = useTranslation();
  const [sessionError, setSessionError] = useState(false);
  // undefined = still loading, null = anonymous, object = logged-in user.
  const [user, setUser] = useState(undefined);
  // A new session gets an independent queue, even on a second login to the same account.
  const languageQueue = useRef(Promise.resolve());
  const languageTurn = useRef(0);
  const savingLanguage = useRef(false);
  const resetLanguageQueue = useCallback(() => {
    savingLanguage.current = false;
    languageTurn.current++;
    languageQueue.current = Promise.resolve();
  }, []);

  const applyUser = useCallback((next) => {
    resetLanguageQueue();
    setUser(next);
    if (next?.language && next.language !== i18n.resolvedLanguage) {
      changeLanguage(next.language);
    }
  }, [resetLanguageQueue]);

  useEffect(() => {
    let active = true;
    timedApi("/auth/me/")
      .then((data) => active && applyUser(data.user))
      .catch(() => active && setSessionError(true));
    return () => { active = false; };
  }, [applyUser]);

  // Never replace newer local changes with a late profile response.
  const reading = useRef(false);
  const currentUser = useRef(user);
  currentUser.current = user;
  usePolling(async () => {
    if (!user || reading.current || savingLanguage.current) return;
    const turn = languageTurn.current;
    reading.current = true;
    try {
      const { user: next } = await timedApi("/auth/me/");
      if (currentUser.current !== user || turn !== languageTurn.current) return;
      if (next?.id !== user.id) {
        applyUser(null);
      } else if (JSON.stringify(next) !== JSON.stringify(user)) {
        setUser((previous) => previous === user ? next : previous);
        if (next.language !== user.language) await changeLanguage(next.language);
      }
    } catch {
      // Preserve the current session on transient errors. The next tick retries GET.
    } finally {
      reading.current = false;
    }
  }, Boolean(user));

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
    resetLanguageQueue();
    await api("/auth/logout/", { method: "POST" });
    applyUser(null);
  }, [applyUser, resetLanguageQueue]);

  // Switches the UI language and, for a logged-in user, saves it to the profile. Quick
  // choices are saved one after another, so the last one wins on the server and on screen.
  const setLanguage = useCallback(
    (code) => {
      const turn = ++languageTurn.current;
      savingLanguage.current = true;
      const run = languageQueue.current.then(async () => {
        if (languageTurn.current !== turn) return;
        if (user) {
          try {
            await timedApi("/auth/me/", {
              method: "PATCH",
              headers: { "X-Expected-User": String(user.id) },
              body: { language: code },
            });
          } catch (error) {
            if (languageTurn.current === turn) throw error;
            return;
          }
          if (languageTurn.current !== turn) return;
          setUser((current) => current?.id === user.id ? { ...current, language: code } : current);
        }
        await changeLanguage(code);
      });
      languageQueue.current = run.catch(() => {});
      return run.finally(() => {
        if (languageTurn.current === turn) savingLanguage.current = false;
      });
    },
    [user],
  );

  // Every move returns the current rating, level and onboarding status; keep them in sync.
  const updateProgress = useCallback((progress) => {
    setUser((current) => (current ? { ...current, ...progress } : current));
  }, []);

  // Placement responses may predate a language or plan change.
  const updatePlacement = useCallback(({ id, onboarding, rating, level }) => {
    setUser((current) => current?.id === id ? { ...current, onboarding, rating, level } : current);
  }, []);

  const updateUser = useCallback((next) => setUser(next), []);

  const value = useMemo(
    () => ({ user, loading: user === undefined, login, register, logout, setLanguage, updateProgress, updatePlacement, updateUser }),
    [user, login, register, logout, setLanguage, updateProgress, updatePlacement, updateUser],
  );

  if (sessionError) {
    return (
      <main className="card">
        <p role="alert">{t("errors.network")}</p>
        <button className="button" onClick={() => window.location.reload()}>{t("common.retry")}</button>
      </main>
    );
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}
