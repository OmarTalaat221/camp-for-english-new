import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { post, rows } from "@/lib/http";
import { useAuth } from "@/features/auth/AuthContext";

export const useStudentProfile = (studentId) =>
  useQuery({
    queryKey: ["student", String(studentId)],
    enabled: !!studentId,
    queryFn: async () => rows(await post("/admin/home/select_student_profile.php", { student_id: studentId }))[0] || null,
  });

export const useStudentInstructions = (studentId) =>
  useQuery({
    queryKey: ["student", String(studentId), "instructions"],
    enabled: !!studentId,
    queryFn: async () => {
      const data = await post("/admin/instructions/select_student_instructions.php", { student_id: studentId });
      return { list: rows(data), read: Number(data?.read_count) || 0, unread: Number(data?.unread_count) || 0 };
    },
  });

// Groups on a level, for moving a student. Filtered to the level here, as the
// old screen did, because the endpoint returns the admin's groups.
export const useGroupsForLevel = (levelId, ageType) => {
  const { adminId } = useAuth();
  return useQuery({
    queryKey: ["groups", "by-admin", adminId, String(levelId), ageType || ""],
    enabled: !!levelId,
    queryFn: async () =>
      rows(
        await post("/admin/groups/select_groups_by_admin.php", {
          admin_id: adminId,
          level_id: levelId,
          track_name: ageType,
        })
      ).filter((g) => String(g?.group_levels?.level_id) === String(levelId)),
  });
};

const useProfileMutation = (studentId, fn) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["student", String(studentId)] }),
  });
};

export const useEditLevelGroup = (studentId) =>
  useProfileMutation(studentId, ({ subscriptionId, levelId, groupId }) =>
    post("/admin/home/edit_student_level.php", {
      subscription_id: subscriptionId,
      level_id: levelId,
      group_id: groupId,
    })
  );

export const useRemoveSubscription = (studentId) =>
  useProfileMutation(studentId, (subscriptionId) =>
    post("/admin/subscription/delete_student_group_sub.php", { subscription_id: subscriptionId })
  );

export const useUpdatePaymentAmount = (studentId) => {
  const { adminId } = useAuth();
  return useProfileMutation(studentId, ({ paymentId, paid }) =>
    post("/admin/subscription/update_payment.php", { payment_id: paymentId, payed: paid, admin_id: adminId })
  );
};

export const useUpdatePaymentDate = (studentId) =>
  useProfileMutation(studentId, ({ paymentId, date }) =>
    post("/admin/home/update_receipt_date.php", { payment_id: paymentId, date })
  );

export const useDeletePayment = (studentId) => {
  const { adminId } = useAuth();
  return useProfileMutation(studentId, (paymentId) =>
    post("/admin/subscription/delete_payment.php", { payment_id: paymentId, admin_id: adminId })
  );
};
