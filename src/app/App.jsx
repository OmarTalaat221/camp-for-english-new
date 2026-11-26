import { RouterProvider } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App as AntApp, ConfigProvider } from "antd";
import { StyleProvider } from "@ant-design/cssinjs";
import { antdTheme } from "@/theme/antdTheme";
import { AuthProvider } from "@/features/auth/AuthContext";
import { router } from "./router";

// Static message/notification calls get the same theme as everything else.
ConfigProvider.config({
  holderRender: (children) => (
    <StyleProvider layer>
      <ConfigProvider theme={antdTheme}>{children}</ConfigProvider>
    </StyleProvider>
  ),
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Lists are fresh for 30s: going back to a screen is instant, and a
      // refetch happens quietly in the background after that.
      staleTime: 30 * 1000,
      gcTime: 10 * 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export default function App() {
  return (
    <StyleProvider layer>
      <ConfigProvider theme={antdTheme}>
        <AntApp>
          <QueryClientProvider client={queryClient}>
            <AuthProvider>
              <RouterProvider router={router} />
            </AuthProvider>
          </QueryClientProvider>
        </AntApp>
      </ConfigProvider>
    </StyleProvider>
  );
}
