import { lazy, Suspense } from "react";
import { Avatar, Dropdown, Select } from "antd";
import { LogOut, Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { branchIdsOf } from "@/features/auth/session";
import { roleLabel } from "@/features/auth/roles";
import { useBranches } from "@/features/common/lookups";

// Firebase is only needed for the bell, so it loads after the shell.
const ChatBell = lazy(() => import("@/features/chat/ChatBell"));

function BranchSwitcher() {
  const { admin, branchId, switchBranch } = useAuth();
  const ids = branchIdsOf(admin);
  const { data: branches = [] } = useBranches(ids.length > 1);
  if (ids.length <= 1) return null;

  return (
    <Select
      value={branchId}
      onChange={switchBranch}
      variant="filled"
      popupMatchSelectWidth={false}
      className="min-w-40"
      options={ids.map((id) => ({
        value: id,
        label: branches.find((b) => String(b.branch_id) === String(id))?.branch_name || `Branch ${id}`,
      }))}
    />
  );
}

export default function Topbar({ collapsed, onToggleCollapse, onOpenMobile }) {
  const { admin, signOut } = useAuth();
  const name = admin?.name || admin?.email || "Account";

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-white/85 px-4 backdrop-blur sm:px-6">
      <button
        type="button"
        onClick={onOpenMobile}
        className="grid size-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden"
        aria-label="Open menu"
      >
        <Menu size={20} />
      </button>
      <button
        type="button"
        onClick={onToggleCollapse}
        className="hidden size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 lg:grid"
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      >
        {collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
      </button>

      <div className="flex-1" />

      <BranchSwitcher />
      <Suspense fallback={<span className="size-9" />}>
        <ChatBell />
      </Suspense>

      <Dropdown
        trigger={["click"]}
        menu={{
          items: [
            { key: "who", label: <span className="text-xs text-muted">{admin?.email}</span>, disabled: true },
            { type: "divider" },
            { key: "out", label: "Sign out", icon: <LogOut size={15} />, danger: true, onClick: signOut },
          ],
        }}
      >
        <button type="button" className="flex items-center gap-2.5 rounded-lg py-1 pl-1 pr-2 hover:bg-slate-100">
          <Avatar size={34} style={{ background: "#0E4D49" }}>
            {name.slice(0, 1).toUpperCase()}
          </Avatar>
          <span className="hidden text-left leading-tight sm:block">
            <span className="block max-w-40 truncate text-[13px] font-semibold text-ink">{name}</span>
            <span className="block text-[11px] text-muted">{roleLabel(admin)}</span>
          </span>
        </button>
      </Dropdown>
    </header>
  );
}
