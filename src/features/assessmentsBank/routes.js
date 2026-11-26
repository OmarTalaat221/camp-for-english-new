// Question banks (level exam, section exam, placement test), the placement
// attachment, the analysis title and a level's students.
export default [
  { path: "levels/placement-test", load: () => import("./PlacementTestPage") },
  { path: "levels/placement-attachments", load: () => import("./PlacementAttachmentsPage") },
  { path: "levels/analysis", load: () => import("./AnalysisTitlesPage") },
  { path: "levels/:levelId/questions", load: () => import("./LevelQuestionsPage") },
  { path: "levels/:levelId/sections/:sectionId/questions", load: () => import("./SectionQuestionsPage") },
  { path: "levels/:levelId/students", load: () => import("./LevelStudentsPage") },
  { path: "levels/:levelId/students/:studentId/answers", load: () => import("./StudentAnswersPage") },
];
