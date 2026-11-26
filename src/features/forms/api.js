import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, get, post, rows } from "@/lib/http";

// The question types create_form.php stores and the student app answers.
// Choice types carry a list of options; the others don't.
export const QUESTION_TYPES = [
  { value: "text", label: "Text answer" },
  { value: "single_choice", label: "Single choice" },
  { value: "multiple_choice", label: "Multiple choice" },
  { value: "rate", label: "Rating" },
];
export const typeLabel = (t) => QUESTION_TYPES.find((q) => q.value === t)?.label || t || "-";
export const isChoiceType = (t) => t === "single_choice" || t === "multiple_choice";

export const isRequired = (q) => q?.is_required === true || String(q?.is_required) === "1";

// Some list endpoints answer an empty list as { status: "error", message: [] }.
// That is "nothing yet", not a failure.
const emptyListIsFine = (err) => {
  if (err instanceof ApiError && Array.isArray(err.payload?.message)) return [];
  throw err;
};

// Every form with the levels it is linked to. get_all_forms answers "error"
// with [] when there are no forms yet, which is an empty list here.
export const useForms = () =>
  useQuery({
    queryKey: ["forms", "list"],
    queryFn: async ({ signal }) => {
      const list = await get("/admin/forms/get_all_forms.php", undefined, { signal })
        .then(rows)
        .catch(emptyListIsFine);
      return list.map((f) => ({ ...f, levels: Array.isArray(f.levels) ? f.levels : [] }));
    },
  });

// One form with its questions (and each choice question's options).
export const useForm = (formId) =>
  useQuery({
    queryKey: ["forms", "one", String(formId)],
    enabled: !!formId,
    queryFn: async ({ signal }) => {
      const data = await post("/admin/forms/get_form.php", { form_id: formId }, { signal });
      const form = data?.data || {};
      return { ...form, questions: Array.isArray(form.questions) ? form.questions : [] };
    },
  });

// Students who answered a form at one level. The endpoint groups rows by
// student only when they are next to each other, so a student can appear
// twice; keep the first.
export const useFormResponses = (formId, levelId) =>
  useQuery({
    queryKey: ["forms", "responses", String(formId), String(levelId)],
    enabled: !!formId && !!levelId,
    queryFn: async ({ signal }) => {
      const list = await post(
        "/admin/forms/get_all_students_responses.php",
        { form_id: formId, level_id: levelId },
        { signal }
      )
        .then(rows)
        .catch(emptyListIsFine);
      const seen = new Set();
      return list.filter((s) => {
        const id = String(s.student_id);
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      });
    },
  });

// Every form response one student sent, each with its answers.
export const useStudentResponses = (studentId) =>
  useQuery({
    queryKey: ["forms", "student-responses", String(studentId)],
    enabled: !!studentId,
    queryFn: async ({ signal }) => {
      const data = await post("/admin/forms/get_one_student_responses.php", { student_id: studentId }, { signal });
      return Array.isArray(data?.data) ? data.data : [];
    },
  });

/* ------------------------------------------------------------------ *
 * Writes
 * ------------------------------------------------------------------ */

export const useAssignFormLevel = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ formId, levelId }) =>
      post("/admin/forms/assign_form_level.php", { form_id: formId, level_id: levelId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["forms", "list"] }),
  });
};

// Body as create_form.php reads it: form_name, and per question
// question_text, question_type, is_required and (choice types) choices as
// plain strings.
export const useCreateForm = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ name, questions }) =>
      post("/admin/forms/create_form.php", {
        form_name: name,
        questions: questions.map((q) => ({
          question_text: q.question_text,
          question_type: q.question_type,
          is_required: q.is_required,
          choices: isChoiceType(q.question_type) ? q.choices : [],
        })),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["forms", "list"] }),
  });
};
