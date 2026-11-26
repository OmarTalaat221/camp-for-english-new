import { KEYS, storage } from "@/lib/storage";

// The signed-in admin. The login endpoint returns an array of one admin row,
// stored as-is under "AdminData", the same key the current dashboard uses.
export const readAdmin = () => {
  const data = storage.getJSON(KEYS.admin, null);
  return Array.isArray(data) && data[0] ? data[0] : null;
};

export const writeAdmin = (rows) => storage.setJSON(KEYS.admin, rows);

export const clearSession = () => {
  storage.remove(KEYS.admin);
  storage.remove("token");
  storage.remove(KEYS.fcmToken);
};

export const adminIdOf = (admin) => admin?.admin_id ?? admin?.id ?? null;

// A per-browser id the backend pins to the admin on login. If the same
// account later signs in somewhere else, the stored serial no longer matches
// and this browser is signed out (see useSessionGuards).
export const deviceSerial = () => {
  let serial = storage.get(KEYS.deviceSerial);
  if (!serial) {
    serial = `device-${Date.now()}-${Math.random().toString(36).slice(2, 15)}`;
    storage.set(KEYS.deviceSerial, serial);
  }
  return serial;
};

/* ------------------------------------------------------------------ *
 * Branch scope
 * ------------------------------------------------------------------ */

export const branchIdsOf = (admin) =>
  Array.isArray(admin?.branch_ids) ? admin.branch_ids : [];

export const currentBranchId = (admin) => {
  const ids = branchIdsOf(admin);
  const stored = Number(storage.get(KEYS.currentBranch));
  if (stored && ids.some((id) => String(id) === String(stored))) return stored;
  return ids[0] ?? null;
};

export const setCurrentBranch = (id) => storage.set(KEYS.currentBranch, String(id));
