import { post } from "@/lib/http";

export const login = ({ email, password, deviceSerial, fcmToken }) =>
  post(
    "/admin/permissions/login.php",
    { email, password, device_serial: deviceSerial, fcm_token: fcmToken || null },
    { fallbackError: "Email or password is incorrect." }
  );

export const adminInfo = (adminId) =>
  post("/admin/permissions/admin_info.php", { admin_id: adminId });
