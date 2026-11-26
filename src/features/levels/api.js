import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, get, post, rows } from "@/lib/http";
import { uploadMedia } from "@/lib/media";

/* ------------------------------------------------------------------ *
 * Links to screens other features own.
 * ------------------------------------------------------------------ */

export const levelPaths = {
  list: "/levels",
  sections: (levelId) => `/levels/${levelId}/sections`,
  section: (levelId, sectionId, tab = "videos") => `/levels/${levelId}/sections/${sectionId}/${tab}`,
  // Owned by the questions/exams port.
  questions: (levelId) => `/levels/${levelId}/questions`,
  sectionQuestions: (levelId, sectionId) => `/levels/${levelId}/sections/${sectionId}/questions`,
  students: (levelId) => `/levels/${levelId}/students`,
  // Owned by the forms port. Old path: /forms_students_repsonse/:formId/:levelId.
  formResponses: (formId, levelId) => `/forms/${formId}/responses/${levelId}`,
};

const truthy = (v) => v === true || v === 1 || v === "1";
export const isLevelHidden = (level) => truthy(level?.hidden);
export const isLevelExamShown = (level) => truthy(level?.show_exam_status);
export const isSectionExamShown = (section) => truthy(section?.exam_status);
export const isVideoHidden = (video) => truthy(video?.hidden);

const extOf = (url = "") => String(url).split("?")[0].split(".").pop().toLowerCase();
export const isPresentation = (url) => ["ppt", "pptx"].includes(extOf(url));

/* ------------------------------------------------------------------ *
 * Levels
 * ------------------------------------------------------------------ */

// Same key and endpoint as the shared `useLevels` lookup, so a change here
// refreshes every level picker too. This screen wants it fresher, though.
export const useLevelList = () =>
  useQuery({
    queryKey: ["levels"],
    staleTime: 30 * 1000,
    queryFn: async () => rows(await get("/admin/content/select_levels.php")),
  });

export const useLevel = (levelId) => {
  const query = useLevelList();
  const level = (query.data || []).find((l) => String(l.level_id) === String(levelId)) || null;
  return { ...query, level };
};

// Forms linked to a level. The endpoint answers "error" with an empty list
// when there are none, which is not a failure.
export const useLevelForms = (levelId) =>
  useQuery({
    queryKey: ["levels", "forms", String(levelId)],
    enabled: !!levelId,
    queryFn: async ({ signal }) => {
      try {
        return rows(await post("/admin/forms/get_form_by_levels.php", { level_id: levelId }, { signal }));
      } catch (err) {
        if (err instanceof ApiError && Array.isArray(err.payload?.message)) return [];
        throw err;
      }
    },
  });

const useInvalidating = (fn, keys) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => keys.forEach((queryKey) => qc.invalidateQueries({ queryKey })),
  });
};

// The old form also sent `max_students`; add_levels.php never reads it.
export const useAddLevel = () =>
  useInvalidating(
    ({ name, description, trackId }) =>
      post("/admin/content/add_levels.php", {
        level_name: name,
        level_description: description || "",
        track_id: trackId,
      }),
    [["levels"]]
  );

export const useDeleteLevel = () =>
  useInvalidating((levelId) => post("/admin/content/delete_level.php", { level_id: levelId }), [["levels"]]);

// Both endpoints flip the current value; they take no target state.
export const useToggleLevel = () =>
  useInvalidating((levelId) => post("/admin/content/show_hide_level.php", { level_id: levelId }), [["levels"]]);

export const useToggleLevelExam = () =>
  useInvalidating(
    (levelId) => post("/admin/content/show_hide_level_questions.php", { level_id: levelId }),
    [["levels"]]
  );

// The old screens only ever saved PDF attachments (their voice option was
// switched off), so the type is always "pdf".
export const useSetLevelExamAttachment = () =>
  useInvalidating(
    async ({ levelId, file, onProgress }) => {
      const link = await uploadMedia("file", file, { onProgress });
      return post("/admin/content/add_edit_level_exam_attach.php", {
        level_id: levelId,
        exam_attach_type: "pdf",
        exam_attach_link: link,
      });
    },
    [["levels"]]
  );

/* ------------------------------------------------------------------ *
 * Sections
 * ------------------------------------------------------------------ */

const sectionsKey = (levelId) => ["levels", String(levelId), "sections"];

export const useSections = (levelId) =>
  useQuery({
    queryKey: sectionsKey(levelId),
    enabled: !!levelId,
    queryFn: async ({ signal }) =>
      rows(await post("/admin/content/select_sections.php", { level_id: levelId }, { signal })),
  });

export const useSection = (levelId, sectionId) => {
  const query = useSections(levelId);
  const section = (query.data || []).find((s) => String(s.section_id) === String(sectionId)) || null;
  return { ...query, section };
};

export const useAddSection = (levelId) =>
  useInvalidating(
    (name) => post("/admin/content/add_section.php", { level_id: levelId, section_name: name }),
    [sectionsKey(levelId)]
  );

export const useEditSection = (levelId) =>
  useInvalidating(
    ({ sectionId, name }) => post("/admin/content/edit_section.php", { section_id: sectionId, section_name: name }),
    [sectionsKey(levelId)]
  );

export const useDeleteSection = (levelId) =>
  useInvalidating(
    (sectionId) => post("/admin/content/delete_section.php", { section_id: sectionId }),
    [sectionsKey(levelId)]
  );

// The old screen also sent the new `exam_status`; the endpoint ignores it and
// flips the current value.
export const useToggleSectionExam = (levelId) =>
  useInvalidating(
    (sectionId) => post("/admin/content/show_hide_exam_section.php", { section_id: sectionId }),
    [sectionsKey(levelId)]
  );

export const useSetSectionExamAttachment = (levelId) =>
  useInvalidating(
    async ({ sectionId, file, onProgress }) => {
      const link = await uploadMedia("file", file, { onProgress });
      return post("/admin/content/add_edit_section_exam_attach.php", {
        section_id: sectionId,
        exam_attach_type: "pdf",
        exam_attach_link: link,
      });
    },
    [sectionsKey(levelId)]
  );

/* ------------------------------------------------------------------ *
 * Section content: videos, files (PDF + PowerPoint), voices
 * ------------------------------------------------------------------ */

const contentKey = (sectionId, kind) => ["sections", String(sectionId), kind];

const useSectionList = (sectionId, kind, path) =>
  useQuery({
    queryKey: contentKey(sectionId, kind),
    enabled: !!sectionId,
    queryFn: async ({ signal }) => rows(await post(path, { section_id: sectionId }, { signal })),
  });

export const useVideos = (sectionId) => useSectionList(sectionId, "videos", "/admin/content/select_videos.php");
export const usePdfs = (sectionId) => useSectionList(sectionId, "pdfs", "/admin/content/select_pdfs.php");
export const useVoices = (sectionId) => useSectionList(sectionId, "voices", "/admin/content/select_voices.php");

// Videos. A new thumbnail is uploaded first, then the row is saved.
export const useSaveVideo = (sectionId) =>
  useInvalidating(
    async ({ video, values, image, onProgress }) => {
      const imageLink = image ? await uploadMedia("image", image, { onProgress }) : video?.video_image_link || "";
      const body = {
        video_title: values.video_title,
        video_description: values.video_description || "",
        video_player_id: values.video_player_id || "",
        duration: values.duration,
        video_image_link: imageLink,
      };
      return video
        ? post("/admin/content/edit_video.php", { ...body, video_id: video.video_id })
        : post("/admin/content/add_videos.php", { ...body, section_id: sectionId });
    },
    [contentKey(sectionId, "videos")]
  );

export const useToggleVideo = (sectionId) =>
  useInvalidating(
    (videoId) => post("/admin/content/show_hide_video.php", { video_id: videoId }),
    [contentKey(sectionId, "videos")]
  );

// PDF and PowerPoint files share one table (`pdfs`) and one upload endpoint.
export const useSavePdf = (sectionId) =>
  useInvalidating(
    async ({ pdf, name, file, onProgress }) => {
      const link = file ? await uploadMedia("file", file, { onProgress }) : pdf?.pdf_link;
      return pdf
        ? post("/admin/content/edit_pdf.php", { pdf_id: pdf.pdf_id, pdf_name: name, pdf_link: link })
        : post("/admin/content/add_pdf.php", { section_id: sectionId, pdf_name: name, pdf_link: link });
    },
    [contentKey(sectionId, "pdfs")]
  );

export const useDeletePdf = (sectionId) =>
  useInvalidating(
    (pdfId) => post("/admin/content/delete_pdf.php", { pdf_id: pdfId }),
    [contentKey(sectionId, "pdfs")]
  );

export const useSaveVoice = (sectionId) =>
  useInvalidating(
    async ({ voice, name, file, onProgress }) => {
      const link = file ? await uploadMedia("voice", file, { onProgress }) : voice?.audio_link;
      return voice
        ? post("/admin/content/edit_voice.php", { audio_id: voice.audio_id, audio_name: name, audio_link: link })
        : post("/admin/content/add_voice.php", { section_id: sectionId, audio_name: name, audio_link: link });
    },
    [contentKey(sectionId, "voices")]
  );

export const useDeleteVoice = (sectionId) =>
  useInvalidating(
    (audioId) => post("/admin/content/delete_voice.php", { audio_id: audioId }),
    [contentKey(sectionId, "voices")]
  );
