import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post, rows } from "@/lib/http";
import { useAuth } from "@/features/auth/AuthContext";

// Every finance read sits under ["finance", ...], so a write can refresh the
// whole section in one call (the totals above a table move with it).
const FINANCE = ["finance"];

/* ------------------------------------------------------------------ *
 * Expenses / refunds and the grouped figures above them
 * ------------------------------------------------------------------ */

// `filter` is { from, to, branch_id }, each null when unset, exactly what the
// old screens sent: the endpoints treat a missing value as "everything".
export const useExpenses = (filter) =>
  useQuery({
    queryKey: ["finance", "expenses", filter],
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const data = await post("/admin/Expenses/get_expenses.php", filter, { signal });
      return { rows: rows(data), total: Number(data?.total) || 0 };
    },
  });

export const useRefunds = (filter) =>
  useQuery({
    queryKey: ["finance", "refunds", filter],
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const data = await post("/admin/refunds/get_refund.php", filter, { signal });
      return { rows: rows(data), total: Number(data?.total) || 0 };
    },
  });

export const useFinanceSummary = (filter) =>
  useQuery({
    queryKey: ["finance", "summary", filter],
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) => post("/admin/dashboard/finance_summary.php", filter, { signal }),
  });

export const useBranchStudents = (branchId) =>
  useQuery({
    queryKey: ["finance", "branch-students", branchId],
    enabled: !!branchId,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => rows(await post("/admin/branches/select_branch_students.php", { branch_id: branchId })),
  });

const useFinanceMutation = (fn) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: FINANCE }),
  });
};

export const useSaveExpense = () => {
  const { adminId } = useAuth();
  return useFinanceMutation(({ id, values }) =>
    id
      ? post("/admin/Expenses/edit_expenses.php", { ...values, expenses_id: id })
      : post("/admin/Expenses/add_expenses.php", { ...values, admin_id: adminId })
  );
};

export const useDeleteExpense = () =>
  useFinanceMutation((id) => post("/admin/Expenses/delete_expenses.php", { expenses_id: id }));

export const useSaveRefund = () => {
  const { adminId } = useAuth();
  return useFinanceMutation(({ id, values }) =>
    id
      ? post("/admin/refunds/edit_refund.php", { ...values, refunds_id: id })
      : post("/admin/refunds/add_refund.php", { ...values, admin_id: adminId })
  );
};

export const useDeleteRefund = () =>
  useFinanceMutation((id) => post("/admin/refunds/delete_refund.php", { refunds_id: id }));

/* ------------------------------------------------------------------ *
 * Debtors
 * ------------------------------------------------------------------ */

export const useDebtors = () =>
  useQuery({
    queryKey: ["finance", "debtors"],
    queryFn: async ({ signal }) => rows(await get("/admin/home/select_debt.php", undefined, { signal })),
  });

// { student_total_payment, student_payed, student_remaining_money, payment_data[] }
export const useStudentMoney = (studentId) =>
  useQuery({
    queryKey: ["finance", "student-money", String(studentId)],
    enabled: !!studentId,
    queryFn: async ({ signal }) => {
      const data = await post("/admin/home/select_student_package_money.php", { student_id: studentId }, { signal });
      return data?.message && typeof data.message === "object" ? data.message : {};
    },
  });

export const useAddPayment = () => {
  const { adminId } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ studentId, amount }) =>
      post("/admin/home/add_payment_to_package_new_server.php", {
        student_id: studentId,
        admin_id: adminId,
        payed: amount,
      }),
    onSuccess: (_, { studentId }) => {
      qc.invalidateQueries({ queryKey: FINANCE });
      // The student's profile shows the same payments.
      qc.invalidateQueries({ queryKey: ["student", String(studentId)] });
    },
  });
};

// select_debt.php takes several seconds, so the student is taken off the
// cached list as soon as the server says yes, instead of after the refetch.
export const useResetDebtor = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (studentId) => post("/admin/home/reset_student_data.php", { student_id: studentId }),
    onSuccess: (_, studentId) => {
      qc.setQueryData(["finance", "debtors"], (list) =>
        Array.isArray(list) ? list.filter((d) => String(d.student_id) !== String(studentId)) : list
      );
      qc.invalidateQueries({ queryKey: FINANCE });
    },
  });
};

/* ------------------------------------------------------------------ *
 * Branch payments
 * ------------------------------------------------------------------ */

// The branch row with its totals and its students' payments (branch_depts).
export const useBranchPayments = (branchId) =>
  useQuery({
    queryKey: ["finance", "branch", String(branchId)],
    enabled: !!branchId,
    queryFn: async ({ signal }) => {
      const data = await post("/admin/branches/branch_payments.php", { branch_id: branchId }, { signal });
      return rows(data)[0] || null;
    },
  });
