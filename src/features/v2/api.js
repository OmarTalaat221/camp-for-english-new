import { useQuery } from "@tanstack/react-query";
import { post, rows } from "@/lib/http";

// Endpoints added for this dashboard only (backend folder admin/v2/). They
// are extras: until they are uploaded to the server these queries fail
// quietly and the screens simply leave out what they would add.
const QUIET = { retry: false, staleTime: 60 * 1000 };

export const useGroupsPreview = (groupIds) =>
  useQuery({
    queryKey: ["v2", "groups-preview", groupIds],
    enabled: groupIds.length > 0,
    ...QUIET,
    queryFn: async () => {
      const list = rows(await post("/admin/v2/groups_students_preview.php", { group_ids: groupIds }));
      return Object.fromEntries(list.map((g) => [String(g.group_id), g.students || []]));
    },
  });

export const useGroupNotesCount = (groupId) =>
  useQuery({
    queryKey: ["v2", "notes-count", groupId],
    enabled: !!groupId,
    ...QUIET,
    queryFn: async () => {
      const list = rows(await post("/admin/v2/group_notes_count.php", { group_id: groupId }));
      return Object.fromEntries(list.map((r) => [String(r.student_id), r.notes_count]));
    },
  });
