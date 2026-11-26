// A group's assigned level, as select_groups_by_round.php returns it:
// group_levels = { level_id, level_name, max_student, ... }, with level_id 0
// and level_name "not assign yet" when the group has none.
export const levelOf = (group) => group?.group_levels || {};

export const hasLevel = (group) => {
  const id = levelOf(group).level_id;
  return Boolean(id) && Number(id) !== 0;
};

export const groupLabel = (group) =>
  hasLevel(group) ? `${group.group_name} - ${levelOf(group).level_name}` : group.group_name;
