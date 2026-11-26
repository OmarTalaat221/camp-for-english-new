import { Button, Result } from "antd";
import { Link } from "react-router-dom";
import { useAuth } from "@/features/auth/AuthContext";
import { homePath } from "@/features/auth/routeAccess";

export default function NotFound() {
  const { admin } = useAuth();
  return (
    <Result
      status="404"
      title="Page not found"
      subTitle="The link may be old, or the page has moved."
      extra={
        <Link to={homePath(admin)}>
          <Button type="primary">Go to my home page</Button>
        </Link>
      }
    />
  );
}
