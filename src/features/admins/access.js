// The sections an admin can be given, grouped like the sidebar
// (layout/navigation.js). `key` is the word stored in the admin's `access`
// string; hasAccess() in features/auth/roles.js checks for it. The keys and
// the set of them are the old dashboard's, only the names are written for
// people.
export const ACCESS_SECTIONS = [
  {
    heading: "Workspace",
    items: [
      { key: "dashboard", label: "Overview", hint: "The dashboard with all the numbers" },
      { key: "groups", label: "Groups", hint: "Groups, sessions, attendance and group students" },
      { key: "students", label: "Students", hint: "The student list and profiles" },
      { key: "absence", label: "Absence", hint: "Absence list and absence filter" },
    ],
  },
  {
    heading: "Finance",
    items: [
      { key: "expenses", label: "Payments", hint: "Expenses, refunds, debtors and branch payments" },
      { key: "subscription", label: "Packages", hint: "Subscription packages and prices" },
    ],
  },
  {
    heading: "Academic",
    items: [
      { key: "levels", label: "Levels", hint: "Levels, placement test and analysis titles" },
      { key: "tracks", label: "Tracks", hint: "Learning tracks" },
      { key: "questionnaire", label: "Forms", hint: "Forms and their responses" },
    ],
  },
  {
    heading: "Organisation",
    items: [
      { key: "branches", label: "Branches", hint: "Branches, their rounds and students, and upgrades" },
      { key: "admins", label: "Admins", hint: "This page: admins and their permissions" },
    ],
  },
  {
    heading: "Community",
    items: [
      { key: "notes", label: "Complaints & exceptions", hint: "Notes, complaints and exceptions" },
      { key: "feedback", label: "Feedback", hint: "Feedback and place rating" },
      { key: "posts", label: "Posts", hint: "Posts" },
      { key: "tickets", label: "Support tickets", hint: "Technical support tickets" },
    ],
  },
];

export const ACCESS_KEYS = ACCESS_SECTIONS.flatMap((s) => s.items.map((i) => i.key));

export const ACCESS_LABEL = Object.fromEntries(ACCESS_SECTIONS.flatMap((s) => s.items.map((i) => [i.key, i.label])));

// What the old screen suggested for an instructor.
export const INSTRUCTOR_RECOMMENDED = ["absence", "groups", "students"];

// The backend stores access as one "**"-separated string.
export const SEP = "**";

export const parseAccess = (raw) =>
  String(raw || "")
    .split(SEP)
    .map((v) => v.trim())
    .filter(Boolean);

export const joinAccess = (list) => [...new Set(list.filter(Boolean))].join(SEP);

// Admin types, with the backend's exact spelling as the value.
export const TYPE_OPTIONS = [
  { value: "super_admin", label: "Super admin", tone: "orange" },
  { value: "superVisor", label: "Supervisor", tone: "teal" },
  { value: "employee", label: "Employee", tone: "blue" },
  { value: "instructor", label: "Instructor", tone: "slate" },
];

export const typeInfo = (type) => {
  // "instractor" is a misspelling some older rows carry (see roles.js).
  const lower = String(type || "").toLowerCase().replace("instractor", "instructor");
  const hit = TYPE_OPTIONS.find((t) => t.value.toLowerCase() === lower);
  if (hit) return hit;
  const raw = String(type || "").replace(/_/g, " ").trim();
  return { value: type, label: raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : "Unknown", tone: "slate" };
};
