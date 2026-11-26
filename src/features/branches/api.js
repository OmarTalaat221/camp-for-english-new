import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post, rows } from "@/lib/http";
import { useAuth } from "@/features/auth/AuthContext";

/* ------------------------------------------------------------------ *
 * Branches. The list itself is the shared ["branches"] lookup
 * (features/common/lookups), so every write refreshes that.
 * ------------------------------------------------------------------ */

const useBranchMutation = (fn) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["branches"] }),
  });
};

export const useAddBranch = () =>
  useBranchMutation(({ branch_name, phone, location }) =>
    post("/admin/branches/add_branch.php", { branch_name, phone, location })
  );

export const useEditBranch = () =>
  useBranchMutation(({ branch_id, branch_name, phone, location }) =>
    post("/admin/branches/edit_branch.php", { branch_id, branch_name, phone, location })
  );

export const useDeleteBranch = () =>
  useBranchMutation((branchId) => post("/admin/branches/delete_branch.php", { branch_id: branchId }));

/* ------------------------------------------------------------------ *
 * A branch's students.
 *
 * select_branch_students.php returns bare `students` rows, so the old screen's
 * "remaining sub count", "placement test score" and "gemini data" were always
 * empty. admin/v2/branch_students.php (new) adds them. Until it is uploaded
 * the screen falls back to the old endpoint and leaves those out.
 * ------------------------------------------------------------------ */

export const useBranchStudents = (branchId) =>
  useQuery({
    queryKey: ["branch-students", String(branchId)],
    enabled: !!branchId,
    queryFn: async ({ signal }) => {
      try {
        const data = await post("/admin/v2/branch_students.php", { branch_id: branchId }, { signal });
        // A host that answers a missing file with a 200 page is not an answer.
        if (!Array.isArray(data?.message)) throw new Error("v2 unavailable");
        return { rows: data.message, full: true };
      } catch (err) {
        if (signal?.aborted) throw err;
        const data = await post("/admin/branches/select_branch_students.php", { branch_id: branchId }, { signal });
        return { rows: rows(data), full: false };
      }
    },
  });

// The group list the old subscription modal offered: select_groups.php called
// with no admin_id, which the PHP answers with every group. The shared
// useGroupOptions() sends admin_id, which narrows an employee to their own
// branches and breaks for an instructor (an empty `IN ()`), so an employee
// could no longer pick a group of another branch here as they could before.
export const useAllGroups = (enabled = true) =>
  useQuery({
    queryKey: ["groups", "options", "all"],
    enabled,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => rows(await get("/admin/groups/select_groups.php")),
  });

export const useSubscriptionOffers = (enabled = true) =>
  useQuery({
    queryKey: ["subscription-offers"],
    enabled,
    staleTime: 10 * 60 * 1000,
    queryFn: async () => rows(await get("/admin/subscription/select_subscription_offers.php")),
  });

// make_subscription_to_student.php refuses any request without admin_id
// ("Missing required fields."). The old screen never sent it, so adding a
// subscription from the branch's student list always failed.
export const useAddSubscription = (branchId) => {
  const { adminId } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ studentId, levelId, groupId, packageId }) =>
      post("/admin/subscription/make_subscription_to_student.php", {
        type: "level",
        package_id: packageId ?? null,
        level_id: levelId,
        group_id: groupId,
        student_id: studentId,
        admin_id: adminId,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["branch-students", String(branchId)] });
      qc.invalidateQueries({ queryKey: ["students"] });
      qc.invalidateQueries({ queryKey: ["groups"] });
      qc.invalidateQueries({ queryKey: ["group-students"] });
    },
  });
};
