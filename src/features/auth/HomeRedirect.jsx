import { Navigate } from "react-router-dom";
import { useAuth } from "./AuthContext";
import { homePath } from "./routeAccess";

// "/" (and a fresh login) goes to the first page this admin may open, so
// nobody lands on the no-permission page right after signing in.
export default function HomeRedirect() {
  const { admin } = useAuth();
  return <Navigate to={homePath(admin)} replace />;
}
