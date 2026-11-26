import { getApp, getApps, initializeApp } from "firebase/app";
import { deleteToken, getMessaging, getToken, isSupported, onMessage } from "firebase/messaging";
import { post } from "@/lib/http";
import { KEYS, storage } from "@/lib/storage";

// Push notifications for staff, ported from the old dashboard's
// NotificationContext. Same Firebase web app, the same VAPID key, the same
// service worker (public/firebase-messaging-sw.js) and the same endpoint
// that stores the browser's token against the admin
// (admin/permissions/save_fcm_token.php).
const CONFIG = {
  apiKey: "AIzaSyDF7YfaAcDhOeQuXxZHrCaOILr1_zgBJjU",
  authDomain: "camp-for-english-4475e.firebaseapp.com",
  projectId: "camp-for-english-4475e",
  storageBucket: "camp-for-english-4475e.firebasestorage.app",
  messagingSenderId: "780607917855",
  appId: "1:780607917855:web:1ed16abec4c47cffccaa2a",
};

export const VAPID_KEY =
  "BJGzq736xltJ6e__AI4q7_2Q9gyBbasQtE8QlIZfB-wXo-XWZlq66nMsX9ybNyEDcdQlMTh05ugJSGZMauHWzQA";

// A named app, so it never collides with the chat's Firestore app.
const app = () => (getApps().some((a) => a.name === "push") ? getApp("push") : initializeApp(CONFIG, "push"));

let messagingPromise = null;
export const messaging = () => {
  if (!messagingPromise) {
    messagingPromise = isSupported()
      .then((ok) => (ok && "Notification" in window && "serviceWorker" in navigator ? getMessaging(app()) : null))
      .catch(() => null);
  }
  return messagingPromise;
};

const registerWorker = async () => {
  const existing = await navigator.serviceWorker.getRegistration("/");
  const reg = existing || (await navigator.serviceWorker.register("/firebase-messaging-sw.js", { scope: "/" }));
  await navigator.serviceWorker.ready;
  return reg;
};

// Ask once (the browser remembers the answer), get this browser's token and
// store it for the admin. Returns the token or null.
export async function enablePush(adminId) {
  const m = await messaging();
  if (!m) return null;
  let permission = Notification.permission;
  if (permission === "default") permission = await Notification.requestPermission();
  if (permission !== "granted") return null;

  const registration = await registerWorker();
  const token = await getToken(m, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration });
  if (!token) return null;

  // Saved again whenever the token changes or belongs to another admin.
  const savedFor = storage.get("camp.push.savedFor");
  if (storage.get(KEYS.fcmToken) !== token || savedFor !== String(adminId)) {
    await post("/admin/permissions/save_fcm_token.php", { admin_id: adminId, fcm_token: token });
    storage.set(KEYS.fcmToken, token);
    storage.set("camp.push.savedFor", String(adminId));
  }
  return token;
}

export async function onForegroundMessage(handler) {
  const m = await messaging();
  if (!m) return () => {};
  return onMessage(m, handler);
}

// On sign-out the browser stops receiving this admin's notifications.
export async function disablePush() {
  try {
    const m = await messaging();
    if (m) await deleteToken(m);
  } catch {
    /* nothing to remove */
  }
  storage.remove("camp.push.savedFor");
}
