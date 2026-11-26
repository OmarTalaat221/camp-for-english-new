export default [
  { path: "students/:studentId/certificates", load: () => import("./StudentCertificatesPage") },
  { path: "certificate/:studentId", load: () => import("./CertificatePage") },
];
