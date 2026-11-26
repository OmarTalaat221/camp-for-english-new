import { useEffect, useRef, useState } from "react";
import { Input } from "antd";
import { Search } from "lucide-react";
import { useDebounced } from "@/lib/useDebounced";

// A search input whose typing settles into `onSearch` after a pause.
// `value` is the settled value (from the URL); the box follows it when it
// changes from outside, e.g. a "Clear" button.
export default function SearchBox({ value, onSearch, placeholder, className = "w-full sm:!w-72" }) {
  const [text, setText] = useState(value);
  const settled = useDebounced(text);
  const last = useRef(value);

  useEffect(() => {
    if (settled !== last.current) {
      last.current = settled;
      onSearch(settled);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled]);

  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setText(value);
    }
  }, [value]);

  return (
    <Input
      allowClear
      className={className}
      prefix={<Search size={15} className="text-muted" />}
      placeholder={placeholder}
      value={text}
      onChange={(e) => setText(e.target.value)}
    />
  );
}
