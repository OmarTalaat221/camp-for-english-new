import { useEffect, useRef, useState } from "react";
import { Alert, App, Button, Drawer, Input, Progress, Segmented, Upload } from "antd";
import {
  FileText,
  Image as ImageIcon,
  Mic,
  Music,
  Pause,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Type,
  UploadCloud,
  Video,
} from "lucide-react";
import RichTextEditor from "@/components/RichTextEditor";
import { MEDIA, SEP, fileNameOf, formatBytes, formatEta, newUploadId, splitUrls, uploadMedia } from "@/lib/media";
import { clock, useRecorder } from "@/lib/useRecorder";
import { errorText } from "@/lib/http";
import { cn } from "@/lib/cn";
import { INSTRUCTION_TYPES, useSaveInstruction } from "./api";

const ICONS = { text: Type, image: ImageIcon, video: Video, voice: Mic, file_attachment: FileText };
const MEDIA_KIND = { image: "image", video: "video", voice: "voice", file_attachment: "file" };
const MULTIPLE = { image: true, video: true };
const EMPTY = { text: "", image: [], video: [], voice: [], file_attachment: [] };

let uid = 0;
const nextId = () => `f${Date.now()}_${uid++}`;

// What the line under an uploading file says: how much, how fast, how long.
function uploadStatus(f) {
  const i = f.info || {};
  if (i.retrying) return "Connection dropped. Trying again…";
  const total = i.total || f.size;
  if (!i.loaded) return total ? `Starting… (${formatBytes(total)})` : "Starting…";
  return [
    `${formatBytes(i.loaded)} of ${formatBytes(total)}`,
    i.rate > 0 && `${formatBytes(i.rate)}/s`,
    i.eta > 0 && formatEta(i.eta),
  ]
    .filter(Boolean)
    .join(" · ");
}

// One file being uploaded or already uploaded:
// { id, name, size, url?, progress, info?, error?, file?, uploadId }
function FileList({ files, onRemove, onRetry, kind }) {
  if (!files.length) return null;
  return (
    <ul className="mt-3 flex flex-col gap-2">
      {files.map((f) => (
        <li key={f.id} className="flex items-center gap-3 rounded-xl border border-line bg-white px-3 py-2.5">
          {kind === "image" && f.url ? (
            <img src={f.url} alt="" className="size-10 rounded-md object-cover" />
          ) : (
            <span className="grid size-10 shrink-0 place-items-center rounded-md bg-surface text-muted">
              {kind === "video" ? <Video size={17} /> : kind === "voice" ? <Music size={17} /> : <FileText size={17} />}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-ink">{f.name}</p>
            {f.error ? (
              <p className="text-xs text-red-600">{f.error}</p>
            ) : f.url ? (
              <p className="text-xs text-emerald-700">Uploaded{f.size ? ` · ${formatBytes(f.size)}` : ""}</p>
            ) : (
              <>
                <Progress
                  percent={f.progress}
                  size="small"
                  strokeColor="#EB5E28"
                  status="active"
                  format={(p) => `${p}%`}
                  className="!mb-0"
                />
                <p className={cn("text-[11px] tabular-nums", f.info?.retrying ? "text-amber-600" : "text-muted")}>
                  {uploadStatus(f)}
                </p>
              </>
            )}
          </div>
          {f.error && f.file && (
            <Button size="small" icon={<RotateCcw size={13} />} onClick={() => onRetry(f)}>
              Retry
            </Button>
          )}
          <Button type="text" size="small" danger icon={<Trash2 size={15} />} onClick={() => onRemove(f)} aria-label="Remove" />
        </li>
      ))}
    </ul>
  );
}

function VoiceRecorder({ recorder }) {
  const r = recorder;
  if (!r.supported) return <Alert type="warning" showIcon message="This browser can't record audio. Upload a file instead." />;
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      {r.state === "done" && r.url ? (
        <>
          <div className="flex items-center gap-3">
            <audio src={r.url} controls className="flex-1" />
            <Button danger type="text" icon={<Trash2 size={15} />} onClick={r.reset}>
              Re-record
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted">Recording ready ({clock(r.seconds)}). It uploads when you send.</p>
        </>
      ) : r.state === "idle" ? (
        <div className="flex flex-col items-center gap-2 py-3">
          <button
            type="button"
            onClick={r.start}
            className="grid size-14 place-items-center rounded-full bg-brand-500 text-white shadow-lg shadow-brand-500/30 transition hover:bg-brand-600"
            aria-label="Start recording"
          >
            <Mic size={24} />
          </button>
          <p className="text-xs text-muted">Tap to start recording</p>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <span className={cn("size-2.5 rounded-full bg-red-500", r.state === "recording" && "animate-pulse")} />
          <span className="font-mono text-lg font-semibold tabular-nums text-ink">{clock(r.seconds)}</span>
          <span className="flex-1 text-xs text-muted">{r.state === "paused" ? "Paused" : "Recording…"}</span>
          {r.state === "recording" ? (
            <Button icon={<Pause size={15} />} onClick={r.pause}>
              Pause
            </Button>
          ) : (
            <Button icon={<Play size={15} />} onClick={r.resume}>
              Resume
            </Button>
          )}
          <Button type="primary" icon={<Square size={13} />} onClick={r.stop}>
            Stop
          </Button>
          <Button type="text" onClick={r.cancel}>
            Cancel
          </Button>
        </div>
      )}
      {r.error && <p className="mt-2 text-xs text-red-600">{r.error}</p>}
    </div>
  );
}

export default function InstructionComposer({ open, groupId, groupName, instruction, onClose }) {
  const { message, modal } = App.useApp();
  const save = useSaveInstruction(groupId);
  const recorder = useRecorder();
  const [title, setTitle] = useState("");
  const [type, setType] = useState("text");
  const [content, setContent] = useState(EMPTY);
  const [voiceMode, setVoiceMode] = useState("upload");
  const [saving, setSaving] = useState(false);
  const aborts = useRef(new Map());

  // Fill from the instruction being edited, or start clean.
  useEffect(() => {
    if (!open) return;
    recorder.cancel();
    setVoiceMode("upload");
    if (!instruction) {
      setTitle("");
      setType("text");
      setContent(EMPTY);
      return;
    }
    const t = instruction.instruction_type || "text";
    const next = { ...EMPTY };
    if (t === "text") next.text = instruction.instruction || "";
    else
      next[t] = splitUrls(instruction.instruction, instruction.instruction_array).map((url) => ({
        id: nextId(),
        name: fileNameOf(url),
        url,
        progress: 100,
      }));
    setTitle(instruction.title || "");
    setType(t);
    setContent(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, instruction]);

  const patchFile = (t, id, patch) =>
    setContent((c) => ({ ...c, [t]: c[t].map((f) => (f.id === id ? { ...f, ...patch } : f)) }));

  // Each file uploads on its own, with its own progress and its own cancel.
  // A failed file keeps its upload id, so Retry carries on from the last
  // piece the server stored instead of starting over.
  const startUpload = async (t, entry) => {
    const ctrl = new AbortController();
    aborts.current.set(entry.id, ctrl);
    try {
      const url = await uploadMedia(MEDIA_KIND[t], entry.file, {
        signal: ctrl.signal,
        uploadId: entry.uploadId,
        onProgress: (p, info) => patchFile(t, entry.id, { progress: p, info }),
      });
      patchFile(t, entry.id, { url, progress: 100, info: undefined, file: undefined });
    } catch (err) {
      if (!ctrl.signal.aborted) patchFile(t, entry.id, { error: errorText(err) || "Upload failed", info: undefined });
    } finally {
      aborts.current.delete(entry.id);
    }
  };

  const addFiles = (t, files) => {
    const list = MULTIPLE[t] ? files : files.slice(0, 1);
    const entries = list.map((file) => ({
      id: nextId(),
      name: file.name,
      size: file.size,
      progress: 0,
      file,
      uploadId: newUploadId(),
    }));
    setContent((c) => ({ ...c, [t]: MULTIPLE[t] ? [...c[t], ...entries] : entries }));
    entries.forEach((entry) => startUpload(t, entry));
  };

  const retryFile = (t, f) => {
    patchFile(t, f.id, { error: undefined, info: undefined });
    startUpload(t, f);
  };

  const removeFile = (t, f) => {
    aborts.current.get(f.id)?.abort();
    setContent((c) => ({ ...c, [t]: c[t].filter((x) => x.id !== f.id) }));
  };

  const pending = Object.values(content).flatMap((v) => (Array.isArray(v) ? v.filter((f) => !f.url && !f.error) : []));
  const uploading = pending.length > 0;
  // Overall progress across every file still going up, by bytes.
  const overall = (() => {
    const total = pending.reduce((s, f) => s + (f.size || 0), 0);
    if (!total) return 0;
    const done = pending.reduce((s, f) => s + ((f.size || 0) * (f.progress || 0)) / 100, 0);
    return Math.floor((done / total) * 100);
  })();

  // Leaving the page mid-upload loses the upload, so the browser asks first.
  useEffect(() => {
    if (!open || !uploading) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [open, uploading]);

  const forceClose = () => {
    aborts.current.forEach((c) => c.abort());
    aborts.current.clear();
    recorder.cancel();
    onClose();
  };

  const close = () => {
    if (!uploading) return forceClose();
    modal.confirm({
      title: "Stop the upload?",
      content: "Files are still uploading. If you close now, they stop and the instruction isn't sent.",
      okText: "Stop and close",
      okButtonProps: { danger: true },
      cancelText: "Keep uploading",
      onOk: forceClose,
    });
  };

  const submit = async () => {
    if (!title.trim()) return message.warning("Give the instruction a title");
    if (uploading) return message.info("Wait for the uploads to finish");
    let value = "";
    if (type === "text") {
      if (!content.text.trim()) return message.warning("Write the instruction");
      value = content.text;
    } else if (type === "voice" && voiceMode === "record") {
      if (recorder.state === "recording" || recorder.state === "paused") return message.warning("Stop the recording first");
      const file = recorder.toFile();
      if (!file) return message.warning("Record the voice note first");
      setSaving(true);
      try {
        value = await uploadMedia("voice", file);
      } catch (err) {
        setSaving(false);
        return message.error(errorText(err) || "The recording didn't upload");
      }
    } else {
      const urls = content[type].filter((f) => f.url).map((f) => f.url);
      if (!urls.length) return message.warning("Add a file first");
      value = urls.join(SEP);
    }

    setSaving(true);
    try {
      const res = await save.mutateAsync({ id: instruction?.id, title: title.trim(), type, content: value });
      message.success(instruction ? "Instruction updated" : res?.message || "Instruction sent to the group");
      onClose();
    } catch (err) {
      message.error(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const kind = MEDIA_KIND[type];
  const others = INSTRUCTION_TYPES.filter((t) => t.value !== type).filter((t) =>
    t.value === "text" ? !!content.text : content[t.value].length > 0
  );

  return (
    <Drawer
      open={open}
      onClose={close}
      width={640}
      title={
        <div>
          <div className="text-base font-bold text-teal-900">{instruction ? "Edit instruction" : "New instruction"}</div>
          <div className="text-xs font-normal text-muted">{groupName}</div>
        </div>
      }
      footer={
        <div className="flex items-center justify-between gap-3 py-1">
          <p className="text-xs text-muted">
            {instruction ? "Editing doesn't notify the students again." : "Every student in the group gets a notification."}
          </p>
          <div className="flex gap-2">
            <Button onClick={close}>Cancel</Button>
            <Button type="primary" loading={saving} disabled={uploading} onClick={submit}>
              {uploading ? `Uploading… ${overall}%` : instruction ? "Save changes" : "Send to the group"}
            </Button>
          </div>
        </div>
      }
    >
      <label className="mb-1.5 block text-[13px] font-semibold text-ink">Title</label>
      <Input
        size="large"
        value={title}
        dir="auto"
        onChange={(e) => setTitle(e.target.value)}
        placeholder="e.g. Homework for Session 4"
        maxLength={200}
      />

      <label className="mb-1.5 mt-5 block text-[13px] font-semibold text-ink">What are you sending?</label>
      <div className="grid grid-cols-5 gap-2">
        {INSTRUCTION_TYPES.map((t) => {
          const Icon = ICONS[t.value];
          const on = t.value === type;
          const filled = t.value === "text" ? !!content.text : content[t.value].length > 0;
          return (
            <button
              key={t.value}
              type="button"
              onClick={() => setType(t.value)}
              className={cn(
                "relative flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-xs font-semibold transition",
                on ? "border-brand-400 bg-brand-50 text-brand-700" : "border-line bg-white text-slate-600 hover:border-slate-300"
              )}
            >
              <Icon size={19} />
              {t.label}
              {filled && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-emerald-500" />}
            </button>
          );
        })}
      </div>

      {others.length > 0 && (
        <Alert
          className="!mt-3"
          type="info"
          showIcon
          message={`Only the ${INSTRUCTION_TYPES.find((t) => t.value === type).label.toLowerCase()} is sent. What you added under ${others.map((o) => o.label).join(", ")} is kept here but not sent.`}
        />
      )}

      <div className="mt-5">
        {type === "text" && (
          <RichTextEditor value={content.text} onChange={(v) => setContent((c) => ({ ...c, text: v }))} />
        )}

        {type === "voice" && (
          <Segmented
            className="!mb-3"
            value={voiceMode}
            onChange={setVoiceMode}
            options={[
              { value: "upload", label: "Upload a file" },
              { value: "record", label: "Record now" },
            ]}
          />
        )}

        {type === "voice" && voiceMode === "record" ? (
          <VoiceRecorder recorder={recorder} />
        ) : (
          type !== "text" && (
            <>
              <Upload.Dragger
                multiple={!!MULTIPLE[type]}
                accept={MEDIA[kind].accept}
                showUploadList={false}
                beforeUpload={(file, list) => {
                  // antd calls this once per file; hand the batch over once.
                  if (file === list[0]) addFiles(type, list);
                  return false;
                }}
              >
                <div className="flex flex-col items-center gap-1.5 py-4">
                  <UploadCloud size={28} className="text-brand-500" />
                  <p className="text-sm font-semibold text-ink">
                    {MULTIPLE[type] ? "Drop files here or click to choose" : "Drop a file here or click to choose"}
                  </p>
                  <p className="text-xs text-muted">
                    {type === "image" && "Any image. You can add several."}
                    {type === "video" && "MP4, MOV, AVI, MKV or WebM. You can add several."}
                    {type === "voice" && "MP3, M4A, WAV, OGG or AAC, up to 30 MB."}
                    {type === "file_attachment" && "PDF or PowerPoint, up to 50 MB."}
                  </p>
                </div>
              </Upload.Dragger>
              <FileList
                kind={kind}
                files={content[type]}
                onRemove={(f) => removeFile(type, f)}
                onRetry={(f) => retryFile(type, f)}
              />
            </>
          )
        )}
      </div>
    </Drawer>
  );
}
