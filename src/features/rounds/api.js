import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, post, rows } from "@/lib/http";
import { useAuth } from "@/features/auth/AuthContext";

/* ------------------------------------------------------------------ *
 * Reads
 * ------------------------------------------------------------------ */

// The groups endpoint pages with a default of ten, so a round with more than
// ten groups silently lost the rest. Everything here needs the whole round.
export const GROUP_PAGE_SIZE = 1000;

// select_groups_by_round.php answers an empty round with
// { status: "error", message: "No groups found" }. That is an empty list,
// not a failure.
export async function fetchRoundGroups(adminId, roundId, signal) {
  try {
    return rows(
      await post(
        "/admin/groups/select_groups_by_round.php",
        { admin_id: adminId, round_id: roundId, page: 1, limit: GROUP_PAGE_SIZE },
        { signal }
      )
    );
  } catch (err) {
    if (err instanceof ApiError && /no groups found/i.test(err.message)) return [];
    throw err;
  }
}

export const useRoundGroups = (roundId) => {
  const { adminId } = useAuth();
  return useQuery({
    queryKey: ["rounds", "groups", String(roundId)],
    enabled: !!roundId && !!adminId,
    queryFn: ({ signal }) => fetchRoundGroups(adminId, roundId, signal),
  });
};

/* ------------------------------------------------------------------ *
 * Round CRUD. The shared ["rounds", branchId] list (common/lookups) is the
 * one the Rounds page reads, so every write refreshes it.
 * ------------------------------------------------------------------ */

const useRoundMutation = (fn) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rounds"] });
      qc.invalidateQueries({ queryKey: ["groups"] });
    },
  });
};

export const useAddRound = (branchId) =>
  useRoundMutation((roundName) =>
    post("/admin/round/add_round.php", { round_name: roundName, branch_id: branchId })
  );

export const useEditRound = (branchId) =>
  useRoundMutation(({ roundId, roundName }) =>
    post("/admin/round/edit_round.php", { round_id: roundId, round_name: roundName, branch_id: branchId })
  );

export const useFinishRound = () =>
  useRoundMutation((roundId) => post("/admin/round/finish_round.php", { round_id: roundId }));

export const useDeleteRound = () =>
  useRoundMutation((roundId) => post("/admin/round/delete_round.php", { round_id: roundId }));

/* ------------------------------------------------------------------ *
 * Upgrades. These move real students.
 * ------------------------------------------------------------------ */

// One pairing per old group: "old_group**new_group**new_level", joined by
// "**camp**" — the exact format upgrade_all_rounds.php splits on.
export const upgradePayload = (pairs) =>
  pairs.map((p) => `${p.oldGroupId}**${p.newGroupId}**${p.levelId ?? ""}`).join("**camp**");

// upgrade_all_rounds.php answers "success", "partial_success" or "failed",
// each with the per-group details. lib/http turns anything but "success" into
// an ApiError, so the server's own reply is taken back out of it here: every
// screen shows the result (and offers the report) whatever the outcome.
export const useUpgradeGroups = () => {
  const { adminId } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (pairs) => {
      if (!adminId) throw new Error("Could not read the signed-in admin. Please sign in again.");
      const body = { data: upgradePayload(pairs), admin_id: adminId };
      try {
        return await post("/admin/subscription/upgrade_all_rounds.php", body);
      } catch (err) {
        if (err instanceof ApiError && err.payload && typeof err.payload === "object") return err.payload;
        throw err;
      }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["rounds"] });
      qc.invalidateQueries({ queryKey: ["groups"] });
      qc.invalidateQueries({ queryKey: ["group-students"] });
      qc.invalidateQueries({ queryKey: ["students"] });
      qc.invalidateQueries({ queryKey: ["branch-students"] });
    },
  });
};

// create_auto_groups.php is NOT a read: it creates the missing next-level
// groups (and their level assignment) every time it runs. It also ignores the
// body and works on a round pair fixed in the PHP. So it is a mutation the
// admin starts on purpose, never a query that runs when the page opens.
export const useAutoPairings = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (roundId) => {
      // The old screen sent { round_id }; the PHP reads current_round_id /
      // new_round_id but then overwrites both, so the body changes nothing.
      const data = await post("/admin/subscription/create_auto_groups.php", { round_id: roundId });
      if (data && data.error) throw new Error(String(data.error));
      return Array.isArray(data?.data) ? data.data : [];
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["groups"] }),
  });
};
