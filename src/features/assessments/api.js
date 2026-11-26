import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post } from "@/lib/http";
import { useAuth } from "@/features/auth/AuthContext";

// The assessment endpoints answer { status, message, data } with the payload
// in `data` (unlike most of the API, which uses `message`).
const dataOf = (res) => res?.data;
const listOf = (res) => (Array.isArray(res?.data) ? res.data : []);

export const useAssessmentContext = (studentId) =>
  useQuery({
    queryKey: ["assessments", "context", String(studentId)],
    enabled: !!studentId,
    queryFn: async () =>
      dataOf(await get("/admin/assessments/select_assessment_context.php", { student_id: studentId })) || {},
  });

export const useStudentAssessments = (studentId) =>
  useQuery({
    queryKey: ["assessments", "list", String(studentId)],
    enabled: !!studentId,
    queryFn: async () =>
      listOf(await get("/admin/assessments/select_student_assessments.php", { student_id: studentId })),
  });

export const useLevelGroups = (levelId) =>
  useQuery({
    queryKey: ["assessments", "level-groups", String(levelId)],
    // A group not linked to a level has level_id "0"; the PHP answers that
    // with "level_id is required", so there is nothing to ask for.
    enabled: !!levelId && String(levelId) !== "0",
    queryFn: async () => listOf(await get("/admin/assessments/select_level_groups.php", { level_id: levelId })),
  });

// `ageType` is undefined until the student's context has loaded. Once it has,
// an empty age type is still sent (as the old screen did), which the PHP reads
// as "every active template".
export const useTemplates = (ageType, levelId, enabled = true) =>
  useQuery({
    queryKey: ["assessments", "templates", ageType || "", String(levelId || "")],
    enabled: enabled && ageType !== undefined,
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const params = { age_type: ageType || "" };
      if (levelId) params.level_id = levelId;
      return listOf(await get("/admin/assessments/select_templates.php", params));
    },
  });

export const useSaveAssessment = (studentId) => {
  const { adminId } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ assessmentId, ...p }) =>
      assessmentId
        ? post("/admin/assessments/edit_student_assessment.php", {
            assessment_id: assessmentId,
            data: p.values,
            schema: p.schema,
            status: p.status,
            level_id: p.levelId,
            group_id: p.groupId,
            admin_id: adminId,
          })
        : post("/admin/assessments/add_student_assessment.php", {
            student_id: studentId,
            template_id: p.templateId,
            copied_from_id: p.copiedFromId || 0,
            data: p.values,
            schema: p.schema,
            status: p.status,
            level_id: p.levelId,
            group_id: p.groupId,
            teacher_name: p.teacherName || "",
            admin_id: adminId,
          }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["assessments", "list", String(studentId)] }),
  });
};

export const useDeleteAssessment = (studentId) => {
  const { adminId } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (assessmentId) =>
      post("/admin/assessments/delete_student_assessment.php", { assessment_id: assessmentId, admin_id: adminId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["assessments", "list", String(studentId)] }),
  });
};
