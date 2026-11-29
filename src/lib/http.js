import axios from "axios";

// The PHP API. It reads every POST body from php://input as JSON, so the body
// goes out as a JSON *string*. The browser then sends it as a "simple" request
// with no CORS preflight. An OPTIONS preflight would run the PHP script a
// second time with an empty body, so we avoid it everywhere.
export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "https://campforenglish.net/camp_for_english"
).replace(/\/+$/, "");

const client = axios.create({ baseURL: API_BASE_URL, timeout: 120000 });

export class ApiError extends Error {
  constructor(message, payload) {
    super(message);
    this.name = "ApiError";
    this.payload = payload;
  }
}

const messageOf = (data, fallback) => {
  const m = data?.message;
  if (typeof m === "string" && m.trim()) return m;
  return fallback;
};

// Every endpoint answers { status, message, ...extra }. Anything other than
// "success" ("error", "faild", ...) becomes an ApiError carrying the server's
// own message, so a screen shows what the backend actually said.
const check = (data, fallback) => {
  if (data && typeof data === "object" && "status" in data && data.status !== "success") {
    throw new ApiError(messageOf(data, fallback), data);
  }
  return data;
};

export async function post(path, body = {}, { signal, fallbackError } = {}) {
  const res = await client.post(path, JSON.stringify(body ?? {}), { signal });
  return check(res.data, fallbackError || "Something went wrong, please try again.");
}

export async function get(path, params, { signal, fallbackError } = {}) {
  const res = await client.get(path, { params, signal });
  return check(res.data, fallbackError || "Something went wrong, please try again.");
}

// For a multipart upload (files, voice notes). Kept separate because it is
// the one case where the body is not JSON. onProgress gets the percent and
// the raw byte counts: onProgress(percent, { loaded, total }).
// No overall timeout: how long a file takes depends on its size. The CDN in
// front of the server ends any request after ~60s, which is why big files go
// up in pieces (lib/media.js).
export async function upload(path, formData, { signal, onProgress, timeout = 0 } = {}) {
  const res = await client.post(path, formData, {
    signal,
    timeout,
    onUploadProgress: onProgress
      ? (e) => onProgress(e.total ? Math.round((e.loaded / e.total) * 100) : 0, { loaded: e.loaded, total: e.total })
      : undefined,
  });
  return check(res.data, "Upload failed.");
}

// List endpoints return `message` as the rows. Some answer an empty list with
// a non-array message ("no data"), so a list read never hands a screen a string.
export const rows = (data) => (Array.isArray(data?.message) ? data.message : []);

export const errorText = (err) => {
  if (!err) return "";
  if (err instanceof ApiError) return err.message;
  if (axios.isCancel?.(err)) return "";
  // Some endpoints (voice upload) answer errors with a 4xx/5xx and a message.
  const serverMessage = err.response?.data?.message;
  if (typeof serverMessage === "string" && serverMessage.trim()) return serverMessage;
  if (err.code === "ECONNABORTED" || err.code === "ETIMEDOUT") return "The server took too long to answer.";
  if (err.message === "Network Error") return "Can't reach the server. Check the connection.";
  return err.message || "Something went wrong.";
};
