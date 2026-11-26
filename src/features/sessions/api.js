import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { post, rows } from "@/lib/http";
import { useAuth } from "@/features/auth/AuthContext";

export const useSessions = (groupId) =>
  useQuery({
    queryKey: ["sessions", groupId],
    enabled: !!groupId,
    queryFn: async () => rows(await post("/admin/sessions/select_session.php", { group_id: groupId })),
  });

const useSessionMutation = (fn, groupId) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["sessions", groupId] }),
  });
};

export const useAddSession = (groupId) =>
  useSessionMutation(
    (v) =>
      post("/admin/sessions/add_session.php", {
        group_id: groupId,
        session_name: v.session_name,
        session_link: v.session_link || "",
        end_date: v.end_date || "",
      }),
    groupId
  );

export const useEditSession = (groupId) =>
  useSessionMutation(
    (v) =>
      post("/admin/sessions/edit_session.php", {
        session_id: v.session_id,
        session_name: v.session_name,
        session_link: v.session_link || "",
        end_date: v.end_date || "",
      }),
    groupId
  );

export const useDeleteSession = (groupId) =>
  useSessionMutation((sessionId) => post("/admin/sessions/delete_session.php", { session_id: sessionId }), groupId);

/* ------------------------------------------------------------------ *
 * Attendance for one session
 * ------------------------------------------------------------------ */

export const useSessionAttendance = (groupId, sessionId) =>
  useQuery({
    queryKey: ["attendance", groupId, sessionId],
    enabled: !!groupId && !!sessionId,
    queryFn: async () => {
      const data = await post("/admin/absence/select_student_by_group.php", {
        group_id: groupId,
        session_id: sessionId,
      });
      return { students: rows(data), session: data?.session_data || {} };
    },
  });

export const useSaveAttendance = (groupId, sessionId) => {
  const { adminId } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ absentIds, studentIds }) =>
      post("/admin/absence/take_absence_bulk.php", {
        session_id: sessionId,
        admin_id: adminId,
        absent_student_ids: absentIds,
        // Limits the save to the students on screen.
        student_ids: studentIds,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["attendance", groupId, sessionId] }),
  });
};

export const useConfirmAttendance = (groupId, sessionId) => {
  const { adminId } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => post("/admin/sessions/session_absence_status.php", { session_id: sessionId, admin_id: adminId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["attendance", groupId, sessionId] });
      qc.invalidateQueries({ queryKey: ["sessions", groupId] });
    },
  });
};
