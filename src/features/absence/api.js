import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { get, post, rows } from "@/lib/http";
import { useAuth } from "@/features/auth/AuthContext";
import { isSuperAdmin } from "@/features/auth/roles";

/* ------------------------------------------------------------------ *
 * Absence list: every group with its sessions and whether attendance
 * was taken for each one.
 * ------------------------------------------------------------------ */

// The UI tab, and what the endpoint expects: finished=0 is current,
// finished=1 is previous, nothing is all.
const FINISHED = { current: 0, previous: 1 };

// The endpoint lists sessions newest first, so "Session 1" was the latest
// one. They are put in the order they happened.
const bySessionOrder = (a, b) =>
  String(a.day_created || "").localeCompare(String(b.day_created || "")) ||
  Number(a.session_id || 0) - Number(b.session_id || 0);

export function useGroupAbsence(status) {
  const { admin, adminId, branchId } = useAuth();
  const superAdmin = isSuperAdmin(admin);
  return useQuery({
    queryKey: ["absence", "groups", { status, branchId: superAdmin ? "all" : branchId }],
    enabled: !!adminId,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const body = {};
      if (status in FINISHED) body.finished = FINISHED[status];
      // Super admins see every branch; everyone else their current branch.
      if (!superAdmin) body.branch_id = branchId;
      const list = rows(await post("/admin/groups/select_group_absence.php", body, { signal }));
      return list.map((g) => ({
        ...g,
        group_sessions: [...(Array.isArray(g.group_sessions) ? g.group_sessions : [])].sort(bySessionOrder),
      }));
    },
  });
}

// Today's absent students in one branch, fetched when someone exports.
export function useFetchTodayAbsence() {
  const qc = useQueryClient();
  return useCallback(
    (branchId) =>
      qc.fetchQuery({
        queryKey: ["absence", "today", branchId],
        staleTime: 0,
        queryFn: async () => rows(await post("/admin/absence/select_absent_by_branch.php", { branch_id: branchId })),
      }),
    [qc]
  );
}

/* ------------------------------------------------------------------ *
 * Absence filter: every recorded absence, by branch / round / date.
 * ------------------------------------------------------------------ */

// admin/v2/filter_absence.php is the same list with the round joined through
// the group (the old file repeats every absence once per round in its
// branch). Until it is uploaded, the old file answers instead.
let v2Missing = false;

async function filterAbsence(params, signal) {
  if (!v2Missing) {
    try {
      const data = await get("/admin/v2/filter_absence.php", params, { signal });
      // A host can answer a missing file with an HTML page and a 200.
      if (data && typeof data === "object" && Array.isArray(data.message)) return data;
      v2Missing = true;
    } catch (err) {
      if (signal?.aborted) throw err;
      // Missing (404), or failing on this server: use the old file, which
      // still answers, rather than show an error.
      v2Missing = true;
    }
  }
  return get("/admin/absence/filter_absence.php", params, { signal });
}

const absenceParams = ({ branchId, roundId, date }) => {
  const p = {};
  if (branchId) p.branch_id = branchId;
  if (roundId) p.round_id = roundId;
  if (date) p.date = date;
  return p;
};

export function useFilteredAbsence({ branchId, roundId, date, page, limit }) {
  return useQuery({
    queryKey: ["absence", "filter", { branchId, roundId, date, page, limit }],
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const data = await filterAbsence({ ...absenceParams({ branchId, roundId, date }), page, limit }, signal);
      return {
        rows: rows(data),
        total: parseInt(data?.total, 10) || 0,
      };
    },
  });
}

// Every absence matching the filters (not just the page on screen), for the
// Excel export.
export function useFetchAllFilteredAbsence() {
  const qc = useQueryClient();
  return useCallback(
    ({ branchId, roundId, date, total }) =>
      qc.fetchQuery({
        queryKey: ["absence", "filter", "all", { branchId, roundId, date, total }],
        staleTime: 0,
        queryFn: async () =>
          rows(
            await filterAbsence({
              ...absenceParams({ branchId, roundId, date }),
              page: 1,
              limit: Math.max(total || 0, 1),
            })
          ),
      }),
    [qc]
  );
}
