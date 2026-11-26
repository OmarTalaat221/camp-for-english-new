import { useRouteError } from "react-router-dom";
import { Button, Result } from "antd";

// Shown instead of React Router's grey developer screen when a screen fails.
export default function RouteError() {
  const error = useRouteError();
  console.error(error);
  return (
    <div className="grid min-h-dvh place-items-center bg-surface px-4">
      <Result
        status="error"
        title="Something went wrong on this page"
        subTitle={String(error?.message || error?.statusText || error || "Unknown error")}
        extra={
          <div className="flex justify-center gap-2">
            <Button onClick={() => window.history.back()}>Go back</Button>
            <Button type="primary" onClick={() => window.location.reload()}>
              Reload
            </Button>
          </div>
        }
      />
    </div>
  );
}
