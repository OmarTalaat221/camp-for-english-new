import { useQuery } from "@tanstack/react-query";
import { get, post, rows } from "@/lib/http";

// Reference lists many screens share. They rarely change, so they stay
// cached for the session instead of being fetched by every screen.
const LONG = { staleTime: 10 * 60 * 1000 };

export const useBranches = (enabled = true) =>
  useQuery({
    queryKey: ["branches"],
    queryFn: async () => rows(await get("/admin/branches/select_branch.php")),
    enabled,
    ...LONG,
  });

export const useActiveTracks = (enabled = true) =>
  useQuery({
    queryKey: ["tracks", "active"],
    queryFn: async () => rows(await get("/admin/tracks/select_active_tracks.php")),
    enabled,
    ...LONG,
  });

export const useRounds = (branchId) =>
  useQuery({
    queryKey: ["rounds", branchId],
    queryFn: async () => rows(await post("/admin/round/select_round.php", { branch_id: branchId })),
    enabled: !!branchId,
    ...LONG,
  });

export const useLevels = (enabled = true) =>
  useQuery({
    queryKey: ["levels"],
    queryFn: async () => rows(await get("/admin/content/select_levels.php")),
    enabled,
    ...LONG,
  });
