export default [
  { path: "forms", load: () => import("./FormsListPage") },
  { path: "forms/new", load: () => import("./FormBuilderPage") },
  { path: "forms/:formId/responses/:levelId", load: () => import("./FormResponsesPage") },
];
