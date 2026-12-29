// The five attendance statuses with the letter and colours used everywhere.
export const ATTENDANCE = {
  PRESENT: { letter: "P", label: "Present", color: "#2F8A2B", chip: "bg-[#E6F4E4] text-[#1F6B1C] dark:bg-green-950 dark:text-green-300" },
  ABSENT: { letter: "A", label: "Absent (not informed)", color: "#D3302F", chip: "bg-[#FAD9D7] text-[#A81F1E] dark:bg-red-950 dark:text-red-300" },
  HALF_DAY: { letter: "H", label: "Half day", color: "#EB6A0A", chip: "bg-[#FEE3CB] text-[#9A4300] dark:bg-amber-950 dark:text-amber-300" },
  LEAVE: { letter: "L", label: "On leave", color: "#3D43D6", chip: "bg-[#DFE2FF] text-brand-700 dark:bg-brand-950 dark:text-brand-200" },
  WEEKLY_OFF: { letter: "WO", label: "Weekly off", color: "#8A93AD", chip: "bg-[#E9ECF4] text-ink-600 dark:bg-ink-800 dark:text-ink-300" },
};

// What the other half of a half day is
export const HALF_DAY_TYPES = { LP: "Loss of pay", PL: "Paid leave" };

export const UNMARKED = { letter: "?", label: "Not marked", color: "#CDD4E5" };

export const BY_LETTER = Object.fromEntries(Object.values(ATTENDANCE).map((status) => [status.letter, status]));
