import { useLocation } from "react-router-dom";

// Group screens are usually opened from the groups table, which passes the
// group row along. It is also remembered for the browser tab, so a refresh or
// a hop between the group's screens still knows the group's name.
const key = (id) => `camp.group.${id}`;

const remember = (group) => {
  try {
    sessionStorage.setItem(key(group.group_id), JSON.stringify(group));
  } catch {
    /* storage unavailable */
  }
};

const recall = (id) => {
  try {
    const raw = sessionStorage.getItem(key(id));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export function useGroupContext(groupId, fallbackName) {
  const { state } = useLocation();
  let group = state?.group && String(state.group.group_id) === String(groupId) ? state.group : null;
  if (group) remember(group);
  else group = recall(groupId);
  return {
    group,
    name: group?.group_name || fallbackName || `Group #${groupId}`,
  };
}

export const groupCrumbs = (name, ...rest) => [{ label: "Groups", to: "/groups" }, { label: name }, ...rest];
