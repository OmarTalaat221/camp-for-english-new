// Who sees what. The backend stores one `type` per admin; the redesign brief
// talks about Teacher / Admin / Supervisor, so this file maps one onto the
// other. It is the ONLY place that decides visibility, so changing who sees a
// button is a one-line change here.
//
//   instructor            -> teacher     (their groups + the 4 daily actions)
//   employee              -> admin       (admin menu, create group)
//   superVisor, super_admin -> supervisor (everything, one unified view)

export const ROLE = {
  teacher: "teacher",
  admin: "admin",
  supervisor: "supervisor",
};

export const rawType = (admin) => String(admin?.type || "").trim().toLowerCase();

export const roleOf = (admin) => {
  const t = rawType(admin);
  if (t === "super_admin" || t === "supervisor") return ROLE.supervisor;
  if (t === "employee") return ROLE.admin;
  // "instractor" is a misspelling that exists in older rows.
  if (t === "instructor" || t === "instractor") return ROLE.teacher;
  return ROLE.admin;
};

export const isSuperAdmin = (admin) => rawType(admin) === "super_admin";

// The old dashboard only opened for these four types; any other type got an
// "Access Restricted" page with a logout button (layouts-routes.js). roleOf()
// falls back to "admin" for display, so RequireAuth checks this first.
// "instractor" is kept as an instructor (older rows, see roleOf).
const KNOWN_TYPES = ["super_admin", "employee", "supervisor", "instructor", "instractor"];
export const isKnownType = (admin) => KNOWN_TYPES.includes(rawType(admin));

const ABILITIES = {
  // The teacher's four daily actions on a group row (brief section 05.1).
  "group.quickActions": [ROLE.teacher, ROLE.supervisor],
  // The Admin ▾ menu on a group row. Teachers keep it: in the old dashboard
  // every role (instructors included) had Assign students, Group admin, Send
  // notification, Assign level and Group levels on each group row.
  "group.adminMenu": [ROLE.teacher, ROLE.admin, ROLE.supervisor],
  // Matches the old dashboard: only super_admin and employee could add.
  "group.create": ["super_admin", "employee"],
  // Matches the old dashboard: edit/delete were super_admin only.
  "group.edit": ["super_admin"],
  "group.delete": ["super_admin"],
  // Changing the structure of a report form (brief section 05.4).
  "report.editTemplate": [ROLE.supervisor],
};

export const can = (admin, ability) => {
  const allowed = ABILITIES[ability];
  if (!allowed) return false;
  return allowed.includes(roleOf(admin)) || allowed.includes(rawType(admin));
};

// Sidebar sections follow the per-admin permission string, exactly like the
// old dashboard: super_admin sees everything; anyone else sees a section when
// its access key appears in their `access` string (or in their type).
export const hasAccess = (admin, accessKey) => {
  if (!accessKey) return true;
  if (isSuperAdmin(admin)) return true;
  const key = accessKey.toLowerCase();
  const access = String(admin?.access || "").toLowerCase();
  return access.includes(key) || rawType(admin).includes(key);
};

export const roleLabel = (admin) => {
  const t = rawType(admin);
  if (t === "super_admin") return "Super Admin";
  if (t === "supervisor") return "Supervisor";
  if (t === "employee") return "Admin";
  return "Instructor";
};
