export default [
  { path: "packages", load: () => import("./PackagesPage") },
  { path: "packages/activation", load: () => import("./StudentActivationPage") },
];
