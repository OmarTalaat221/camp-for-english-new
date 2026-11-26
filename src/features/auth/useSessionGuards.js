import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { App } from "antd";
import { adminInfo } from "./api";
import { useAuth } from "./AuthContext";
import { KEYS, storage } from "@/lib/storage";

const INACTIVITY_MS = 60 * 60 * 1000;
const WARNING_MS = 10 * 1000;
const ACTIVITY_EVENTS = ["mousedown", "mousemove", "keydown", "scroll", "touchstart", "click"];

// The two session rules of the current dashboard, kept as they are:
//  1. One device per account: if the server's device serial for this admin
//     is not this browser's, sign out (checked on every navigation).
//  2. An hour without activity signs out, with a 10 second warning first.
export function useSessionGuards() {
  const { adminId, signOut } = useAuth();
  const { pathname } = useLocation();
  const { message, notification } = App.useApp();

  useEffect(() => {
    if (!adminId) return;
    let cancelled = false;
    adminInfo(adminId)
      .then((data) => {
        if (cancelled) return;
        const serverSerial = data?.message?.[0]?.device_serial;
        if (serverSerial && serverSerial !== storage.get(KEYS.deviceSerial)) {
          message.error("This account was opened on another device. Please sign in again.");
          signOut();
        }
      })
      .catch(() => {
        /* a network blip must not sign anyone out */
      });
    return () => {
      cancelled = true;
    };
  }, [adminId, pathname, signOut, message]);

  const timers = useRef({});
  useEffect(() => {
    if (!adminId) return;
    const clear = () => {
      clearTimeout(timers.current.warn);
      clearTimeout(timers.current.out);
    };
    const arm = () => {
      clear();
      timers.current.warn = setTimeout(() => {
        notification.warning({
          key: "idle",
          message: "Still there?",
          description: "You'll be signed out in 10 seconds because of inactivity.",
          duration: 10,
        });
      }, INACTIVITY_MS - WARNING_MS);
      timers.current.out = setTimeout(signOut, INACTIVITY_MS);
    };
    let last = 0;
    const onActivity = () => {
      // mousemove fires constantly; re-arming once a second is plenty.
      const now = Date.now();
      if (now - last < 1000) return;
      last = now;
      notification.destroy("idle");
      arm();
    };
    arm();
    // Capture phase, as the old dashboard did: `scroll` does not bubble, so
    // scrolling inside a table, drawer or chat would otherwise not count.
    const opts = { passive: true, capture: true };
    ACTIVITY_EVENTS.forEach((e) => document.addEventListener(e, onActivity, opts));
    return () => {
      clear();
      ACTIVITY_EVENTS.forEach((e) => document.removeEventListener(e, onActivity, opts));
    };
  }, [adminId, signOut, notification]);
}
