import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";

import { timedApi } from "../api/client.js";
import useDisclosure from "../hooks/useDisclosure.js";
import "./notifications.css";

export default function Notifications({ userId }) {
  const { t, i18n } = useTranslation();
  const { open, toggle, close, buttonRef, panelRef } = useDisclosure();
  const navigate = useNavigate();
  const location = useLocation();
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const turn = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++turn.current;
    try {
      const result = await timedApi("/notifications/");
      if (id !== turn.current) return;
      if (result.user_id !== userId) throw new Error("Session changed");
      setData(result);
      setFailed(false);
    } catch {
      if (id === turn.current) {
        setFailed(true);
        setData(null);
      }
    }
  }, [userId]);

  useEffect(() => {
    const check = () => {
      if (!document.hidden && !busy) refresh();
    };
    check();
    const timer = setInterval(check, 30000);
    document.addEventListener("visibilitychange", check);
    return () => {
      turn.current++;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [refresh, open, busy, location.key]);

  async function read(item) {
    if (busy) return;
    setBusy(true);
    try {
      if (!item?.read) {
        await timedApi(item ? `/notifications/${item.id}/read/` : "/notifications/read/", { method: "POST" });
      }
      if (item && panelRef.current && !panelRef.current.hidden) {
        close();
        navigate(item.path);
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const count = data?.unread ?? 0;
  return (
    <div className="inbox">
      <button type="button" className="bell" ref={buttonRef} aria-expanded={open}
        aria-controls="inbox-panel" onClick={toggle}
        aria-label={count ? t("inbox.unread", { count }) : t("inbox.title")}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 9a6 6 0 0 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8ZM10 20a2.3 2.3 0 0 0 4 0" />
        </svg>
        {count > 0 && <span aria-hidden="true">{count > 99 ? "99+" : count}</span>}
      </button>
      <section ref={panelRef} id="inbox-panel" className="inbox-panel" hidden={!open}
        aria-label={t("inbox.title")} aria-busy={busy}>
        <div className="inbox-head">
          <strong>{t("inbox.title")}</strong>
          {count > 0 && <button type="button" disabled={busy} onClick={() => read()}>{t("inbox.all")}</button>}
        </div>
        {failed ? <p role="alert">{t("inbox.error")} <button type="button" onClick={refresh}>{t("common.retry")}</button></p>
          : !data ? <p>{t("common.loading")}</p>
          : !data.items.length ? <p>{t("inbox.empty")}</p>
          : data.items.map((item) => (
            <button key={item.id} type="button" disabled={busy} onClick={() => read(item)}
              className={item.read ? "notice" : "notice fresh"}>
              {!item.read && <small>{t("inbox.new")}</small>}
              {t(`inbox.${item.kind}`, { name: item.name, title: item.title, task: item.task })}
              <time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString(i18n.language,
                { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time>
            </button>
          ))}
      </section>
    </div>
  );
}
