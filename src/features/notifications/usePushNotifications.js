import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { App } from "antd";
import { useAuth } from "@/features/auth/AuthContext";

// Turns push notifications on for the signed-in admin and shows the ones that
// arrive while the dashboard is open as a toast with the old sound. The
// service worker shows them as system notifications when the tab is hidden.
export function usePushNotifications() {
  const { adminId } = useAuth();
  const { notification } = App.useApp();
  const navigate = useNavigate();
  const sound = useRef(null);

  useEffect(() => {
    if (!adminId) return undefined;
    let off = () => {};
    let cancelled = false;

    const show = (title, body, data = {}) => {
      try {
        sound.current = sound.current || new Audio("/notification.mp3");
        sound.current.currentTime = 0;
        sound.current.play().catch(() => {});
      } catch {
        /* no audio */
      }
      const target = data.url || data.route;
      notification.open({
        message: title || "New notification",
        description: body,
        placement: "topRight",
        duration: 6,
        onClick: target ? () => navigate(target) : undefined,
      });
    };

    // A short delay, as before, so the first screen renders before the
    // permission prompt appears.
    const timer = setTimeout(async () => {
      try {
        // Firebase Messaging loads after the first screen, not with it.
        const { enablePush, onForegroundMessage } = await import("./push");
        await enablePush(adminId);
        const unsubscribe = await onForegroundMessage((payload) => {
          const n = payload.notification || {};
          const d = payload.data || {};
          show(n.title || d.title, n.body || d.body, d);
        });
        if (cancelled) unsubscribe();
        else off = unsubscribe;
      } catch (e) {
        console.warn("Push notifications unavailable:", e?.message || e);
      }
    }, 2000);

    // Messages relayed by the service worker.
    const onWorkerMessage = (event) => {
      const msg = event.data || {};
      if (msg.type === "BACKGROUND_NOTIFICATION") show(msg.title, msg.body, msg.data);
      if (msg.type === "NOTIFICATION_CLICKED") {
        const target = msg.data?.url || msg.data?.route;
        if (target) navigate(target);
      }
    };
    navigator.serviceWorker?.addEventListener("message", onWorkerMessage);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      off();
      navigator.serviceWorker?.removeEventListener("message", onWorkerMessage);
    };
  }, [adminId, notification, navigate]);
}
