import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post, rows } from "@/lib/http";
import { useAuth } from "@/features/auth/AuthContext";

export const useAdmins = () =>
  useQuery({
    queryKey: ["admins"],
    // Each row carries branch_ids as an array (db_con.php format_admin_branches).
    queryFn: async () => rows(await get("/admin/permissions/select_admins.php")),
  });

// Open groups (end date not passed) this admin isn't assigned to yet.
export const useUnassignedGroups = (adminId) =>
  useQuery({
    queryKey: ["admins", adminId, "unassigned-groups"],
    enabled: !!adminId,
    queryFn: async () =>
      rows(await post("/admin/permissions/select_groups_not_assign_to_admin.php", { admin_id: adminId })),
  });

// Every admin/group link; filtered to one admin here.
export const useAssignedGroups = (adminId) =>
  useQuery({
    queryKey: ["admins", "assigned-groups"],
    enabled: !!adminId,
    queryFn: async () => rows(await get("/admin/home/select_admin_groups.php")),
    select: (list) => list.filter((r) => String(r.admin_id) === String(adminId)),
  });

const useAdminMutation = (fn, extra = []) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admins"] });
      extra.forEach((queryKey) => qc.invalidateQueries({ queryKey }));
    },
  });
};

// Body as the old screen sent it: `permissions` repeats the type, and the
// signed-in admin's id goes along as admin_id.
export const useAddAdmin = () => {
  const { adminId } = useAuth();
  return useAdminMutation((v) =>
    post("/admin/permissions/add_admin.php", {
      admin_id: adminId,
      name: v.name,
      email: v.email,
      password: v.password,
      permissions: v.type,
      type: v.type,
      branch_ids: v.branch_ids,
      access: v.access,
    })
  );
};

export const useEditAdmin = () =>
  useAdminMutation((v) =>
    post("/admin/permissions/edit_admin.php", {
      name: v.name,
      email: v.email,
      password: v.password,
      permissions: v.type,
      type: v.type,
      admin_id: v.admin_id,
      branch_ids: v.branch_ids,
      access: v.access,
    })
  );

export const useDeleteAdmin = () =>
  useAdminMutation((adminId) => post("/admin/permissions/delete_admin.php", { admin_id: adminId }), [["groups"]]);

export const useAddAdminToGroup = () =>
  useAdminMutation(
    ({ adminId, groupId }) => post("/admin/permissions/add_group_for_Admin.php", { admin_id: adminId, group_id: groupId }),
    [["groups"]]
  );

export const useRemoveAdminFromGroup = () =>
  useAdminMutation(
    ({ adminId, groupId }) =>
      post("/admin/permissions/remove_admin_from_group.php", { admin_id: adminId, group_id: groupId }),
    [["groups"]]
  );
