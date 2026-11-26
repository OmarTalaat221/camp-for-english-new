// Old /absence and /filter-absence.
export default [
  { path: "absence", load: () => import("./AbsenceListPage") },
  { path: "absence/filter", load: () => import("./AbsenceFilterPage") },
];
