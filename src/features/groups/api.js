import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post, rows } from "@/lib/http";
import { useAuth } from "@/features/auth/AuthContext";
import { isSuperAdmin } from "@/features/auth/roles";

// The tab names in the UI, and what the backend calls them. The old dashboard
// sent "finished", which the endpoint doesn't know, so its Finished tab showed
// every group. The endpoint's word for it is "expired".
const STATUS_PARAM = { current: "current", finished: "expired" };

export function useGroups(params) {
  const { admin, adminId, branchId } = useAuth();
  const { roundId, page, limit, status, search, branch, round, instructor, sortField, sortOrder } = params;

  return useQuery({
    queryKey: ["groups", "list", { ...params, branchId }],
    enabled: !!adminId,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const body = { admin_id: adminId, page, limit };
      if (roundId) body.round_id = roundId;
      if (!isSuperAdmin(admin)) body.branch_id = branchId;
      if (search) body.group_name = search;
      if (branch) body.branch_name = branch;
      if (round) body.round_name = round;
      if (instructor) body.instructor_name = instructor;
      if (sortField) {
        body.sort_field = sortField;
        body.sort_direction = sortOrder === "descend" ? "DESC" : "ASC";
      }
      if (STATUS_PARAM[status]) body.status = STATUS_PARAM[status];

      const path = roundId
        ? "/admin/groups/select_groups_by_round.php"
        : "/admin/groups/get_groups_with_pagination.php";
      const data = await post(path, body, { signal });
      return { rows: rows(data), total: parseInt(data?.total, 10) || 0 };
    },
  });
}

// Every group the admin can see, unpaged. The Branch / Round / Instructor
// filters are built from this, so they offer every value, not just the
// ones on the current page.
export function useGroupOptions() {
  const { adminId } = useAuth();
  return useQuery({
    queryKey: ["groups", "options", adminId],
    enabled: !!adminId,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => rows(await post("/admin/groups/select_groups.php", { admin_id: adminId })),
  });
}

export const useGroupLevels = (groupId) => {
  const { adminId } = useAuth();
  return useQuery({
    queryKey: ["groups", groupId, "levels"],
    enabled: !!groupId,
    queryFn: async () =>
      rows(await post("/admin/home/select_group_levels.php", { group_id: groupId, admin_id: adminId })),
  });
};

export const useAssignableLevels = (groupId) =>
  useQuery({
    queryKey: ["groups", groupId, "assignable-levels"],
    enabled: !!groupId,
    queryFn: async () => rows(await get("/admin/content/select_assign_levels.php", { group_id: groupId })),
  });

export const useStudentsWithRemaining = (branchId) => {
  const { admin } = useAuth();
  return useQuery({
    queryKey: ["students", "with-remaining", branchId],
    enabled: !!branchId,
    queryFn: async () =>
      rows(
        await post("/admin/home/select_student_with_remaining_sub.php", {
          branch_id: branchId,
          admin_type: admin?.type,
        })
      ),
  });
};

export const useGroupAdmins = (groupId) =>
  useQuery({
    queryKey: ["groups", groupId, "admins"],
    enabled: !!groupId,
    queryFn: async () =>
      rows(await get("/admin/home/select_admin_groups.php")).filter(
        (item) => String(item.group_id) === String(groupId)
      ),
  });

/* ------------------------------------------------------------------ *
 * Mutations. Each one refreshes what it changed.
 * ------------------------------------------------------------------ */

const useGroupMutation = (fn, invalidate = [["groups"]]) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => invalidate.forEach((queryKey) => qc.invalidateQueries({ queryKey })),
  });
};

export const useAddGroup = () => {
  const { adminId } = useAuth();
  return useGroupMutation((values) => post("/admin/groups/add_group.php", { ...values, admin_id: adminId }));
};

export const useEditGroup = () => {
  const { adminId } = useAuth();
  return useGroupMutation((values) => post("/admin/groups/edit_group.php", { ...values, admin_id: adminId }));
};

export const useDeleteGroup = () => {
  const { adminId } = useAuth();
  return useGroupMutation((groupId) => post("/admin/groups/delete_group.php", { group_id: groupId, admin_id: adminId }));
};

export const useSendGroupNotification = () => {
  const { adminId } = useAuth();
  return useMutation({
    mutationFn: ({ groupId, body }) =>
      post("/admin/notification/send_notification.php", {
        group_id: groupId,
        notification_body: body,
        admin_id: adminId,
      }),
  });
};

export const useAssignLevel = () => {
  const { adminId } = useAuth();
  return useGroupMutation(({ groupId, levelId, maxStudents }) =>
    post("/admin/home/assign_level_group.php", {
      level_id: levelId,
      group_id: groupId,
      // Sent as a string, as the old screen did.
      max_student: String(maxStudents),
      admin_id: adminId,
    })
  );
};

export const useAssignStudent = () => {
  const { adminId } = useAuth();
  return useGroupMutation(
    ({ group, student }) =>
      post("/admin/subscription/make_subscription_to_student.php", {
        type: "level",
        level_id: group.group_levels?.level_id,
        group_id: group.group_id,
        student_id: student.student_id,
        admin_id: adminId,
        package_id: student.package_id,
      }),
    [["groups"], ["students", "with-remaining"]]
  );
};

export const useRemoveGroupAdmin = () =>
  useGroupMutation(({ adminId, groupId }) =>
    post("/admin/permissions/remove_admin_from_group.php", { admin_id: adminId, group_id: groupId })
  );
