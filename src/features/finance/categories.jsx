import { useMemo, useState } from "react";
import { Select } from "antd";

// The categories the old screen offered. Anything else typed in is saved
// lower-cased, the same as the old "create option" did.
export const PRESET_CATEGORIES = [
  { value: "groceries", label: "Groceries" },
  { value: "electricity-bill", label: "Electricity Bill" },
  { value: "fuel", label: "Fuel" },
];

export const categoryLabel = (v) => {
  if (!v) return "-";
  if (v === "uncategorized") return "Uncategorized";
  return PRESET_CATEGORIES.find((c) => c.value === v)?.label || String(v);
};

/**
 * Pick a category or type a new one. `known` is every category already used
 * (from the summary), so people reuse "rent" instead of inventing "Rent ".
 */
export function CategorySelect({ value, onChange, known = [], ...rest }) {
  const [search, setSearch] = useState("");

  const options = useMemo(() => {
    const list = [...PRESET_CATEGORIES];
    const has = (v) => list.some((o) => o.value === v);
    [...known, value].forEach((v) => {
      if (v && v !== "uncategorized" && !has(v)) list.push({ value: v, label: String(v) });
    });
    const typed = search.trim();
    const lower = typed.toLowerCase();
    if (typed && !list.some((o) => o.value === lower || o.label.toLowerCase() === lower)) {
      list.push({ value: lower, label: `Add "${typed}"` });
    }
    return list;
  }, [known, value, search]);

  return (
    <Select
      {...rest}
      showSearch
      allowClear
      value={value || undefined}
      searchValue={search}
      onSearch={setSearch}
      onChange={(v) => {
        setSearch("");
        onChange?.(v);
      }}
      optionFilterProp="label"
      placeholder="Pick a category or type a new one"
      options={options}
    />
  );
}
