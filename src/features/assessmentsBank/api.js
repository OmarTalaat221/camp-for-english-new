import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, get, post, rows } from "@/lib/http";

const ROOT = "assessmentsBank";

/* ------------------------------------------------------------------ *
 * Question banks. Three tables share one shape (question_text,
 * question_answers joined by //CAMP//, question_valid_answer as the text of
 * the right answer, question_image / question_audio / question_pdf):
 *   level      level_questions    the level's final exam
 *   section    section_questions  a section's exam
 *   placement  Questions          the placement test
 * Every question is multiple choice with one correct answer; that is the
 * only type the PHP stores.
 * ------------------------------------------------------------------ */

export const ANSWER_SEP = "//CAMP//";

export const BANKS = {
  level: {
    scopeField: "level_id",
    list: (scopeId, signal) => post("/admin/questions_content/get_level_questions.php", { level_id: scopeId }, { signal }),
    add: "/admin/questions_content/add_level_questions.php",
    edit: "/admin/questions_content/edit_level_question.php",
    remove: "/admin/questions_content/delete_level_question.php",
  },
  section: {
    scopeField: "section_id",
    list: (scopeId, signal) =>
      post("/admin/questions_content/get_section_question.php", { section_id: scopeId }, { signal }),
    add: "/admin/questions_content/add_section_questions.php",
    edit: "/admin/questions_content/edit_section_question.php",
    remove: "/admin/questions_content/delete_section_question.php",
  },
  placement: {
    scopeField: null,
    list: (_scopeId, signal) => get("/admin/questions_content/get_exam_question.php", undefined, { signal }),
    add: "/admin/questions_content/add_exam_questions.php",
    edit: "/admin/questions_content/edit_exam_question.php",
    remove: "/admin/questions_content/delete_exam_questions.php",
  },
};

export const splitAnswers = (q) =>
  String(q?.question_answers || "")
    .split(ANSWER_SEP)
    .filter((a) => a !== "");

const questionsKey = (bank, scopeId) => [ROOT, "questions", bank, String(scopeId ?? "all")];

export const useQuestions = (bank, scopeId) =>
  useQuery({
    queryKey: questionsKey(bank, scopeId),
    enabled: bank === "placement" || !!scopeId,
    queryFn: async ({ signal }) => rows(await BANKS[bank].list(scopeId, signal)),
  });

// values: { question_id?, question_text, question_answers, question_valid_answer,
//           question_image, question_audio, question_pdf? }
export const useSaveQuestion = (bank, scopeId) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values) => {
      const cfg = BANKS[bank];
      if (values.question_id) {
        // The edit endpoints write question_audio too, so it is always sent
        // (the old screens left it out, which wiped the question's audio).
        // They never touch question_pdf.
        return post(cfg.edit, {
          question_id: values.question_id,
          question_text: values.question_text,
          question_image: values.question_image || "",
          question_answers: values.question_answers,
          question_valid_answer: values.question_valid_answer,
          question_audio: values.question_audio || "",
        });
      }
      const body = {
        question_text: values.question_text,
        question_image: values.question_image || "",
        question_answers: values.question_answers,
        question_valid_answer: values.question_valid_answer,
        question_audio: values.question_audio || "",
        question_pdf: values.question_pdf || "",
      };
      if (cfg.scopeField) body[cfg.scopeField] = scopeId;
      return post(cfg.add, body);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: questionsKey(bank, scopeId) }),
  });
};

export const useDeleteQuestion = (bank, scopeId) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (questionId) => post(BANKS[bank].remove, { question_id: questionId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: questionsKey(bank, scopeId) }),
  });
};

/* ------------------------------------------------------------------ *
 * Names for breadcrumbs.
 * ------------------------------------------------------------------ */

export const useLevelSections = (levelId) =>
  useQuery({
    queryKey: [ROOT, "sections", String(levelId)],
    enabled: !!levelId,
    staleTime: 5 * 60 * 1000,
    queryFn: async ({ signal }) => rows(await post("/admin/content/select_sections.php", { level_id: levelId }, { signal })),
  });

/* ------------------------------------------------------------------ *
 * Placement test attachment. The table holds one row: saving deletes every
 * row and inserts the new one.
 * ------------------------------------------------------------------ */

export const usePlacementAttachments = () =>
  useQuery({
    queryKey: [ROOT, "placement-attachments"],
    queryFn: async ({ signal }) => rows(await get("/admin/content/select_placement_test_attach.php", undefined, { signal })),
  });

export const useSavePlacementAttachment = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ type, link }) =>
      post("/admin/content/add_edit_placement_test_attach.php", { exam_attach_type: type, exam_attach_link: link }),
    onSuccess: () => qc.invalidateQueries({ queryKey: [ROOT, "placement-attachments"] }),
  });
};

/* ------------------------------------------------------------------ *
 * Analysis title. One row in `analysis_test`; the student app shows its
 * text while `show` is "1". Both writes apply to every row (WHERE 1).
 * ------------------------------------------------------------------ */

export const useAnalysisTitles = () =>
  useQuery({
    queryKey: [ROOT, "analysis"],
    // The PHP ignores the body; the old screen sent analysis_id "1".
    queryFn: async ({ signal }) =>
      rows(await post("/admin/questions_content/select_analysis_question.php", { analysis_id: "1" }, { signal })),
  });

export const useSaveAnalysisTitle = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (text) => post("/admin/questions_content/add_analysis_question.php", { text }),
    onSuccess: () => qc.invalidateQueries({ queryKey: [ROOT, "analysis"] }),
  });
};

export const useToggleAnalysisTitle = () => {
  const qc = useQueryClient();
  return useMutation({
    // The PHP only checks that analysis_id is set, then flips every row.
    mutationFn: (analysisId) =>
      post("/admin/questions_content/show_hide_analysis_text.php", { analysis_id: String(analysisId || "1") }),
    onSuccess: () => qc.invalidateQueries({ queryKey: [ROOT, "analysis"] }),
  });
};

/* ------------------------------------------------------------------ *
 * A level's students: who took the level exam, and who is subscribed.
 * ------------------------------------------------------------------ */

const levelKey = (levelId, ...rest) => [ROOT, "level", String(levelId), ...rest];

export const useLevelExamResults = (levelId) =>
  useQuery({
    queryKey: levelKey(levelId, "exam-results"),
    enabled: !!levelId,
    queryFn: async ({ signal }) =>
      rows(await post("/admin/level_exam/select_student_solved_exam.php", { level_id: levelId }, { signal })),
  });

export const useLevelEnrolled = (levelId, enabled = true) =>
  useQuery({
    queryKey: levelKey(levelId, "enrolled"),
    enabled: !!levelId && enabled,
    queryFn: async ({ signal }) =>
      rows(await post("/admin/home/select_student_by_level.php", { level_id: levelId }, { signal })),
  });

export const useResetExamScore = (levelId) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (row) =>
      post("/admin/level_exam/reset_student_exam_level.php", {
        level_id: levelId,
        score_id: row.score_id,
        student_id: row.student_id,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: levelKey(levelId) }),
  });
};

export const usePauseSubscription = (levelId) => {
  const qc = useQueryClient();
  return useMutation({
    // The PHP flips `pused` between 0 and 1 for this student and level.
    mutationFn: (studentId) =>
      post("/admin/home/pused_subscription.php", { level_id: levelId, student_id: studentId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: levelKey(levelId, "enrolled") }),
  });
};

export const useStudentExamAnswers = (levelId, studentId) =>
  useQuery({
    queryKey: levelKey(levelId, "answers", String(studentId)),
    enabled: !!levelId && !!studentId,
    queryFn: async ({ signal }) => {
      try {
        return rows(
          await post(
            "/admin/level_exam/select_solved_exam_level_questions.php",
            { level_id: levelId, student_id: studentId },
            { signal }
          )
        );
      } catch (err) {
        // "not_found" is how the PHP says the student has no saved answers.
        if (err instanceof ApiError && err.message === "not_found") return [];
        throw err;
      }
    },
  });
