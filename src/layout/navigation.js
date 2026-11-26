import {
  Bell,
  BarChart3,
  Building2,
  CalendarCheck,
  ClipboardList,
  FileQuestion,
  GraduationCap,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  MessageCircle,
  MessageSquareWarning,
  Megaphone,
  Package,
  Route,
  Shield,
  Star,
  Users,
  Wallet,
} from "lucide-react";

// One sidebar for the whole dashboard (brief section 05.2). Every section of
// the current dashboard is here with the same `access` key, so the same people
// see the same sections. `ready: true` marks screens that move over in a
// later phase; they open a holding page instead of a broken link.
export const NAVIGATION = [
  {
    heading: "Workspace",
    items: [
      { key: "overview", label: "Overview", icon: LayoutDashboard, to: "/dashboard", access: "dashboard", ready: true },
      { key: "groups", label: "Groups", icon: Users, to: "/groups", access: "groups", ready: true },
      { key: "students", label: "Students", icon: GraduationCap, to: "/students", access: "students", ready: true },
      {
        key: "attendance",
        label: "Attendance",
        icon: CalendarCheck,
        access: "absence",
        children: [
          { key: "absence", label: "Absence list", to: "/absence", ready: true },
          { key: "absence-filter", label: "Absence filter", to: "/absence/filter", ready: true },
        ],
      },
      { key: "messages", label: "Messages", icon: MessageCircle, to: "/chats", ready: true },
      // Brief 05.2 lists Notifications right after Messages. No access key: every
      // role has "Send notification" on its groups, and the page only lists the
      // groups that admin can see.
      { key: "notifications", label: "Notifications", icon: Bell, to: "/notifications", ready: true },
      { key: "instructions", label: "Instructions", icon: Megaphone, to: "/instructions", ready: true },
    ],
  },
  {
    heading: "Finance",
    items: [
      {
        key: "payments",
        label: "Payments",
        icon: Wallet,
        access: "expenses",
        children: [
          { key: "expenses", label: "Expenses", to: "/finance/expenses", ready: true },
          { key: "refunds", label: "Refunds", to: "/finance/refunds", ready: true },
          { key: "debtors", label: "Debtors", to: "/finance/debtors", ready: true },
          { key: "branch-payments", label: "Branch payments", to: "/finance/branch-payments", ready: true },
        ],
      },
      {
        key: "packages",
        label: "Packages",
        icon: Package,
        access: "subscription",
        children: [
          { key: "packages-list", label: "Packages", to: "/packages", ready: true },
          { key: "activation", label: "Student activation", to: "/packages/activation", ready: true },
        ],
      },
    ],
  },
  {
    heading: "Academic",
    items: [
      {
        key: "levels",
        label: "Levels",
        icon: Layers,
        access: "levels",
        children: [
          { key: "levels-list", label: "Levels", to: "/levels", ready: true },
          { key: "placement", label: "Placement test", to: "/levels/placement-test", ready: true },
          { key: "placement-files", label: "Placement attachments", to: "/levels/placement-attachments", ready: true },
          { key: "analysis", label: "Analysis titles", to: "/levels/analysis", ready: true },
        ],
      },
      { key: "tracks", label: "Tracks", icon: Route, to: "/tracks", access: "tracks", ready: true },
      {
        key: "forms",
        label: "Forms",
        icon: FileQuestion,
        access: "questionnaire",
        children: [
          { key: "forms-list", label: "Forms", to: "/forms", ready: true },
          { key: "forms-new", label: "Create form", to: "/forms/new", ready: true },
        ],
      },
    ],
  },
  {
    heading: "Organisation",
    items: [
      { key: "branches", label: "Branches", icon: Building2, to: "/branches", access: "branches", ready: true },
      { key: "admins", label: "Admins", icon: Shield, to: "/admins", access: "admins", ready: true },
    ],
  },
  {
    heading: "Community",
    items: [
      { key: "notes", label: "Notes & exceptions", icon: MessageSquareWarning, to: "/notes", access: "notes", ready: true },
      {
        key: "feedback",
        label: "Feedback",
        icon: Star,
        access: "feedback",
        children: [
          { key: "feedback-list", label: "Feedback", to: "/feedback", ready: true },
          { key: "place-rate", label: "Place rate", to: "/feedback/place-rate", ready: true },
        ],
      },
      { key: "posts", label: "Posts", icon: ClipboardList, to: "/posts", access: "posts", ready: true },
      { key: "tickets", label: "Support tickets", icon: LifeBuoy, to: "/tickets", access: "tickets", ready: true },
    ],
  },
];

export const STATS_ICON = BarChart3;

// Every placeholder route, so the router can register them in one go.
export const PENDING_ROUTES = NAVIGATION.flatMap((s) => s.items)
  .flatMap((item) => (item.children ? item.children : [item]))
  .filter((item) => !item.ready)
  .map((item) => ({ path: item.to, label: item.label }));
