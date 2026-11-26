import { useSearchParams } from "react-router-dom";
import { useLevels } from "@/features/common/lookups";
import { useLevelSections } from "./api";

// The level's (and section's) name for titles and breadcrumbs. The old level
// questions screen took the name from ?level_name=, so that still works as a
// first guess while the lookups load.
export function useLevelContext(levelId, sectionId) {
  const [params] = useSearchParams();
  const { data: levels = [] } = useLevels(!!levelId);
  const { data: sections = [] } = useLevelSections(sectionId ? levelId : null);

  const level = levels.find((l) => String(l.level_id) === String(levelId));
  const section = sections.find((s) => String(s.section_id) === String(sectionId));

  return {
    levelName: level?.level_name || params.get("level_name") || (levelId ? `Level #${levelId}` : ""),
    sectionName: section?.section_name || (sectionId ? `Section #${sectionId}` : ""),
  };
}

export const levelCrumbs = (levelId, levelName, ...rest) => [
  { label: "Levels", to: "/levels" },
  { label: levelName, to: `/levels/${levelId}/sections` },
  ...rest,
];
