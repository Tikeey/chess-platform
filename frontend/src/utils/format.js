// Numeric formats: browsers often lack Kazakh month names and print "2026 M12 7".
const DATE = { day: "2-digit", month: "2-digit", year: "numeric" };
const DATE_TIME = { ...DATE, hour: "2-digit", minute: "2-digit" };

export function formatDate(value, language) {
  return new Date(value).toLocaleDateString(language, DATE);
}

export function formatDateTime(value, language) {
  return new Date(value).toLocaleString(language, DATE_TIME);
}
