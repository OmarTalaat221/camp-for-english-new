import { NavLink } from "react-router-dom";
import { CalendarCheck, FileText, MessageCircle, Users } from "lucide-react";
import { cn } from "@/lib/cn";
import { ACTION_TONES } from "@/components/QuickAction";

// The same four daily tasks as on the groups table, so a teacher can hop
// between them for one group without going back to the list.
export default function GroupTabs({ groupId, group }) {
  const tabs = [
    { to: `/groups/${groupId}/sessions`, label: "Attendance", icon: CalendarCheck, tone: "attendance", match: "/sessions" },
    { to: `/groups/${groupId}/students`, label: "Students", icon: Users, tone: "students", match: "/students" },
    { to: `/instructions?group_id=${groupId}`, label: "Instructions", icon: FileText, tone: "instructions", match: "/instructions" },
    { to: `/chats?group_id=${groupId}`, label: "Chat", icon: MessageCircle, tone: "chat", match: "/chats" },
  ];

  return (
    <div className="mb-5 flex flex-wrap gap-2">
      {tabs.map((t) => (
        <NavLink
          key={t.label}
          to={t.to}
          state={group ? { group } : undefined}
          className={({ isActive }) =>
            cn(
              "inline-flex h-9 items-center gap-2 rounded-lg px-3 text-[13px] font-semibold transition",
              isActive && t.match ? cn(ACTION_TONES[t.tone], "ring-1 ring-current/20") : "bg-white text-slate-600 ring-1 ring-line hover:text-teal-900"
            )
          }
        >
          <t.icon size={15} />
          {t.label}
        </NavLink>
      ))}
    </div>
  );
}
