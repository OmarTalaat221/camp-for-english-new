import { Button, Result } from "antd";
import { Link } from "react-router-dom";
import { LogOut } from "lucide-react";
import { useAuth } from "./AuthContext";
import { homePath } from "./routeAccess";

// Shown in place of a page the signed-in admin has no permission for (an old
// bookmark, a pasted link). The sidebar stays, so they can carry on with what
// they can open, or sign out.
export default function NoAccess() {
  const { admin, signOut } = useAuth();
  return (
    <Result
      status="403"
      title="You don't have permission to open this page"
      subTitle="Your account doesn't include this section. If you need it, please contact your manager or an administrator to give you access."
      extra={
        <div className="flex flex-wrap justify-center gap-2">
          <Link to={homePath(admin)}>
            <Button>Go to my home page</Button>
          </Link>
          <Button danger type="primary" icon={<LogOut size={15} />} onClick={signOut}>
            Log out
          </Button>
        </div>
      }
    />
  );
}
