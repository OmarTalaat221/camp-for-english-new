import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  adminIdOf,
  clearSession,
  currentBranchId,
  readAdmin,
  setCurrentBranch,
  writeAdmin,
} from "./session";
import { roleOf } from "./roles";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [admin, setAdmin] = useState(() => readAdmin());
  const [branchId, setBranchId] = useState(() => currentBranchId(readAdmin()));

  const signIn = useCallback((rows) => {
    writeAdmin(rows);
    const next = rows?.[0] ?? null;
    setAdmin(next);
    setBranchId(currentBranchId(next));
  }, []);

  const signOut = useCallback(() => {
    // Stop this browser getting the admin's push notifications (best effort,
    // loaded only when needed).
    import("@/features/notifications/push").then((m) => m.disablePush()).catch(() => {});
    clearSession();
    queryClient.clear();
    setAdmin(null);
  }, [queryClient]);

  const switchBranch = useCallback(
    (id) => {
      setCurrentBranch(id);
      setBranchId(id);
      // Every list is branch-scoped, so nothing cached is still right.
      queryClient.invalidateQueries();
    },
    [queryClient]
  );

  const value = useMemo(
    () => ({
      admin,
      adminId: adminIdOf(admin),
      role: roleOf(admin),
      branchId,
      signIn,
      signOut,
      switchBranch,
    }),
    [admin, branchId, signIn, signOut, switchBranch]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
};
