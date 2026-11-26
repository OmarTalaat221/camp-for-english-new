import { cn } from "@/lib/cn";

// One way to write money on every finance screen: thousands separators, at
// most two decimals, tabular digits so columns line up. Shared by the
// packages feature too (a candidate for lib/ once more screens need it).
export const CURRENCY = "EGP";

export const toNumber = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export const formatMoney = (v) => toNumber(v).toLocaleString("en-US", { maximumFractionDigits: 2 });

export const moneyText = (v) => `${formatMoney(v)} ${CURRENCY}`;

export function Money({ value, className, currency = true, muteZero = false }) {
  const zero = toNumber(value) === 0;
  return (
    <span className={cn("whitespace-nowrap tabular-nums", muteZero && zero && "text-muted", className)}>
      {formatMoney(value)}
      {currency && <span className="ml-1 text-[0.8em] font-medium text-muted">{CURRENCY}</span>}
    </span>
  );
}

// The same card the student Payments tab uses for its totals.
export function StatCard({ label, value, sub, tone = "text-teal-900", accent = false, icon: Icon, money = true }) {
  return (
    <div className={cn("card px-5 py-4", accent && "!border-brand-200 bg-brand-50")}>
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
        {Icon && <Icon size={14} className={accent ? "text-brand-600" : "text-muted"} />}
        {label}
      </div>
      <p className={cn("mt-1 text-2xl font-bold tabular-nums", tone)}>
        {money ? <Money value={value} /> : value}
      </p>
      {sub ? <p className="mt-0.5 truncate text-xs text-muted">{sub}</p> : null}
    </div>
  );
}
