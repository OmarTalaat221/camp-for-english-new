import { Suspense, useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Drawer } from "antd";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import PageLoader from "@/components/PageLoader";
import { useSessionGuards } from "@/features/auth/useSessionGuards";
import { usePushNotifications } from "@/features/notifications/usePushNotifications";
import { KEYS, storage } from "@/lib/storage";
import { cn } from "@/lib/cn";
import { useAuth } from "@/features/auth/AuthContext";
import { canOpen } from "@/features/auth/routeAccess";
import NoAccess from "@/features/auth/NoAccess";

// Which screen a path belongs to. Messages keeps the open chat in the path
// (/chats/5118), but opening another chat is the same screen: keying on the
// full path remounted it, so the whole inbox reloaded and its list jumped
// back to the top on every chat opened.
const SAME_SCREEN = [/^\/chats(\/|$)/];
const screenOf = (pathname) => {
  const hit = SAME_SCREEN.find((re) => re.test(pathname));
  return hit ? hit.source : pathname;
};

export default function AppShell() {
  useSessionGuards();
  usePushNotifications();
  const { pathname } = useLocation();
  const { admin } = useAuth();
  const screen = screenOf(pathname);

  // A new screen starts at the top, as in the old dashboard.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);
  const [collapsed, setCollapsed] = useState(() => storage.get(KEYS.sidebarCollapsed) === "1");
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggle = () => {
    setCollapsed((v) => {
      storage.set(KEYS.sidebarCollapsed, v ? "0" : "1");
      return !v;
    });
  };

  return (
    <div className="flex min-h-dvh">
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 border-r border-line bg-white transition-[width] duration-200 lg:block",
          collapsed ? "w-[76px]" : "w-[220px]"
        )}
      >
        <Sidebar collapsed={collapsed} />
      </aside>

      <Drawer
        placement="left"
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        width={260}
        closable={false}
        styles={{ body: { padding: 0 } }}
      >
        <Sidebar onNavigate={() => setMobileOpen(false)} />
      </Drawer>

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar collapsed={collapsed} onToggleCollapse={toggle} onOpenMobile={() => setMobileOpen(true)} />
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {/* Keyed by screen so a screen's error or loading state never leaks into the next one. */}
          <Suspense key={screen} fallback={<PageLoader />}>
            {/* A page outside this admin's permissions (typed or an old link)
                shows the no-permission page; same rule as the sidebar. */}
            {canOpen(admin, pathname) ? <Outlet /> : <NoAccess />}
          </Suspense>
        </main>
      </div>
    </div>
  );
}
