import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  where,
  writeBatch,
} from "firebase/firestore";
import { ApiError } from "@/lib/http";
import { db } from "./firebase";
import { archiveMessages, notifyStudent, selectArchived } from "./api";

// One chat room: rooms/{roomAdminId}_room_{studentId}. Ported from the
// current dashboard so it reads and writes exactly the same documents the
// mobile app does. The newest page is live; older pages come from Firestore
// and then from the MySQL archive (and a page read from Firestore is moved
// into the archive, as before, so Firestore stays small).

const PAGE_SIZE = 30;
const dbId = (id) => `db_${id}`;
export const isArchivedId = (id) => typeof id === "string" && id.startsWith("db_");

const MEDIA_PREVIEW = {
  image: "Sent a photo",
  video: "Sent a video",
  audio: "Sent a voice message",
  document: "Sent a file",
};

function mapMessage(d) {
  const data = d.data();
  return {
    _id: d.id,
    text: data.text || "",
    createdAt: data.createdAt?.toDate?.() || new Date(),
    senderId: data.senderId,
    senderName: data.senderName,
    isAdmin: data.senderRole === "admin",
    type: data.messageType || "text",
    mediaUrl: data.mediaUrl || null,
    fileName: data.fileName || "",
    seen: !!data.seen,
  };
}

function mapArchivedRow(row) {
  const isAdmin = row.sender_type === "admin";
  return {
    _id: dbId(row.message_id),
    text: row.body || "",
    createdAt: new Date(String(row.created_at).replace(" ", "T")),
    senderId: isAdmin ? row.sender_admin_id : row.sender_student_id,
    senderName: row.sender_name,
    isAdmin,
    type: row.message_type || "text",
    mediaUrl: row.media_url || null,
    fileName: row.file_name || "",
    seen: true,
  };
}

function toArchivePayload(d) {
  const data = d.data();
  const isAdmin = data.senderRole === "admin";
  return {
    firestore_message_id: d.id,
    sender_type: isAdmin ? "admin" : "student",
    sender_admin_id: isAdmin ? data.senderId : null,
    sender_student_id: isAdmin ? null : data.senderId,
    sender_name: data.senderName || null,
    message_type: data.messageType || "text",
    body: data.text || "",
    media_url: data.mediaUrl || null,
    thumbnail_url: data.thumbnailUrl || null,
    file_name: data.fileName || null,
    created_at: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
  };
}

export function useChatRoom({ adminId, senderName, roomAdminId, studentId }) {
  const roomId = roomAdminId && studentId ? `${roomAdminId}_room_${studentId}` : null;

  const [live, setLive] = useState([]);
  const [older, setOlder] = useState([]);
  const [pending, setPending] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  const cursor = useRef(null);
  const windowRef = useRef([]);
  const firestoreDone = useRef(false);
  const dbCursor = useRef(null);

  // The room document has to exist for the inbox to find it.
  useEffect(() => {
    if (!roomId) return;
    const ref = doc(db, "rooms", roomId);
    getDoc(ref)
      .then((snap) => {
        if (!snap.exists()) {
          return setDoc(ref, {
            adminId: roomAdminId,
            studentId: String(studentId),
            createdAt: serverTimestamp(),
            lastMessage: null,
            lastMessageAt: null,
          });
        }
        return null;
      })
      .catch((e) => console.error("ensure room failed", e));
  }, [roomId, roomAdminId, studentId]);

  useEffect(() => {
    if (!roomId) return undefined;
    setLoading(true);
    setLive([]);
    setOlder([]);
    setPending([]);
    setHasMore(false);
    cursor.current = null;
    windowRef.current = [];
    firestoreDone.current = false;
    dbCursor.current = null;
    let first = true;

    const q = query(collection(db, "rooms", roomId, "messages"), orderBy("createdAt", "desc"), limit(PAGE_SIZE));
    return onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs.slice().reverse();
        const msgs = docs.map(mapMessage);
        const ids = new Set(msgs.map((m) => m._id));
        const oldest = msgs[0]?.createdAt;
        // Pushed out of the live window by newer messages: keep as history.
        const slid = windowRef.current.filter((m) => !ids.has(m._id) && oldest && m.createdAt <= oldest);
        if (slid.length) setOlder((prev) => [...prev, ...slid]);
        windowRef.current = msgs;
        setLive(msgs);
        setPending((prev) => prev.filter((m) => !ids.has(m._id)));
        if (first) {
          first = false;
          if (docs.length) cursor.current = docs[0];
          else firestoreDone.current = true;
          // Older messages may sit in the archive even when Firestore holds
          // less than a page, so "Load older" is always offered once. (The
          // old screen offered it only after a full page, which hid archived
          // history for good.)
          setHasMore(true);
        }
        setLoading(false);
      },
      (err) => {
        console.error("chat listener failed", err);
        setLoading(false);
      }
    );
  }, [roomId]);

  // Move a page read from Firestore into the archive, then delete from
  // Firestore only what the archive confirmed. A failure deletes nothing.
  const archiveAndPrune = useCallback(
    async (docs) => {
      try {
        const res = await archiveMessages({ studentId, roomId, messages: docs.map(toArchivePayload) });
        const confirmed = new Set(res?.confirmed_ids || []);
        const toDelete = docs.filter((d) => confirmed.has(d.id));
        if (!toDelete.length) return;
        const batch = writeBatch(db);
        toDelete.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      } catch (e) {
        console.error("archive failed; Firestore left as it was", e);
      }
    },
    [studentId, roomId]
  );

  const loadOlder = useCallback(async () => {
    if (!roomId || loadingOlder || !hasMore) return;
    setLoadingOlder(true);
    try {
      if (!firestoreDone.current && cursor.current) {
        const snap = await getDocs(
          query(collection(db, "rooms", roomId, "messages"), orderBy("createdAt", "desc"), startAfter(cursor.current), limit(PAGE_SIZE))
        );
        const docs = snap.docs.slice().reverse();
        if (docs.length) {
          cursor.current = docs[0];
          setOlder((prev) => [...docs.map(mapMessage), ...prev]);
          archiveAndPrune(docs);
        }
        if (snap.size === PAGE_SIZE) return;
        firestoreDone.current = true;
      }

      const boundary = cursor.current?.data?.()?.createdAt;
      const before = !dbCursor.current && boundary?.toDate ? boundary.toDate().toISOString() : undefined;
      const res = await selectArchived({ studentId, roomId, beforeId: dbCursor.current, before, limit: PAGE_SIZE });
      const rows = Array.isArray(res?.message) ? res.message : [];
      if (rows.length) {
        dbCursor.current = res.next_before_id ?? rows[rows.length - 1].message_id;
        setOlder((prev) => {
          const shown = new Set([...prev.map((m) => m._id), ...windowRef.current.map((m) => m._id)]);
          const fresh = rows.filter((r) => !r.firestore_message_id || !shown.has(r.firestore_message_id));
          return [...fresh.slice().reverse().map(mapArchivedRow), ...prev];
        });
      }
      setHasMore(!!res?.has_more);
    } catch (e) {
      console.error("load older failed", e);
      // The archive answered "error": nothing more to offer, as before. A
      // network failure keeps the button so pressing it again is the retry.
      if (e instanceof ApiError) setHasMore(false);
    } finally {
      setLoadingOlder(false);
    }
  }, [roomId, loadingOlder, hasMore, studentId, archiveAndPrune]);

  const messages = useMemo(() => {
    const byId = new Map();
    [...older, ...pending, ...live].forEach((m) => byId.set(m._id, m));
    return [...byId.values()].sort((a, b) => a.createdAt - b.createdAt);
  }, [older, pending, live]);

  const unseenFromStudent = useMemo(() => live.filter((m) => !m.isAdmin && !m.seen).length, [live]);

  // The header's unread number, as before: nothing unseen in the newest page
  // means nothing older is unseen either (no read at all); otherwise one
  // aggregation read gives the exact count, falling back to the page's own.
  const [unreadCount, setUnreadCount] = useState(0);
  useEffect(() => {
    if (!roomId || unseenFromStudent === 0) {
      setUnreadCount(0);
      return undefined;
    }
    let cancelled = false;
    getCountFromServer(
      query(collection(db, "rooms", roomId, "messages"), where("senderRole", "==", "student"), where("seen", "==", false))
    )
      .then((snap) => !cancelled && setUnreadCount(snap.data().count))
      .catch(() => !cancelled && setUnreadCount(unseenFromStudent));
    return () => {
      cancelled = true;
    };
  }, [roomId, unseenFromStudent]);

  const markSeen = useCallback(async () => {
    if (!roomId) return;
    const snap = await getDocs(
      query(collection(db, "rooms", roomId, "messages"), where("senderRole", "==", "student"), where("seen", "==", false))
    );
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.update(d.ref, { seen: true }));
    batch.set(doc(db, "rooms", roomId), { hasUnreadStudentMessage: false, unreadStudentCount: 0 }, { merge: true });
    await batch.commit();
  }, [roomId]);

  // Write a message. The local copy shows at once; if the write fails it is
  // taken back off the screen and the error goes to the caller (the old
  // screen left a ghost message and lost the text).
  const send = useCallback(
    async ({ text = "", type = "text", mediaUrl = null, fileName = "" }) => {
      if (!roomId) return;
      const ref = doc(collection(db, "rooms", roomId, "messages"));
      const payload = {
        text: text.trim(),
        senderId: adminId,
        senderName,
        senderRole: "admin",
        messageType: type,
        createdAt: serverTimestamp(),
        seen: false,
      };
      if (type !== "text") Object.assign(payload, { mediaUrl, thumbnailUrl: null, fileName });

      setPending((prev) => [
        ...prev,
        { _id: ref.id, text: payload.text, createdAt: new Date(), senderId: adminId, senderName, isAdmin: true, type, mediaUrl, fileName, seen: false, sending: true },
      ]);

      try {
        await setDoc(ref, payload);
        await setDoc(
          doc(db, "rooms", roomId),
          {
            lastMessage: type === "text" ? payload.text : `[${type}]`,
            lastMessageAt: serverTimestamp(),
            lastSenderRole: "admin",
            lastSenderId: adminId,
            hasUnreadStudentMessage: false,
            unreadStudentCount: 0,
          },
          { merge: true }
        );
      } catch (e) {
        setPending((prev) => prev.filter((m) => m._id !== ref.id));
        throw e;
      }

      // The push is best-effort: the message is already delivered.
      notifyStudent({
        adminId,
        studentId,
        roomId,
        body: type === "text" ? payload.text : MEDIA_PREVIEW[type] || "Sent an attachment",
      }).catch((e) => console.error("push failed; message was sent", e));
    },
    [roomId, adminId, senderName, studentId]
  );

  const remove = useCallback(
    async (id) => {
      if (!roomId || isArchivedId(id)) return;
      await deleteDoc(doc(db, "rooms", roomId, "messages", id));
      setOlder((prev) => prev.filter((m) => m._id !== id));
      setPending((prev) => prev.filter((m) => m._id !== id));
    },
    [roomId]
  );

  return { roomId, messages, loading, hasMore, loadingOlder, loadOlder, send, remove, markSeen, unseenFromStudent, unreadCount };
}
