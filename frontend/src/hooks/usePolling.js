import { useEffect, useRef } from "react";

const POLL_MS = 2000;

// Tick only while visible. Catch up immediately after switching apps or reconnecting.
// Each consumer guards its own in-flight request and invalidates obsolete answers.
export default function usePolling(check, enabled = true) {
  const latest = useRef(check);
  latest.current = check;
  useEffect(() => {
    if (!enabled) return;
    const tick = () => {
      if (!document.hidden && navigator.onLine !== false) latest.current();
    };
    const timer = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("online", tick);
    };
  }, [enabled]);
}
