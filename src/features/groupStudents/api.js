import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { post, rows } from "@/lib/http";
import { useAuth } from "@/features/auth/AuthContext";

export const useGroupStudents = (groupId) =>
  useQuery({
    queryKey: ["group-students", groupId],
    enabled: !!groupId,
    queryFn: async () => rows(await post("/admin/absence/select_student_to_chat.php", { group_id: groupId })),
  });

export const useStudentNotes = (studentId) =>
  useQuery({
    queryKey: ["notes", studentId],
    enabled: !!studentId,
    queryFn: async () =>
      rows(
        await post("/admin/complains_exceptions/select_students_complains_exceptions.php", {
          student_id: studentId,
        })
      ),
  });

export const useAddNote = () => {
  const { adminId } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    // The backend's own key names: capital T in Type and Text.
    mutationFn: ({ studentId, type, text }) =>
      post("/admin/complains_exceptions/add_complain_exception.php", {
        student_id: studentId,
        Type: type,
        Text: text,
        admin_id: adminId,
      }),
    onSuccess: (_, { studentId }) => {
      qc.invalidateQueries({ queryKey: ["notes", studentId] });
      qc.invalidateQueries({ queryKey: ["v2", "notes-count"] });
      qc.invalidateQueries({ queryKey: ["student", String(studentId)] });
    },
  });
};

export const useRemoveFromGroup = (groupId) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (subscriptionId) =>
      post("/admin/subscription/delete_student_group_sub.php", { subscription_id: subscriptionId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["group-students", groupId] });
      qc.invalidateQueries({ queryKey: ["groups"] });
    },
  });
};
