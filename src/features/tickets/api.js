import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post, rows } from "@/lib/http";

export const hasReply = (t) => !!String(t?.question_replay ?? "").trim();

// Every student question ("ticket"), with the student's name, email and
// phone, and the level of their latest active subscription.
export const useTickets = () =>
  useQuery({
    queryKey: ["tickets"],
    queryFn: async ({ signal }) =>
      rows(await get("/admin/students_questions/select_student_questions.php", undefined, { signal })),
  });

// There is no single-ticket endpoint, so a ticket opened by link is found
// in the list (usually already cached by the list screen).
export const useTicket = (ticketId) => {
  const query = useTickets();
  const ticket = (query.data || []).find((t) => String(t.question_id) === String(ticketId)) || null;
  return { ...query, ticket };
};

// Saves the reply. A ticket holds one reply, so sending again replaces it.
export const useReplyToTicket = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ticketId, reply }) =>
      post("/admin/students_questions/add_question_replay.php", {
        question_id: ticketId,
        question_replay: reply,
      }),
    onSuccess: (_, { ticketId, reply }) => {
      // Show the reply at once, then refetch to be sure.
      qc.setQueryData(["tickets"], (list) =>
        Array.isArray(list)
          ? list.map((t) => (String(t.question_id) === String(ticketId) ? { ...t, question_replay: reply } : t))
          : list
      );
      qc.invalidateQueries({ queryKey: ["tickets"] });
    },
  });
};
