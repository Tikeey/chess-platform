import { useTranslation } from "react-i18next";

import { ApiError } from "../api/client.js";
import { describeError } from "../api/errors.js";

// A failed load: the message and, when repeating can help, a Retry button. `saved` says
// that a change went through and only reading the result back failed.
export default function LoadError({ error, onRetry, saved = false }) {
  const { t } = useTranslation();
  if (!error) return null;
  // "Not found" or "forbidden" will not change on a second try.
  const retryable = !(error instanceof ApiError) || error.status >= 500;
  return (
    <div className="alert error load-error" role="alert">
      {saved && <p>{t("common.savedNotRefreshed")}</p>}
      {describeError(error, t).form.map((message) => (
        <p key={message}>{message}</p>
      ))}
      {retryable && onRetry && (
        <button type="button" className="button small ghost" onClick={onRetry}>
          {t("common.retry")}
        </button>
      )}
    </div>
  );
}
