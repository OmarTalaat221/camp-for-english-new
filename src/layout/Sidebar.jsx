import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Tooltip } from "antd";
import { ChevronDown } from "lucide-react";
import { NAVIGATION } from "./navigation";
import { hasAccess, roleLabel } from "@/features/auth/roles";
import { useAuth } from "@/features/auth/AuthContext";
import { canOpen, homePath } from "@/features/auth/routeAccess";
import { cn } from "@/lib/cn";

const isActivePath = (pathname, to) => pathname === to || pathname.startsWith(`${to}/`);

function NavItem({ item, collapsed, onNavigate }) {
  const { pathname } = useLocation();
  const Icon = item.icon;
  const childActive = item.children?.some((c) => isActivePath(pathname, c.to));
  const [open, setOpen] = useState(childActive);

  useEffect(() => {
    if (childActive) setOpen(true);
  }, [childActive]);

  const base =
    "group flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors";
  const idle = "text-slate-600 hover:bg-slate-100 hover:text-teal-900";
  const active = "bg-brand-50 text-brand-600";

  if (!item.children) {
    const link = (
      <NavLink
        to={item.to}
        onClick={onNavigate}
        className={({ isActive }) =>
          cn(base, isActive || isActivePath(pathname, item.to) ? active : idle, collapsed && "justify-center px-0")
        }
      >
        <Icon size={18} strokeWidth={1.9} className="shrink-0" />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </NavLink>
    );
    return collapsed ? (
      <Tooltip title={item.label} placement="right">
        {link}
      </Tooltip>
    ) : (
      link
    );
  }

  if (collapsed) {
    // Collapsed: the parent icon opens its first page; the tooltip lists them all.
    return (
      <Tooltip
        placement="right"
        title={
          <div className="flex flex-col gap-1 py-1">
            {item.children.map((c) => (
              <NavLink key={c.key} to={c.to} className="text-white/90 hover:text-white">
                {c.label}
              </NavLink>
            ))}
          </div>
        }
      >
        <NavLink to={item.children[0].to} className={cn(base, "justify-center px-0", childActive ? active : idle)}>
          <Icon size={18} strokeWidth={1.9} />
        </NavLink>
      </Tooltip>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(base, childActive ? "text-brand-600" : idle)}
        aria-expanded={open}
      >
        <Icon size={18} strokeWidth={1.9} className="shrink-0" />
        <span className="flex-1 truncate text-left">{item.label}</span>
        <ChevronDown size={15} className={cn("transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="ml-[22px] mt-0.5 flex flex-col border-l border-line pl-3">
          {item.children.map((c) => (
            <NavLink
              key={c.key}
              to={c.to}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  "rounded-md px-2.5 py-1.5 text-[13px] transition-colors",
                  isActive ? "bg-brand-50 font-semibold text-brand-600" : "text-slate-500 hover:text-teal-900"
                )
              }
            >
              {c.label}
            </NavLink>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Sidebar({ collapsed = false, onNavigate }) {
  const { admin } = useAuth();

  const sections = useMemo(
    () =>
      NAVIGATION.map((s) => ({ ...s, items: s.items.filter((i) => hasAccess(admin, i.access)) })).filter(
        (s) => s.items.length
      ),
    [admin]
  );

  return (
    <div className="flex h-full flex-col">
      {/* The logo goes to the students list, as the old header logo did. */}
      <Link
        to={canOpen(admin, "/students") ? "/students" : homePath(admin)}
        onClick={onNavigate}
        className={cn("flex h-16 shrink-0 items-center", collapsed ? "justify-center" : "px-5")}
      >
        <img
          src={collapsed ? "/camp_logo.png" : "/camp_logo_wide.png"}
          alt="Camp For English"
          className={collapsed ? "size-10 object-contain" : "h-10 w-auto"}
        />
      </Link>

      <nav className="scroll-thin flex-1 overflow-y-auto px-3 pb-4">
        {sections.map((section) => (
          <div key={section.heading} className="mt-4 first:mt-1">
            {!collapsed && (
              <p className="mb-1.5 px-3 text-[10.5px] font-bold uppercase tracking-[0.08em] text-slate-400">
                {section.heading}
              </p>
            )}
            <div className="flex flex-col gap-0.5">
              {section.items.map((item) => (
                <NavItem key={item.key} item={item} collapsed={collapsed} onNavigate={onNavigate} />
              ))}
            </div>
          </div>
        ))}
      </nav>

      {!collapsed && admin && (
        <div className="m-3 rounded-xl border border-line bg-surface px-3 py-2.5">
          <p className="text-xs font-semibold text-teal-900">{roleLabel(admin)} view</p>
          <p className="truncate text-[11px] text-muted">{admin.name || admin.email}</p>
        </div>
      )}
    </div>
  );
}
