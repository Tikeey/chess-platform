import { ApiError } from "./client.js";

// Turns an API error into translated messages.
// The API sends codes (see backend/apps/core/exceptions.py); texts live in errors.* keys.
export function describeError(error, t) {
  const message = (code) => t([`errors.${code}`, "errors.unknown"]);

  if (!(error instanceof ApiError)) {
    return { form: [t("errors.network")], fields: {} };
  }

  const data = error.data ?? {};
  if (data.code === "validation_error") {
    const fields = Object.fromEntries(
      Object.entries(data.fields ?? {}).map(([name, codes]) => [name, codes.map(message)]),
    );
    return { form: (data.errors ?? []).map(message), fields };
  }

  return { form: [message(data.code ?? "unknown")], fields: {} };
}
