import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post, rows } from "@/lib/http";

// These three endpoints return everything in one go (no paging on the
// server), so the screens filter and page in the browser.

export const useAllNotes = () =>
  useQuery({
    queryKey: ["notes", "all"],
    staleTime: 60 * 1000,
    queryFn: async () => rows(await get("/admin/complains_exceptions/select_complains_exceptions.php")),
  });

export const useFeedback = () =>
  useQuery({
    queryKey: ["feedback"],
    staleTime: 60 * 1000,
    queryFn: async () => rows(await get("/admin/home/select_feedback.php")),
  });

// Flips a feedback between shown and hidden in the app.
export const useToggleFeedback = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (feedbackId) => post("/admin/home/show_hide_feedback.php", { feedback_id: feedbackId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["feedback"] }),
  });
};

export const usePlaceRatings = () =>
  useQuery({
    queryKey: ["place-ratings"],
    staleTime: 60 * 1000,
    queryFn: async () => rows(await get("/admin/home/get_place_rate.php")),
  });
