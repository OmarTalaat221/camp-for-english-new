import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post, rows } from "@/lib/http";

export const isActiveTrack = (track) => Number(track?.status) !== 0;

// Every track, active or not. (The shared `useActiveTracks` lookup only has the
// active ones.) The Levels screen uses this list too, as the old one did.
export const useTracks = (enabled = true) =>
  useQuery({
    queryKey: ["tracks", "all"],
    enabled,
    staleTime: 60 * 1000,
    queryFn: async ({ signal }) => rows(await get("/admin/tracks/select_tracks.php", undefined, { signal })),
  });

// Flips a track between active (1) and inactive (0). Refreshes both track
// lists, since the active one feeds the "create group" form.
export const useSetTrackStatus = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ trackId, active }) =>
      post("/admin/tracks/update_tracks.php", { track_id: trackId, status: active ? 1 : 0 }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tracks"] }),
  });
};
