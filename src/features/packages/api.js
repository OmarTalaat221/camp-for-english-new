import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post, rows } from "@/lib/http";
import { useAuth } from "@/features/auth/AuthContext";

/* ------------------------------------------------------------------ *
 * Subscription packages (offers)
 * ------------------------------------------------------------------ */

export const usePackages = () =>
  useQuery({
    queryKey: ["packages", "list"],
    queryFn: async ({ signal }) => rows(await get("/admin/subscription/select_subscription_offers.php", undefined, { signal })),
  });

const usePackageMutation = (fn) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["packages"] }),
  });
};

// { title, num_of_levels, price } plus package_id when editing.
export const useSavePackage = () =>
  usePackageMutation(({ id, values }) =>
    id
      ? post("/admin/subscription/edit_subscription_offers.php", { ...values, package_id: id })
      : post("/admin/subscription/add_subscription_offers.php", values)
  );

export const useDeletePackage = () =>
  usePackageMutation((id) => post("/admin/subscription/delete_subscription_offers.php", { package_id: id }));

/* ------------------------------------------------------------------ *
 * Student activation
 * ------------------------------------------------------------------ */

export const useActivationStudents = () =>
  useQuery({
    queryKey: ["packages", "activation"],
    queryFn: async ({ signal }) =>
      rows(await get("/admin/subscription/select_student_to_activate_level.php", undefined, { signal })),
  });

export const useAddStudentSubscription = () => {
  const { adminId } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ student, levelId, groupId }) =>
      post("/admin/subscription/make_subscription_to_student.php", {
        type: "level",
        package_id: student.package_id ?? null,
        level_id: levelId,
        group_id: groupId,
        student_id: student.student_id,
        // Required by the endpoint; the old screen left it out, so the
        // request could only ever answer "Missing required fields."
        admin_id: adminId,
      }),
    onSuccess: (_, { student }) => {
      qc.invalidateQueries({ queryKey: ["packages", "activation"] });
      qc.invalidateQueries({ queryKey: ["groups"] });
      qc.invalidateQueries({ queryKey: ["student", String(student.student_id)] });
    },
  });
};
