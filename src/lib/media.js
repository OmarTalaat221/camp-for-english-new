import { upload } from "./http";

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
    url: (d) => d?.message,
  },
};

const extOf = (name = "") => name.split(".").pop().toLowerCase();

export async function uploadMedia(kind, file, { signal, onProgress } = {}) {
  const spec = MEDIA[kind];
  if (!spec) throw new Error(`Unknown media kind: ${kind}`);
  if (spec.extensions && !spec.extensions.includes(extOf(file.name))) {
    throw new Error(`Only ${spec.extensions.join(", ").toUpperCase()} files are allowed.`);
  }
  if (spec.maxBytes && file.size > spec.maxBytes) {
    throw new Error(`${file.name} is too large (max ${Math.round(spec.maxBytes / 1e6)} MB).`);
  }
  const form = new FormData();
  form.append(spec.field, file, file.name);
  const data = await upload(spec.path, form, { signal, onProgress });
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
