// localStorage that never throws (private mode, blocked storage) and parses
// JSON safely. Key names match the current dashboard, so a user signed in
// there is signed in here too, and the backend sees the same device serial.
export const KEYS = {
  admin: "AdminData",
  deviceSerial: "device_serial",
  fcmToken: "fcm_token",
  currentBranch: "CurrentBranchId",
  sidebarCollapsed: "camp.sidebar.collapsed",
};

export const storage = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* storage unavailable */
    }
  },
  remove(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* storage unavailable */
    }
  },
  getJSON(key, fallback = null) {
    const raw = storage.get(key);
    if (!raw) return fallback;
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  setJSON(key, value) {
    storage.set(key, JSON.stringify(value));
  },
};
