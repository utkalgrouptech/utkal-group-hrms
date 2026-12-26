const pad = (value) => String(value).padStart(2, "0");

export const todayStr = () => {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

export const currentMonth = () => todayStr().slice(0, 7);

export const inr = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

// "2026-12-05" -> "05 Dec 2026"
export const formatDay = (value) =>
  value
    ? new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";

// "UNDER_REVIEW" -> "Under Review"
export const titleCase = (value = "") =>
  value
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

export const errorMessage = (error, fallback) =>
  error.response?.data?.message || fallback;

// "2026-12-05" -> "5 Dec"
export const shortDay = (date) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

// "2026-12-05" -> "Sat"
export const weekday = (date) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short" });

// "2026-12" -> "Dec" and "December 2026"
export const shortMonth = (month) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short" });
export const fullMonth = (month) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });

// (1, "day") -> "1 day", (3, "person", "people") -> "3 people"
export const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export const percent = (rate) => (rate === null || rate === undefined ? "—" : `${rate}%`);

// Adds days to a YYYY-MM-DD date.
export const addDays = (date, count) => {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + count);
  return day.toISOString().slice(0, 10);
};

export const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

// The biggest amounts, with everything after them added up in one row.
export const topRows = (list, size, restName) => {
  if (list.length <= size) return list;
  const rest = list.slice(size - 1);
  return [
    ...list.slice(0, size - 1),
    {
      key: "others",
      noBar: true,
      name: `${rest.length} ${restName}`,
      value: rest.reduce((sum, row) => sum + row.value, 0),
    },
  ];
};
