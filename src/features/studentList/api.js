import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post, rows, upload } from "@/lib/http";
import { useAuth } from "@/features/auth/AuthContext";
import { isSuperAdmin } from "@/features/auth/roles";

// What one search box means to the endpoint, which only knows three LIKE
// filters: name, phone and email. "auto" picks one from what was typed.
export const SEARCH_FIELDS = [
  { value: "auto", label: "Any field" },
  { value: "name", label: "Name" },
  { value: "phone", label: "Phone" },
  { value: "email", label: "Email" },
];

export const searchFieldFor = (text, by) => {
  if (by && by !== "auto") return by;
  const t = String(text || "").trim();
  if (t.includes("@")) return "email";
  if (/^[+\d\s-]+$/.test(t)) return "phone";
  return "name";
};

// No subscription at all comes back as this sentence instead of a number.
export const NO_SUBSCRIPTION = "not subscription yet";
export const hasLevelsLeft = (student) => {
  const v = student?.remaining_sub_count;
  return v !== undefined && v !== null && v !== NO_SUBSCRIPTION && Number(v) !== 0;
};

/* ------------------------------------------------------------------ *
 * The list. Paged on the server, 6 queries per row on the PHP side, so
 * only one page is ever asked for.
 * ------------------------------------------------------------------ */

export function useStudents({ page, limit, search, by }) {
  const { admin, adminId, branchId } = useAuth();
  return useQuery({
    queryKey: ["students", "list", { page, limit, search, by, branchId }],
    enabled: !!adminId,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const params = { admin_type: admin?.type, page, limit };
      // Without a search the endpoint lists the admin's branch. With one, it
      // searches every branch (backend behaviour, kept).
      if (!isSuperAdmin(admin)) params.branch_id = branchId;
      const text = String(search || "").trim();
      if (text) {
        const field = searchFieldFor(text, by);
        // Phones are stored as digits only.
        params[field] = field === "phone" ? text.replace(/[\s-]+/g, "") : text.replace(/\s+/g, " ");
      }
      const data = await get("/admin/home/select_students_with_pagination_new_server.php", params, { signal });
      return {
        rows: rows(data),
        total: parseInt(data?.pagination?.total_students, 10) || 0,
      };
    },
  });
}

/* ------------------------------------------------------------------ *
 * Lookups used by the modals
 * ------------------------------------------------------------------ */

export const usePackages = (enabled = true) =>
  useQuery({
    queryKey: ["packages", "offers"],
    enabled,
    staleTime: 10 * 60 * 1000,
    queryFn: async () => rows(await get("/admin/subscription/select_subscription_offers.php")),
  });

// Packages the student already has with levels still unused.
export const useStudentPackages = (studentId) =>
  useQuery({
    queryKey: ["student", String(studentId), "remaining-packages"],
    enabled: !!studentId,
    queryFn: async () => {
      const data = await post("/admin/subscription/select_student_remaining_info.php", { student_id: studentId });
      return Array.isArray(data?.packages) ? data.packages : [];
    },
  });

// Levels of one track. Tracks are named after the age type ("kids", "adult").
export const useTrackLevels = (trackName) =>
  useQuery({
    queryKey: ["track-levels", trackName || ""],
    enabled: !!trackName,
    staleTime: 10 * 60 * 1000,
    queryFn: async () => rows(await post("/admin/tracks/select_track_levels.php", { track_name: trackName })),
  });

/* ------------------------------------------------------------------ *
 * Writes
 * ------------------------------------------------------------------ */

const useListMutation = (fn, extra = () => []) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (data, vars) => {
      qc.invalidateQueries({ queryKey: ["students", "list"] });
      extra(vars).forEach((queryKey) => qc.invalidateQueries({ queryKey }));
    },
  });
};

export const useAddStudent = () => useListMutation((values) => post("/admin/home/student_signup.php", values));

export const useEditStudent = () =>
  useListMutation(
    (values) => post("/admin/home/update_student_data.php", values),
    (v) => [["student", String(v.student_id)]]
  );

export const useImportStudents = () => {
  const { adminId } = useAuth();
  return useListMutation(({ file, onProgress }) => {
    const form = new FormData();
    form.append("excel", file, file.name);
    form.append("admin_id", adminId);
    return upload("/admin/home/upload_students_excel.php", form, { onProgress });
  });
};

// status: "now" (new package, level and group now), "later" (new package,
// placed later) or "GL" (a level left on a package they already have).
export const useAddSubscription = () => {
  const { adminId } = useAuth();
  return useListMutation(
    (body) => post("/admin/subscription/make_new_server_subscription.php", { ...body, admin_id: adminId }),
    (v) => [["student", String(v.student_id)], ["groups"]]
  );
};

export const useAddPayment = () => {
  const { adminId } = useAuth();
  return useListMutation(
    ({ studentId, amount }) =>
      post("/admin/home/add_payment_to_package_new_server.php", {
        student_id: studentId,
        admin_id: adminId,
        payed: amount,
      }),
    (v) => [["student", String(v.studentId)]]
  );
};

// Moves the student's active subscription to another group.
export const useUpdateStudentGroup = () => {
  const { adminId } = useAuth();
  return useListMutation(
    ({ studentId, groupId }) =>
      post("/admin/subscription/update_student_group.php", {
        admin_id: adminId,
        group_id: groupId,
        student_id: studentId,
      }),
    (v) => [["student", String(v.studentId)], ["groups"], ["group-students"]]
  );
};
