import { cn } from "@/lib/cn";

const TONES = {
  amber: "bg-amber-50 text-amber-700 ring-amber-200",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  orange: "bg-brand-50 text-brand-700 ring-brand-200",
  teal: "bg-teal-50 text-teal-800 ring-teal-200",
  blue: "bg-act-students-bg text-act-students ring-blue-200",
  slate: "bg-slate-100 text-slate-600 ring-slate-200",
};

export function Pill({ tone = "slate", children, className }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset",
        TONES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

// The backend writes "not assign yet" for anything missing. Shown as an amber
// "Unassigned" badge so an admin spots it at a glance (brief section 06).
export const isUnassigned = (v) => !v || String(v).trim().toLowerCase() === "not assign yet";

export function Unassigned() {
  return <Pill tone="amber">Unassigned</Pill>;
}

// Result colours for report outcomes, shared by every report screen.
export const resultTone = (result) => {
  const r = String(result || "").toLowerCase();
  if (!r) return "slate";
  if (r === "pass" || r === "on track") return "green";
  if (r.startsWith("pass") || r === "plan") return "orange";
  if (r === "repeat" || r === "repetition" || r === "fail" || r === "warning") return "red";
  return "slate";
};
