import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Button, Result } from "antd";
import { LogOut } from "lucide-react";
import { useAuth } from "./AuthContext";
import { isKnownType } from "./roles";

export default function RequireAuth() {
  const { admin, signOut } = useAuth();
  const location = useLocation();
  if (!admin) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  // Same rule as the old dashboard: an account whose type is none of the
  // staff types is signed in but sees nothing except a way to sign out.
  if (!isKnownType(admin)) {
    return (
      <div className="grid min-h-dvh place-items-center bg-surface px-4">
        <Result
          status="403"
          title="Access restricted"
          subTitle="Your account doesn't have permission to use the admin dashboard. Please contact your manager or an administrator to give you access."
          extra={
            <Button danger type="primary" icon={<LogOut size={15} />} onClick={signOut}>
              Log out
            </Button>
          }
        />
      </div>
    );
  }
  return <Outlet />;
}
