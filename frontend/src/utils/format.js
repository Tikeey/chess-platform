// Localize the API's masked Lichess label only. Authored titles are course content.
export function puzzleTitle(task, t) {
  const masked = task.source === "lichess" && /^Puzzle (#\w+)$/.exec(task.title);
  return masked ? `${t("puzzles.puzzle")} ${masked[1]}` : task.title;
}

// Numeric formats: browsers often lack Kazakh month names and print "2026 M12 7".
const DATE = { day: "2-digit", month: "2-digit", year: "numeric" };
const DATE_TIME = { ...DATE, hour: "2-digit", minute: "2-digit" };

export function formatDate(value, language) {
  return new Date(value).toLocaleDateString(language, DATE);
}

export function formatDateTime(value, language) {
  return new Date(value).toLocaleString(language, DATE_TIME);
}

// <input type="datetime-local"> works in the browser's local time, without a timezone.
export function toLocalInput(value) {
  const date = new Date(value);
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromLocalInput(value) {
  return value ? new Date(value).toISOString() : null;
}
