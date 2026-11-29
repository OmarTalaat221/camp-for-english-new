import { ApiError, get, upload } from "./http";

// One way to upload a file, for Instructions and Chat alike. Each kind goes to
// the endpoint the current dashboard uses, and each reply is checked: a URL
// comes back, or an error does. (The old chat sent the server's error text as
// if it were a file URL, and its video uploads never worked because the video
// endpoint answers with `videos`, not `message`.)
export const MEDIA = {
  image: {
    path: "/admin/item_img_uploader.php",
    field: "image",
    accept: "image/*",
    url: (d) => d?.message,
  },
  video: {
    path: "/admin/upload_video.php",
    field: "video[]",
    accept: "video/mp4,video/quicktime,video/x-msvideo,video/x-matroska,video/webm,.mp4,.mov,.avi,.mkv,.webm",
    extensions: ["mp4", "mov", "avi", "mkv", "webm"],
    maxBytes: 2 * 1024 * 1024 * 1024,
    chunked: "video",
    url: (d) => (Array.isArray(d?.videos) ? d.videos[0] : null),
  },
  voice: {
    path: "/admin/upload_voice.php",
    field: "voice",
    accept: ".mp3,.m4a,.mp4,.wav,.ogg,.webm,.aac,audio/*",
    maxBytes: 30 * 1024 * 1024,
    url: (d) => d?.url || d?.message,
  },
  file: {
    path: "/admin/upload_pdf.php",
    field: "file_attachment",
    // What the server accepts. The old chat offered Word/Excel too, which the
    // server rejected.
    accept: ".pdf,.ppt,.pptx,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation",
    extensions: ["pdf", "ppt", "pptx"],
    maxBytes: 50 * 1000 * 1000,
    chunked: "file",
    url: (d) => d?.message,
  },
};

const extOf = (name = "") => name.split(".").pop().toLowerCase();

export const formatBytes = (n) => {
  if (!Number.isFinite(n) || n <= 0) return "0 KB";
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
};

export const formatEta = (s) => {
  if (!Number.isFinite(s) || s <= 0) return "";
  if (s < 60) return `${Math.max(1, Math.round(s))}s left`;
  const m = Math.round(s / 60);
  return m < 60 ? `about ${m} min left` : `about ${Math.floor(m / 60)}h ${m % 60}m left`;
};

/* ---------------------------------------------------------------- pieces ---
 * The site is behind Hostinger's CDN, which ends any request still running
 * after ~60 seconds. A video sent in one request therefore fails as soon as
 * it takes over a minute to send (anything above ~15-20 MB on a normal
 * connection), and the browser only reports "can't reach the server".
 * Videos and PDFs go up in pieces instead (admin/upload_chunk.php): each
 * piece takes ~10s, a failed piece is sent again, and the server joins them.
 */
const CHUNK_PATH = "/admin/upload_chunk.php";
const KB = 1024;
const MB = 1024 * KB;
const PIECE_SECONDS = 10; // aim for pieces that take about this long
const PIECE_MIN = 256 * KB;
const PIECE_MAX = 8 * MB;
const PIECE_TIMEOUT = 50000; // under the CDN's 60s, so a stuck piece is retried
const RETRIES = 6;

// Is the piece endpoint on the server yet? Asked once; a failed check is
// asked again next time. Without it, uploads use the single request.
let chunkCheck = null;
const chunkEndpointReady = () => {
  if (!chunkCheck) {
    chunkCheck = get(CHUNK_PATH)
      .then((d) => d?.chunked === true)
      .catch(() => false)
      .then((ok) => {
        if (!ok) chunkCheck = null;
        return ok;
      });
  }
  return chunkCheck;
};

const wait = (ms, signal) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(t);
      reject(new DOMException("Aborted", "AbortError"));
    });
  });

export const newUploadId = () =>
  (globalThis.crypto?.randomUUID?.() || `${Date.now()}${Math.random()}`).replace(/[^A-Za-z0-9]/g, "").slice(0, 40);

// Turns "bytes sent so far" into what the screen shows: percent, speed over
// the last few seconds, and the time left at that speed.
// onProgress(percent, { loaded, total, rate, eta, retrying })
function progressReporter(total, onProgress) {
  const samples = []; // [time, bytes]
  return (loaded, extra = {}) => {
    if (!onProgress) return;
    const now = performance.now();
    samples.push([now, loaded]);
    while (samples.length > 2 && now - samples[0][0] > 8000) samples.shift();
    const [t0, b0] = samples[0];
    const rate = now - t0 > 500 ? ((loaded - b0) / (now - t0)) * 1000 : 0;
    const eta = rate > 0 ? (total - loaded) / rate : NaN;
    onProgress(Math.min(100, Math.floor((loaded / total) * 100)), { loaded, total, rate, eta, ...extra });
  };
}

async function uploadInPieces(kind, file, { signal, onProgress, uploadId }) {
  const id = uploadId || newUploadId();
  const total = file.size;
  let offset = 0;
  let piece = 1 * MB;
  let resyncs = 0;
  const report = progressReporter(total, onProgress);
  report(0);

  for (;;) {
    const end = Math.min(offset + piece, total);
    const form = new FormData();
    form.append("kind", kind);
    form.append("upload_id", id);
    form.append("name", file.name);
    form.append("total", String(total));
    form.append("offset", String(offset));
    form.append("chunk", file.slice(offset, end), "chunk");

    const started = performance.now();
    let res;
    for (let attempt = 0; ; attempt++) {
      try {
        res = await upload(CHUNK_PATH, form, {
          signal,
          timeout: PIECE_TIMEOUT,
          onProgress: (_, e) => report(offset + Math.min(e.loaded, end - offset)),
        });
        break;
      } catch (err) {
        if (signal?.aborted) throw err;
        // The server stored a different amount than we thought: carry on from there.
        const received = Number(err instanceof ApiError ? err.payload?.received : NaN);
        if (Number.isFinite(received) && ++resyncs <= RETRIES) {
          offset = received;
          res = null;
          break;
        }
        // Anything else the server said on purpose (wrong type, too large) is final.
        if (err instanceof ApiError || attempt >= RETRIES) throw err;
        // A dropped or slow connection: smaller pieces, a short pause, again.
        piece = Math.max(PIECE_MIN, Math.floor(piece / 2));
        report(offset, { retrying: true });
        await wait(Math.min(15000, 1000 * 2 ** attempt), signal);
      }
    }
    if (!res) continue;
    resyncs = 0;
    if (res.done && res.url) {
      report(total);
      return String(res.url);
    }
    const stored = Number(res.received);
    if (!Number.isFinite(stored) || stored <= offset) throw new Error(`${file.name} didn't upload.`);
    // Size the next piece from how fast this one went.
    const secs = (performance.now() - started) / 1000;
    const speed = (stored - offset) / Math.max(secs, 0.2);
    piece = Math.min(PIECE_MAX, Math.max(PIECE_MIN, Math.floor(speed * PIECE_SECONDS)));
    offset = stored;
  }
}

/**
 * Upload a file and get its link back.
 * onProgress(percent, details) — details has loaded/total bytes and, for
 * pieced uploads, rate (bytes/s), eta (s) and retrying.
 * uploadId lets a retry of a pieced upload continue where it stopped.
 */
export async function uploadMedia(kind, file, { signal, onProgress, uploadId } = {}) {
  const spec = MEDIA[kind];
  if (!spec) throw new Error(`Unknown media kind: ${kind}`);
  if (spec.extensions && !spec.extensions.includes(extOf(file.name))) {
    throw new Error(`Only ${spec.extensions.join(", ").toUpperCase()} files are allowed.`);
  }
  if (!file.size) throw new Error(`${file.name} is empty.`);
  if (spec.maxBytes && file.size > spec.maxBytes) {
    const max = spec.maxBytes >= 1024 ** 3 ? formatBytes(spec.maxBytes) : `${Math.round(spec.maxBytes / 1e6)} MB`;
    throw new Error(`${file.name} is too large (max ${max}).`);
  }
  if (spec.chunked && (await chunkEndpointReady())) {
    return uploadInPieces(spec.chunked, file, { signal, onProgress, uploadId });
  }
  const form = new FormData();
  form.append(spec.field, file, file.name);
  const report = progressReporter(file.size, onProgress);
  const data = await upload(spec.path, form, {
    signal,
    onProgress: onProgress ? (_, e) => report(Math.min(e.loaded, file.size)) : undefined,
  });
  const url = spec.url(data);
  if (!url || !/^https?:\/\//i.test(String(url))) {
    throw new Error(typeof data?.message === "string" && data.message ? data.message : `${file.name} didn't upload.`);
  }
  return String(url);
}

// Several files were saved in one field joined by this marker.
export const SEP = "**CAMP**";
export const splitUrls = (value, list) =>
  (Array.isArray(list) && list.length ? list : String(value || "").split(SEP)).map((s) => String(s).trim()).filter(Boolean);

export const fileNameOf = (url = "") => decodeURIComponent(String(url).split("?")[0].split("/").pop() || "file");
