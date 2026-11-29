import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { App, Button, Image, Input, Popconfirm, Progress, Spin, Tooltip } from "antd";
import dayjs from "dayjs";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  FileText,
  Lock,
  Mic,
  Paperclip,
  Pause,
  Play,
  SendHorizontal,
  Square,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { Link } from "react-router-dom";
import { StudentAvatar } from "@/components/StudentAvatar";
import { useAuth } from "@/features/auth/AuthContext";
import { errorText } from "@/lib/http";
import { MEDIA, fileNameOf, formatBytes, formatEta, uploadMedia } from "@/lib/media";
import { clock, useRecorder } from "@/lib/useRecorder";
import { cn } from "@/lib/cn";
import { db } from "./firebase";
import { resolveAccess } from "./api";
import { isArchivedId, useChatRoom } from "./useChatRoom";

/* ------------------------------------------------------------------ *
 * Which room to open. A student's chat belongs to their instructor
 * (rooms/{instructorId}_room_{studentId}); a supervisor opening it joins
 * that room rather than starting their own. Same rule as before.
 * ------------------------------------------------------------------ */
function useRoomResolution(studentId, preferredRoomAdmin) {
  const { adminId } = useAuth();
  const [state, setState] = useState({ status: "checking" });

  useEffect(() => {
    if (!adminId || !studentId) return undefined;
    let cancelled = false;
    setState({ status: "checking" });
    (async () => {
      let access;
      try {
        access = await resolveAccess(adminId, studentId);
      } catch {
        if (!cancelled) setState({ status: "denied", reason: "Couldn't check access to this chat. Try again." });
        return;
      }
      if (!access?.allowed) {
        if (!cancelled)
          setState({
            status: "denied",
            reason: access?.reason || "Only the student's instructor or a super admin can open this chat.",
          });
        return;
      }
      const assigned = (access.assigned_admin_ids || []).map(String);
      if (preferredRoomAdmin) {
        if (!cancelled) setState({ status: "ready", roomAdminId: String(preferredRoomAdmin), assigned });
        return;
      }
      let pick = null;
      try {
        const found = new Map();
        const byStudent = await getDocs(query(collection(db, "rooms"), where("studentId", "==", String(studentId))));
        byStudent.docs.forEach((d) => found.set(d.id, d.data()));
        await Promise.all(
          assigned.map(async (a) => {
            const id = `${a}_room_${studentId}`;
            if (found.has(id)) return;
            const snap = await getDoc(doc(db, "rooms", id));
            if (snap.exists()) found.set(id, snap.data());
          })
        );
        const rooms = [...found.entries()].map(([id, data]) => ({
          adminId: id.split("_room_")[0],
          at: data.lastMessageAt?.toMillis?.() || 0,
        }));
        const newest = (list) => list.sort((a, b) => b.at - a.at)[0]?.adminId;
        pick = newest(rooms.filter((r) => assigned.includes(r.adminId))) || assigned[0] || newest(rooms) || String(adminId);
      } catch {
        // Firestore couldn't be searched. The old screen fell back to the
        // viewer's own room here; the instructor's room is the one the
        // student's app opens, so that comes first (same rule as above).
        pick = assigned[0] || String(adminId);
      }
      if (!cancelled) setState({ status: "ready", roomAdminId: pick, assigned });
    })();
    return () => {
      cancelled = true;
    };
  }, [adminId, studentId, preferredRoomAdmin]);

  return state;
}

/* ------------------------------------------------------------------ *
 * Bubbles
 * ------------------------------------------------------------------ */

const dayLabel = (d) => {
  const day = dayjs(d);
  if (day.isSame(dayjs(), "day")) return "Today";
  if (day.isSame(dayjs().subtract(1, "day"), "day")) return "Yesterday";
  return day.format("dddd, MMM D");
};

function MessageBody({ m, mine }) {
  if (m.type === "image" && m.mediaUrl)
    return <Image src={m.mediaUrl} width={220} className="rounded-lg" style={{ maxHeight: 280, objectFit: "cover" }} />;
  if (m.type === "video" && m.mediaUrl) return <video src={m.mediaUrl} controls preload="metadata" className="max-h-72 w-64 rounded-lg bg-black" />;
  if (m.type === "audio" && m.mediaUrl) return <audio src={m.mediaUrl} controls preload="none" className="w-64 max-w-full" />;
  if (m.type === "document" && m.mediaUrl)
    return (
      <a
        href={m.mediaUrl}
        target="_blank"
        rel="noreferrer"
        className={cn(
          "flex items-center gap-2.5 rounded-lg px-3 py-2",
          mine ? "bg-white/15 text-white hover:bg-white/25" : "bg-surface text-ink hover:bg-slate-100"
        )}
      >
        <FileText size={20} />
        <span className="max-w-48 truncate text-[13px] font-medium">{m.fileName || fileNameOf(m.mediaUrl)}</span>
      </a>
    );
  return (
    <p dir="auto" className="whitespace-pre-wrap break-words text-[14px] leading-relaxed">
      {m.text}
    </p>
  );
}

function Bubble({ m, adminId, student, onDelete }) {
  const mine = m.isAdmin && String(m.senderId) === String(adminId);
  const staff = m.isAdmin && !mine;
  return (
    <div className={cn("group flex items-end gap-2", m.isAdmin ? "justify-end" : "justify-start")}>
      {!m.isAdmin && <StudentAvatar name={student?.name || m.senderName} image={student?.image} id={m.senderId} size={28} />}
      {mine && !isArchivedId(m._id) && !m.sending && (
        <Popconfirm title="Delete this message?" okText="Delete" okButtonProps={{ danger: true }} onConfirm={() => onDelete(m._id)}>
          <button
            type="button"
            className="mb-2 hidden rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 group-hover:block"
            aria-label="Delete message"
          >
            <Trash2 size={14} />
          </button>
        </Popconfirm>
      )}
      <div
        className={cn(
          "max-w-[75%] rounded-2xl px-3.5 py-2 shadow-sm",
          mine && "rounded-br-md bg-brand-500 text-white",
          staff && "rounded-br-md bg-teal-50 text-ink ring-1 ring-teal-100",
          !m.isAdmin && "rounded-bl-md bg-white text-ink ring-1 ring-line"
        )}
      >
        {(staff || !m.isAdmin) && (
          <p className={cn("mb-0.5 text-[11px] font-semibold", staff ? "text-teal-700" : "text-act-chat")}>
            {m.senderName || (m.isAdmin ? "Staff" : student?.name)}
            {staff && <span className="ml-1 font-normal text-muted">· staff</span>}
          </p>
        )}
        <MessageBody m={m} mine={mine} />
        <div className={cn("mt-1 flex items-center justify-end gap-1 text-[10.5px]", mine ? "text-white/75" : "text-muted")}>
          {dayjs(m.createdAt).format("h:mm A")}
          {m.isAdmin &&
            (m.sending ? (
              <Check size={13} />
            ) : (
              <CheckCheck size={13} className={m.seen ? (mine ? "text-white" : "text-act-students") : ""} />
            ))}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Composer
 * ------------------------------------------------------------------ */

const kindOf = (file) => {
  if (file.type.startsWith("image/")) return ["image", "image"];
  if (file.type.startsWith("video/")) return ["video", "video"];
  return ["file", "document"];
};

function Composer({ onSendText, onSendMedia, disabled }) {
  const { message } = App.useApp();
  const [text, setText] = useState("");
  const [upload, setUpload] = useState(null); // { name, progress, abort }
  const fileInput = useRef(null);
  const rec = useRecorder();
  const busy = !!upload || disabled;

  const sendText = async () => {
    const value = text.trim();
    if (!value) return;
    setText("");
    try {
      await onSendText(value);
    } catch (e) {
      setText(value); // nothing is lost on a failed send
      message.error(errorText(e) || "Message not sent");
    }
  };

  const sendFile = async (file, kind, type) => {
    const ctrl = new AbortController();
    setUpload({ name: file.name, size: file.size, progress: 0, abort: () => ctrl.abort() });
    try {
      const url = await uploadMedia(kind, file, {
        signal: ctrl.signal,
        onProgress: (p, info) => setUpload((u) => u && { ...u, progress: p, info }),
      });
      await onSendMedia({ type, mediaUrl: url, fileName: file.name });
    } catch (e) {
      if (!ctrl.signal.aborted) message.error(errorText(e) || "Upload failed");
    } finally {
      setUpload(null);
    }
  };

  const sendRecording = async () => {
    const recorded = rec.toFile();
    if (!recorded) return;
    // Same file name as the old screen wrote into the message's fileName.
    const ext = recorded.name.split(".").pop();
    const file = new File([recorded], `audio_${Date.now()}.${ext}`, { type: recorded.type });
    rec.reset();
    await sendFile(file, "voice", "audio");
  };

  if (rec.state !== "idle") {
    return (
      <div className="flex items-center gap-3 border-t border-line bg-white px-4 py-3">
        {rec.state === "done" && rec.url ? (
          <>
            <Button type="text" danger icon={<Trash2 size={16} />} onClick={rec.reset} aria-label="Discard" />
            <audio src={rec.url} controls className="h-10 flex-1" />
            <Button type="primary" shape="circle" size="large" icon={<SendHorizontal size={18} />} onClick={sendRecording} aria-label="Send voice note" />
          </>
        ) : (
          <>
            <Button type="text" icon={<X size={16} />} onClick={rec.cancel} aria-label="Cancel recording" />
            <span className={cn("size-2.5 rounded-full bg-red-500", rec.state === "recording" && "animate-pulse")} />
            <span className="font-mono font-semibold tabular-nums">{clock(rec.seconds)}</span>
            <span className="flex-1 text-xs text-muted">{rec.state === "paused" ? "Paused" : "Recording…"}</span>
            {rec.state === "recording" ? (
              <Button icon={<Pause size={15} />} onClick={rec.pause} aria-label="Pause" />
            ) : (
              <Button icon={<Play size={15} />} onClick={rec.resume} aria-label="Resume" />
            )}
            <Button type="primary" icon={<Square size={13} />} onClick={rec.stop}>
              Done
            </Button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="border-t border-line bg-white px-3 py-3 sm:px-4">
      {upload && (
        <div className="mb-2 flex items-center gap-3 rounded-lg bg-surface px-3 py-2">
          <Paperclip size={15} className="text-muted" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium">{upload.name}</p>
            <Progress percent={upload.progress} size="small" status="active" strokeColor="#EB5E28" className="!mb-0" />
            <p className={cn("text-[11px] tabular-nums", upload.info?.retrying ? "text-amber-600" : "text-muted")}>
              {upload.info?.retrying
                ? "Connection dropped. Trying again…"
                : [
                    `${formatBytes(upload.info?.loaded || 0)} of ${formatBytes(upload.size)}`,
                    upload.info?.rate > 0 && `${formatBytes(upload.info.rate)}/s`,
                    upload.info?.eta > 0 && formatEta(upload.info.eta),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
            </p>
          </div>
          <Button size="small" type="text" onClick={upload.abort}>
            Cancel
          </Button>
        </div>
      )}
      {rec.error && <p className="mb-2 text-xs text-red-600">{rec.error}</p>}
      <div className="flex items-end gap-2">
        <Tooltip title="Photo, video or PDF">
          <Button type="text" icon={<Paperclip size={19} />} disabled={busy} onClick={() => fileInput.current?.click()} aria-label="Attach" />
        </Tooltip>
        <input
          ref={fileInput}
          type="file"
          hidden
          accept={`image/*,${MEDIA.video.accept},${MEDIA.file.accept}`}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) sendFile(file, ...kindOf(file));
          }}
        />
        <Input.TextArea
          value={text}
          dir="auto"
          disabled={busy}
          onChange={(e) => setText(e.target.value)}
          onPressEnter={(e) => {
            if (!e.shiftKey) {
              e.preventDefault();
              sendText();
            }
          }}
          autoSize={{ minRows: 1, maxRows: 5 }}
          placeholder="Write a message"
          className="!rounded-2xl"
        />
        {text.trim() ? (
          <Button type="primary" shape="circle" size="large" icon={<SendHorizontal size={18} />} onClick={sendText} aria-label="Send" />
        ) : (
          <Tooltip title={rec.supported ? "Record a voice note" : "This browser can't record"}>
            <Button shape="circle" size="large" icon={<Mic size={18} />} disabled={busy || !rec.supported} onClick={rec.start} aria-label="Record voice note" />
          </Tooltip>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * The room
 * ------------------------------------------------------------------ */

export default function ChatRoom({ studentId, roomAdminParam, student, subtitle, onBack }) {
  const { admin, adminId } = useAuth();
  const resolution = useRoomResolution(studentId, roomAdminParam);
  const room = useChatRoom({
    adminId,
    senderName: admin?.name || "Camp For English",
    roomAdminId: resolution.status === "ready" ? resolution.roomAdminId : null,
    studentId,
  });
  const scroller = useRef(null);
  const atBottom = useRef(true);
  const lastId = room.messages[room.messages.length - 1]?._id;

  // Seen ticks belong to the room's own instructor. Someone else just looking
  // in (a supervisor) doesn't clear the instructor's unread; they do once they
  // reply. (The old screen cleared it for anyone who opened the chat.)
  const isOwner = resolution.status === "ready" && String(resolution.roomAdminId) === String(adminId);
  // As before, on opening and on every new message, and even when nothing in
  // view is unseen: this is also what clears a stale unread flag on the room
  // (or unseen messages older than the newest page).
  useEffect(() => {
    if (isOwner && room.roomId && lastId) room.markSeen().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOwner, room.roomId, lastId]);

  // Stay pinned to the newest message unless the reader scrolled up.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [lastId, room.loading]);

  const onScroll = (e) => {
    const el = e.currentTarget;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const loadOlder = async () => {
    const el = scroller.current;
    const before = el?.scrollHeight || 0;
    atBottom.current = false;
    await room.loadOlder();
    requestAnimationFrame(() => {
      if (el) el.scrollTop = el.scrollHeight - before;
    });
  };

  const afterSend = () => {
    atBottom.current = true;
    if (!isOwner) room.markSeen().catch(() => {});
  };

  const name = student?.name || `Student #${studentId}`;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-3 border-b border-line bg-white px-4 py-3">
        {onBack && <Button type="text" icon={<ArrowLeft size={18} />} onClick={onBack} className="lg:!hidden" aria-label="Back" />}
        <StudentAvatar name={name} image={student?.image} id={studentId} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-ink">{name}</p>
          <p className="truncate text-xs text-muted">{subtitle || (student?.phone ? student.phone : "Student")}</p>
        </div>
        {room.unreadCount > 0 && (
          <span className="shrink-0 rounded-full bg-brand-500 px-2 py-0.5 text-[11px] font-bold text-white">
            {room.unreadCount} new message{room.unreadCount === 1 ? "" : "s"}
          </span>
        )}
        <Tooltip title="Open profile">
          <Link to={`/students/${studentId}`}>
            <Button type="text" icon={<UserRound size={18} />} aria-label="Open profile" />
          </Link>
        </Tooltip>
      </header>

      {resolution.status === "checking" ? (
        <div className="grid flex-1 place-items-center bg-surface">
          <Spin tip="Opening chat…" />
        </div>
      ) : resolution.status === "denied" ? (
        <div className="grid flex-1 place-items-center bg-surface px-6 text-center">
          <div>
            <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-slate-100 text-slate-500">
              <Lock size={22} />
            </div>
            <p className="mt-3 font-semibold text-ink">You can't open this chat</p>
            <p className="mt-1 max-w-sm text-sm text-muted">{resolution.reason}</p>
          </div>
        </div>
      ) : (
        <>
          <div ref={scroller} onScroll={onScroll} className="scroll-thin min-h-0 flex-1 overflow-y-auto bg-[#f4f6f8] px-3 py-4 sm:px-6">
            {room.loading ? (
              <div className="grid h-full place-items-center">
                <Spin />
              </div>
            ) : (
              <div className="mx-auto flex max-w-3xl flex-col gap-2">
                {room.hasMore && (
                  <div className="mb-2 text-center">
                    <Button size="small" loading={room.loadingOlder} onClick={loadOlder}>
                      Load older messages
                    </Button>
                  </div>
                )}
                {room.messages.length === 0 && (
                  <p className="py-16 text-center text-sm text-muted">No messages yet. Say hello 👋</p>
                )}
                {room.messages.map((m, i) => {
                  const prev = room.messages[i - 1];
                  const newDay = !prev || !dayjs(prev.createdAt).isSame(m.createdAt, "day");
                  return (
                    <Fragment key={m._id}>
                      {newDay && (
                        <div className="my-2 text-center">
                          <span className="rounded-full bg-white px-3 py-1 text-[11px] font-medium text-muted shadow-sm">
                            {dayLabel(m.createdAt)}
                          </span>
                        </div>
                      )}
                      <Bubble m={m} adminId={adminId} student={student} onDelete={room.remove} />
                    </Fragment>
                  );
                })}
              </div>
            )}
          </div>
          <Composer
            disabled={!room.roomId}
            onSendText={async (text) => {
              await room.send({ text });
              afterSend();
            }}
            onSendMedia={async (m) => {
              await room.send(m);
              afterSend();
            }}
          />
        </>
      )}
    </div>
  );
}
