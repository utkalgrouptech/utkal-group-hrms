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
