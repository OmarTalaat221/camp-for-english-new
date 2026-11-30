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

// What the inbox last showed, per admin, kept for the whole visit to the
// dashboard. Coming back to Messages shows the list straight away (and the
// live listeners bring it up to date) instead of a spinner while every room
// and every student name is fetched again.
const memory = new Map();
const remembered = (adminId) => {
  const key = String(adminId || "");
  if (!memory.has(key)) memory.set(key, { scope: null, rooms: null, students: {}, fetched: new Set() });
  return memory.get(key);
};
const sameScope = (a, b) =>
  !!a && !!b && a.kind === b.kind && a.adminId === b.adminId && a.studentIds.join() === b.studentIds.join();

export function useChatInbox({ adminId, withDetails = true }) {
  const kept = remembered(adminId);
  const [rooms, setRooms] = useState(() => kept.rooms || []);
  const [students, setStudents] = useState(() => kept.students);
  const [scope, setScope] = useState(() => kept.scope);
  const [loading, setLoading] = useState(() => !kept.rooms);
  const [error, setError] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(0);
  const fetched = useRef(kept.fetched);
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    kept.students = students;
  }, [kept, students]);

  useEffect(() => {
    if (!adminId) return undefined;
    let cancelled = false;
    if (!kept.rooms) setLoading(true);
    setError(null);
    // The top-bar bell and the Messages page ask at the same moment: one request.
    if (!kept.scopeRequest) {
      kept.scopeRequest = resolveInbox(adminId).finally(() => {
        kept.scopeRequest = null;
      });
    }
    kept.scopeRequest
      .then((res) => {
        if (cancelled) return;
        const next = {
          kind: res.scope,
          adminId: String(adminId),
          studentIds: (res.student_ids || []).map(String),
        };
        // Unchanged scope: keep the same object so the listeners stay put.
        if (sameScope(kept.scope, next)) return setScope(kept.scope);
        kept.scope = next;
        setScope(next);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e?.message || "Couldn't load the chats.");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [adminId, kept]);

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
      kept.rooms = [...merged.values()];
      setRooms(kept.rooms);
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
  }, [scope, kept]);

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
    kept.fetched = fetched.current;
    setRefreshToken((t) => t + 1);
  }, [kept]);

  return { chats, unreadCount, scope: scope?.kind || null, loading, detailsLoading: detailsLoading > 0, error, refresh };
}

// The group a chat belongs to: the student's group taught by the room's owner.
export const groupOfChat = (chat) =>
  chat?.student?.groups?.find((g) => String(g.instructor_id) === String(chat.adminId)) || null;
