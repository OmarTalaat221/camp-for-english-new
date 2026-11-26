import { createElement, lazy } from "react";
import { createBrowserRouter } from "react-router-dom";
import AppShell from "@/layout/AppShell";
import RequireAuth from "@/features/auth/RequireAuth";
import LoginPage from "@/features/auth/LoginPage";
import ComingSoon from "@/components/ComingSoon";
import NotFound from "@/components/NotFound";
import ErrorBoundary from "@/components/ErrorBoundary";
import RouteError from "@/components/RouteError";
import { PENDING_ROUTES } from "@/layout/navigation";
import { LEGACY_REDIRECTS } from "./legacyRedirects";
import HomeRedirect from "@/features/auth/HomeRedirect";

// Every screen is its own chunk, loaded the first time it is opened.
const GroupsPage = lazy(() => import("@/features/groups/GroupsPage"));
const SessionsPage = lazy(() => import("@/features/sessions/SessionsPage"));
const AttendancePage = lazy(() => import("@/features/sessions/AttendancePage"));
const GroupStudentsPage = lazy(() => import("@/features/groupStudents/GroupStudentsPage"));
const StudentProfilePage = lazy(() => import("@/features/students/StudentProfilePage"));
const ReportEditorPage = lazy(() => import("@/features/assessments/ReportEditorPage"));
const InstructionsPage = lazy(() => import("@/features/instructions/InstructionsPage"));
const MessagesPage = lazy(() => import("@/features/chat/MessagesPage"));

const wrap = (el) => <ErrorBoundary>{el}</ErrorBoundary>;

// Feature folders register their own screens in routes.js:
//   export default [{ path: "absence", load: () => import("./AbsenceListPage") }]
// They are picked up here automatically (see docs/PORTING.md).
const featureRoutes = Object.values(import.meta.glob("../features/*/routes.js", { eager: true }))
  .flatMap((m) => m.default || [])
  .map((r) => ({ path: r.path, element: wrap(createElement(lazy(r.load))) }));

const CORE_ROUTES = [
  { path: "groups", element: wrap(<GroupsPage />) },
  { path: "groups/:groupId/sessions", element: wrap(<SessionsPage />) },
  { path: "groups/:groupId/sessions/:sessionId/attendance", element: wrap(<AttendancePage />) },
  { path: "groups/:groupId/students", element: wrap(<GroupStudentsPage />) },
  { path: "students/:studentId", element: wrap(<StudentProfilePage />) },
  { path: "students/:studentId/reports/new", element: wrap(<ReportEditorPage />) },
  { path: "students/:studentId/reports/:assessmentId", element: wrap(<ReportEditorPage />) },
  { path: "instructions", element: wrap(<InstructionsPage />) },
  { path: "chats", element: wrap(<MessagesPage />) },
  { path: "chats/:studentId", element: wrap(<MessagesPage />) },
];

// A sidebar entry without a screen yet shows the holding page.
const built = new Set([...CORE_ROUTES, ...featureRoutes].map((r) => r.path));
const pending = PENDING_ROUTES.filter((r) => !built.has(r.path.slice(1))).map((r) => ({
  path: r.path.slice(1),
  element: <ComingSoon label={r.label} />,
}));

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage />, errorElement: <RouteError /> },
  {
    element: <RequireAuth />,
    errorElement: <RouteError />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <HomeRedirect /> },
          ...CORE_ROUTES,
          ...featureRoutes,
          ...pending,
          ...LEGACY_REDIRECTS,
          { path: "*", element: <NotFound /> },
        ],
      },
    ],
  },
]);
