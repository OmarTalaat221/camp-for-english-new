import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { App, Button, Form, Input } from "antd";
import { Lock, Mail } from "lucide-react";
import { login } from "./api";
import { deviceSerial } from "./session";
import { useAuth } from "./AuthContext";
import { errorText } from "@/lib/http";
import { KEYS, storage } from "@/lib/storage";

export default function LoginPage() {
  const { admin, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { message } = App.useApp();
  const [loading, setLoading] = useState(false);

  if (admin) return <Navigate to="/" replace />;

  const onFinish = async ({ email, password }) => {
    setLoading(true);
    try {
      const data = await login({
        email: email.trim(),
        password,
        deviceSerial: deviceSerial(),
        fcmToken: storage.get(KEYS.fcmToken),
      });
      if (!Array.isArray(data?.message) || !data.message.length) {
        throw new Error("Email or password is incorrect.");
      }
      signIn(data.message);
      message.success("Logged in successfully");
      navigate(location.state?.from || "/", { replace: true });
    } catch (err) {
      message.error(errorText(err) || "Email or password is incorrect.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      {/* Brand panel */}
      <div className="relative hidden overflow-hidden bg-teal-900 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div
          aria-hidden
          className="absolute -right-24 -top-24 size-[420px] rounded-full bg-brand-500/15"
        />
        <div
          aria-hidden
          className="absolute -bottom-32 -left-20 size-[360px] rounded-full bg-teal-700/60"
        />
        <div className="relative">
          <span className="inline-flex items-center rounded-full bg-white/10 px-3 py-1 text-xs font-semibold tracking-wide text-teal-100">
            Staff dashboard
          </span>
        </div>
        <div className="relative max-w-md">
          <h1 className="text-4xl font-bold leading-tight text-white">
            Every group, every student,
            <span className="text-brand-400"> one place.</span>
          </h1>
          <p className="mt-4 text-base leading-relaxed text-teal-100/80">
            Attendance, instructions, student reports and chats, laid out so the
            day's work is one click away.
          </p>
        </div>
        <p className="relative text-sm text-teal-200/70">Camp For English · We do it with fun</p>
      </div>

      {/* Form */}
      <div className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <img src="/camp_logo_wide.png" alt="Camp For English" className="mb-10 h-16 w-auto" />
          <h2 className="text-2xl font-bold text-teal-900">Sign in</h2>
          <p className="mb-8 mt-1 text-sm text-muted">Use the email and password your admin gave you.</p>

          <Form layout="vertical" requiredMark={false} onFinish={onFinish} disabled={loading}>
            <Form.Item
              name="email"
              label="Email"
              rules={[{ required: true, message: "Enter your email" }]}
            >
              <Input size="large" prefix={<Mail size={16} className="text-muted" />} autoComplete="email" autoFocus />
            </Form.Item>
            <Form.Item
              name="password"
              label="Password"
              rules={[{ required: true, message: "Enter your password" }]}
            >
              <Input.Password
                size="large"
                prefix={<Lock size={16} className="text-muted" />}
                autoComplete="current-password"
              />
            </Form.Item>
            <Button type="primary" size="large" htmlType="submit" block loading={loading} className="mt-2">
              Sign in
            </Button>
          </Form>
        </div>
      </div>
    </div>
  );
}
