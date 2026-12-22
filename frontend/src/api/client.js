// Thin fetch wrapper for the Django API.
// Session auth: cookies are sent automatically (same origin via the Vite proxy).
// Unsafe methods carry the CSRF token from the csrftoken cookie.

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function readCookie(name) {
  const match = document.cookie.split("; ").find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split("=")[1]) : null;
}

let csrfReady = null;
const REQUEST_TIMEOUT_MS = 10_000;

function ensureCsrfCookie() {
  if (readCookie("csrftoken")) return Promise.resolve();
  if (!csrfReady) {
    csrfReady = fetch("/api/csrf/", {
      credentials: "same-origin",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    }).finally(() => {
      csrfReady = null;
    });
  }
  return csrfReady;
}

export class ApiError extends Error {
  constructor(status, data) {
    super(`API error ${status}`);
    this.status = status;
    this.data = data;
  }
}

export function timedApi(path, options = {}) {
  return api(path, { ...options, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
}

export async function api(path, { method = "GET", body, headers = {}, signal } = {}) {
  const upper = method.toUpperCase();
  const finalHeaders = { Accept: "application/json", ...headers };

  if (UNSAFE_METHODS.has(upper)) {
    await ensureCsrfCookie();
    finalHeaders["X-CSRFToken"] = readCookie("csrftoken") ?? "";
  }

  let payload = body;
  if (body !== undefined && !(body instanceof FormData)) {
    finalHeaders["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  const response = await fetch(`/api${path}`, {
    signal: signal ?? (upper === "GET" ? AbortSignal.timeout(REQUEST_TIMEOUT_MS) : undefined),
    method: upper,
    headers: finalHeaders,
    body: payload,
    credentials: "same-origin",
  });

  const isJson = response.headers.get("content-type")?.includes("application/json");
  const data = isJson ? await response.json() : null;

  if (!response.ok) throw new ApiError(response.status, data);
  return data;
}
