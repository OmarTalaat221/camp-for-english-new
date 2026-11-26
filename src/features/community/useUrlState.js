import { useSearchParams } from "react-router-dom";

// Filters and paging kept in the URL (same idea as GroupsPage), for lists
// that are filtered in the browser. `defaults` names every key and its
// default; numbers stay numbers. Values equal to the default are left out of
// the URL. Any change other than the page sends the list back to page 1.
export function useUrlState(defaults) {
  const [params, setParams] = useSearchParams();
  const state = {};
  Object.entries(defaults).forEach(([k, d]) => {
    const raw = params.get(k);
    state[k] = raw === null ? d : typeof d === "number" ? Number(raw) || d : raw;
  });
  const update = (patch) => {
    const next = { ...state, ...("page" in defaults && !("page" in patch) ? { page: 1 } : {}), ...patch };
    const p = new URLSearchParams();
    Object.entries(next).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "" && v !== defaults[k]) p.set(k, String(v));
    });
    setParams(p, { replace: true });
  };
  return [state, update];
}
