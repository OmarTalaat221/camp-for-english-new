import { Navigate, useLocation, useParams } from "react-router-dom";

// Links from the old dashboard (bookmarks, shared links, notifications) land
// on the matching new screen instead of a 404.
function Go({ to }) {
  const params = useParams();
  const { search } = useLocation();
  const path = to.replace(/:(\w+)/g, (_, k) => encodeURIComponent(params[k] ?? ""));
  return <Navigate to={`${path}${search}`} replace />;
}

const MAP = [
  ["students/list", "/students"],
  ["students/list/:id/profile", "/students/:id"],
  ["students/:id/level/certificates", "/students/:id/certificates"],
  ["groups/:g/sessions/:s/students", "/groups/:g/sessions/:s/attendance"],
  ["groups/:g/students/:s/chat", "/chats/:s"],
  ["branches/:b/Roundes/:r/groups/:g/sessions", "/groups/:g/sessions"],
  ["branches/:b/Roundes/:r/groups/:g/students", "/groups/:g/students"],
  ["branches/:b/Roundes", "/branches/:b/rounds"],
  ["roundes/:r/upgrade", "/rounds/:r/upgrade"],
  ["roundes/:r/upgrade-round", "/rounds/:r/upgrade-round"],
  ["unReadMasseges", "/chats"],
  ["Tracks/list", "/tracks"],
  ["levels/list", "/levels"],
  ["levels/exams", "/levels/placement-test"],
  ["levels/placementAttachment", "/levels/placement-attachments"],
  ["levels/AnalysisQuestion", "/levels/analysis"],
  ["levels/:l/sections/:s/Examquestions", "/levels/:l/sections/:s/questions"],
  ["posts/:p/postDetails", "/posts/:p"],
  ["SubscriptionList", "/packages"],
  ["studentActivation", "/packages/activation"],
  ["Expenses", "/finance/expenses"],
  ["Refunds", "/finance/refunds"],
  ["debtors", "/finance/debtors"],
  ["branch-payments", "/finance/branch-payments"],
  ["branch-payments/:b", "/finance/branch-payments/:b"],
  ["filter-absence", "/absence/filter"],
  ["teckets", "/tickets"],
  ["teckets/:t", "/tickets/:t"],
  ["forms_list", "/forms"],
  ["questionnaire", "/forms/new"],
  ["forms_students_repsonse/:f/:l", "/forms/:f/responses/:l"],
  ["place-rate", "/feedback/place-rate"],
];

export const LEGACY_REDIRECTS = MAP.map(([path, to]) => ({ path, element: <Go to={to} /> }));
