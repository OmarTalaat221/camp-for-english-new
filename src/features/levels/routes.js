// The section content screens keep the old URLs:
//   levels/:levelId/sections/:sectionId/{videos,pdfs,voices,powerpoint}
// They are one page with a tab each, registered as ONE route so switching tabs
// doesn't remount (and re-suspend) the page. Any other last segment shows
// Not Found. React Router ranks static segments first, so the questions
// screen at levels/:levelId/sections/:sectionId/questions still wins there.
export default [
  { path: "levels", load: () => import("./LevelsPage") },
  { path: "levels/:levelId/sections", load: () => import("./SectionsPage") },
  { path: "levels/:levelId/sections/:sectionId/:tab", load: () => import("./SectionContentPage") },
];
