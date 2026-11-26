import { NAVIGATION } from "@/layout/navigation";
import { hasAccess, isSuperAdmin } from "./roles";

// Which pages an admin may open. The rule is the sidebar's own rule
// (hasAccess with the same access keys), so a page that is not in someone's
// sidebar cannot be opened by typing its link either.
//
// Pages inside a section follow the section. Two kinds of pages are reached
// from more than one place and allow either way in:
//   - a student's profile, reports and certificates: from the Students list
//     or from a group's students (a teacher may have groups but not students)
//   - Messages and Instructions have no access key, like in the sidebar.

const RULES = [
  { test: /^\/dashboard/, any: ["dashboard"] },
  { test: /^\/groups/, any: ["groups"] },
  { test: /^\/students\/?$/, any: ["students"] },
  { test: /^\/students\/[^/]+/, any: ["students", "groups"] },
  { test: /^\/certificate\//, any: ["students", "groups"] },
  { test: /^\/absence/, any: ["absence"] },
  { test: /^\/finance/, any: ["expenses"] },
  { test: /^\/packages/, any: ["subscription"] },
  { test: /^\/levels/, any: ["levels"] },
  { test: /^\/tracks/, any: ["tracks"] },
  { test: /^\/forms/, any: ["questionnaire"] },
  { test: /^\/branches/, any: ["branches"] },
  { test: /^\/admins/, any: ["admins"] },
  { test: /^\/notes/, any: ["notes"] },
  { test: /^\/feedback/, any: ["feedback"] },
  { test: /^\/posts/, any: ["posts"] },
  { test: /^\/tickets/, any: ["tickets"] },
  // Upgrading a round was super_admin only in the old dashboard.
  { test: /^\/rounds\//, superAdminOnly: true },
];

export function canOpen(admin, pathname) {
  const rule = RULES.find((r) => r.test.test(pathname));
  if (!rule) return true; // messages, instructions, not-found, redirects
  if (rule.superAdminOnly) return isSuperAdmin(admin);
  return rule.any.some((key) => hasAccess(admin, key));
}

// Where "/" and a fresh login land: Groups when allowed, otherwise the first
// page of this admin's sidebar.
export function homePath(admin) {
  if (canOpen(admin, "/groups")) return "/groups";
  for (const section of NAVIGATION) {
    for (const item of section.items) {
      if (!hasAccess(admin, item.access)) continue;
      const to = item.to || item.children?.[0]?.to;
      if (to && canOpen(admin, to)) return to;
    }
  }
  return "/chats";
}
