import { message } from "antd";

// For modules that live outside a component (or code ported from the old
// dashboard). Themed through ConfigProvider.config in app/App.jsx.
export const toast = {
  success: (text) => message.success(text),
  error: (text) => message.error(text),
  info: (text) => message.info(text),
  warning: (text) => message.warning(text),
};
