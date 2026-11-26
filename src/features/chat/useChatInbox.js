import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { collection, documentId, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { db } from "./firebase";
import { resolveInbox } from "./api";

// The chats an admin may see, live from Firestore. Who may see which student
// comes from the PHP side (resolve_chat_inbox): a super admin sees every room,
// anyone else the rooms of students in their groups plus rooms they own.
// One row per room: a student with two instructors has two chats.

const ROOM_LIMIT = 200;
const IN_CHUNK = 30; // Firestore's limit for an "in" filter

const chunk = (items, size) => {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

// Rooms created by the app carry no adminId/studentId fields, but the id
// always is {adminId}_room_{studentId}.
const idsFromRoomId = (id) => {
  const m = /^(\d+)_room_(\d+)$/.exec(id || "");
  return m ? { adminId: m[1], studentId: m[2] } : {};
};

const mapRoom = (d) => {
  const data = d.data();
  const fromId = idsFromRoomId(d.id);
  return {
    roomId: d.id,
    adminId: data.adminId != null ? String(data.adminId) : fromId.adminId || null,
    studentId: data.studentId != null ? String(data.studentId) : fromId.studentId || null,
    lastMessage: data.lastMessage || "",
    lastMessageAt: data.lastMessageAt?.toDate ? data.lastMessageAt.toDate() : null,
    lastSenderRole: data.lastSenderRole || null,
    hasUnread: data.hasUnreadStudentMessage === true,
    unreadCount: Number(data.unreadStudentCount) || 0,
  };
};

export function useChatInbox({ adminId, withDetails = true }) {
  const [rooms, setRooms] = useState([]);
  const [students, setStudents] = useState({});
  const [scope, setScope] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(0);
  const fetched = useRef(new Set());
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    if (!adminId) return undefined;
    let cancelled = false;
    setLoading(true);
    setError(null);
    resolveInbox(adminId)
      .then((res) => {
        if (cancelled) return;
        setScope({
          kind: res.scope,
          adminId: String(adminId),
          studentIds: (res.student_ids || []).map(String),
        });
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e?.message || "Couldn't load the chats.");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [adminId]);

  useEffect(() => {
    if (!scope) return undefined;
    const ref = collection(db, "rooms");
    const queries =
      scope.kind === "all"
        ? [query(ref, orderBy("lastMessageAt", "desc"), limit(ROOM_LIMIT))]
        : [
            ...chunk(scope.studentIds, IN_CHUNK).map((ids) => query(ref, where("studentId", "in", ids))),
            query(ref, where(documentId(), ">=", `${scope.adminId}_room_`), where(documentId(), "<", `${scope.adminId}_room__`)),
          ];
    const buckets = queries.map(() => []);
    const publish = () => {
      const merged = new Map();
      buckets.flat().forEach((r) => merged.set(r.roomId, r));
      setRooms([...merged.values()]);
      setLoading(false);
    };
    const offs = queries.map((q, i) =>
      onSnapshot(
        q,
        (snap) => {
          buckets[i] = snap.docs.map(mapRoom);
          publish();
        },
        (err) => {
          console.error("inbox listener failed", err);
          setError("Couldn't load the chats.");
          setLoading(false);
        }
      )
    );
    return () => offs.forEach((off) => off());
  }, [scope]);

  // Names, phones and groups for the students in view.
  useEffect(() => {
    if (!withDetails || !adminId || !rooms.length) return;
    const missing = [...new Set(rooms.map((r) => r.studentId).filter((id) => id && !fetched.current.has(id)))];
    if (!missing.length) return;
    missing.forEach((id) => fetched.current.add(id));
    setDetailsLoading((n) => n + 1);
    // Results are applied even if the room list moved on meanwhile; dropping
    // them (as the old inbox did) left those students nameless for good.
    Promise.all(chunk(missing, 100).map((ids) => resolveInbox(adminId, ids)))
      .then((responses) => {
        const next = {};
        responses.forEach((res) =>
          (Array.isArray(res?.message) ? res.message : []).forEach((s) => {
            next[String(s.student_id)] = s;
          })
        );
        setStudents((prev) => ({ ...prev, ...next }));
      })
      .catch(() => missing.forEach((id) => fetched.current.delete(id)))
      .finally(() => setDetailsLoading((n) => n - 1));
  }, [rooms, adminId, withDetails, refreshToken]);

  const chats = useMemo(
    () =>
      rooms
        .filter((r) => r.studentId)
        .sort((a, b) => {
          if (a.hasUnread !== b.hasUnread) return a.hasUnread ? -1 : 1;
          return (b.lastMessageAt?.getTime() || 0) - (a.lastMessageAt?.getTime() || 0);
        })
        .map((r) => ({ ...r, student: students[r.studentId] || null })),
    [rooms, students]
  );

  const unreadCount = useMemo(() => chats.filter((c) => c.hasUnread).length, [chats]);

  const refresh = useCallback(() => {
    fetched.current = new Set();
    setRefreshToken((t) => t + 1);
  }, []);

  return { chats, unreadCount, scope: scope?.kind || null, loading, detailsLoading: detailsLoading > 0, error, refresh };
}

// The group a chat belongs to: the student's group taught by the room's owner.
export const groupOfChat = (chat) =>
  chat?.student?.groups?.find((g) => String(g.instructor_id) === String(chat.adminId)) || null;
