import dayjs from "dayjs";

// Group days are stored as one value per pair of days.
export const DAYS_OPTIONS = [
  { value: "saturday_tuesday", label: "Saturday - Tuesday", short: "Sat & Tue" },
  { value: "sunday_wednesday", label: "Sunday - Wednesday", short: "Sun & Wed" },
  { value: "monday_thursday", label: "Monday - Thursday", short: "Mon & Thu" },
];

export const daysLabel = (value) => DAYS_OPTIONS.find((d) => d.value === value)?.short || "";

// "14:00" / "14:00:00" -> "2:00 PM"
// "00:00:00" is the column default for a time that was never saved (every
// group added by the old dashboard), so it reads as "no time", not midnight.
export const time12 = (value) => {
  if (!value || /^0?0:00(:00)?$/.test(String(value).trim())) return "";
  const [h, m] = String(value).split(":").map(Number);
  if (Number.isNaN(h)) return String(value);
  const suffix = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, "0")} ${suffix}`;
};

const valid = (v) => v && !String(v).startsWith("0000") && dayjs(v).isValid();

export const dateShort = (v) => (valid(v) ? dayjs(v).format("MMM D, YYYY") : "-");

export const dateRange = (from, to) => {
  if (!valid(from) && !valid(to)) return "-";
  if (!valid(to)) return `From ${dayjs(from).format("MMM D, YYYY")}`;
  if (!valid(from)) return `Until ${dayjs(to).format("MMM D, YYYY")}`;
  const a = dayjs(from);
  const b = dayjs(to);
  return a.year() === b.year()
    ? `${a.format("MMM D")} – ${b.format("MMM D, YYYY")}`
    : `${a.format("MMM D, YYYY")} – ${b.format("MMM D, YYYY")}`;
};

export const dateOnly = (v) => (v ? String(v).split(" ")[0] : "-");

// Arabic text in a note is typed right-to-left.
export const textDir = (text) => (/[؀-ۿ]/.test(text || "") ? "rtl" : "ltr");
