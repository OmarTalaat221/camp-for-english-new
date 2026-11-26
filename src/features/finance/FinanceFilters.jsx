import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { Button, DatePicker, Select } from "antd";
import dayjs from "dayjs";
import { FilterX } from "lucide-react";

export const DATE_FORMAT = "YYYY-MM-DD";

const { RangePicker } = DatePicker;

const parse = (v) => (v && dayjs(v, DATE_FORMAT, true).isValid() ? dayjs(v, DATE_FORMAT) : null);

// Ranges people actually ask for, instead of picking two dates every time.
// Built on each render so "Today" is still today after midnight.
const presets = () => [
  { label: "Today", value: [dayjs().startOf("day"), dayjs().endOf("day")] },
  { label: "This week", value: [dayjs().startOf("week"), dayjs().endOf("week")] },
  { label: "This month", value: [dayjs().startOf("month"), dayjs().endOf("month")] },
  {
    label: "Last month",
    value: [dayjs().subtract(1, "month").startOf("month"), dayjs().subtract(1, "month").endOf("month")],
  },
  { label: "This year", value: [dayjs().startOf("year"), dayjs().endOf("year")] },
];

/**
 * The From–To + branch filter shared by Expenses and Refunds. It lives in the
 * URL (?from=&to=&branch=), so a filtered view can be shared or refreshed,
 * and the summary and the table above/below always read the same one.
 *
 * `filter` is the request body both endpoints take: null when unset, so the
 * API falls back to "everything", as the old screens did.
 */
export function useFinanceFilter() {
  const [params, setParams] = useSearchParams();
  const from = params.get("from") || "";
  const to = params.get("to") || "";
  const branch = params.get("branch") || "";

  const filter = useMemo(
    () => ({ from: parse(from) ? from : null, to: parse(to) ? to : null, branch_id: branch || null }),
    [from, to, branch]
  );

  const update = (patch) => {
    const next = { from, to, branch, ...patch };
    const p = new URLSearchParams(params);
    ["from", "to", "branch"].forEach((k) => (next[k] ? p.set(k, String(next[k])) : p.delete(k)));
    setParams(p, { replace: true });
  };

  return {
    filter,
    range: from || to ? [parse(from), parse(to)] : null,
    branch,
    isFiltered: !!(from || to || branch),
    setRange: (r) => update({ from: r?.[0] ? r[0].format(DATE_FORMAT) : "", to: r?.[1] ? r[1].format(DATE_FORMAT) : "" }),
    setBranch: (v) => update({ branch: v || "" }),
    reset: () => update({ from: "", to: "", branch: "" }),
  };
}

export function FinanceRangeFilter({ state, branches = [], loading }) {
  return (
    <>
      <RangePicker
        value={state.range}
        onChange={state.setRange}
        format={DATE_FORMAT}
        presets={presets()}
        allowEmpty={[true, true]}
        placeholder={["From", "To"]}
        className="w-full sm:!w-72"
      />
      {branches.length > 0 && (
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          className="min-w-40 flex-1 sm:flex-none"
          placeholder="Branch: all"
          value={state.branch || undefined}
          onChange={state.setBranch}
          options={branches.map((b) => ({ value: String(b.branch_id), label: `Branch: ${b.branch_name}` }))}
        />
      )}
      {state.isFiltered && (
        <Button type="text" icon={<FilterX size={15} />} onClick={state.reset} disabled={loading}>
          Reset
        </Button>
      )}
    </>
  );
}
