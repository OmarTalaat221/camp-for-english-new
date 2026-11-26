export default [
  { path: "branches", load: () => import("./BranchesPage") },
  { path: "branches/:branchId/students", load: () => import("./BranchStudentsPage") },
];
