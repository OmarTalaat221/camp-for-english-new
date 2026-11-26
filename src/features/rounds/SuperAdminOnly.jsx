import { Result } from "antd";
import { Lock } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { isSuperAdmin } from "@/features/auth/roles";

// The two standalone upgrade pages were registered for super_admin only in
// the old dashboard. Anyone else who opens the link gets this instead.
export default function SuperAdminOnly({ children }) {
  const { admin } = useAuth();
  if (isSuperAdmin(admin)) return children;
  return (
    <div className="card">
      <Result
        icon={<Lock size={40} className="mx-auto text-muted" />}
        title="Super admins only"
        subTitle="Only a super admin can upgrade students from this page. Use Upgrade on the branch's Rounds page instead."
      />
    </div>
  );
}
