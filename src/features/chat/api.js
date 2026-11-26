import { post } from "@/lib/http";

// The PHP side of chat. Messages themselves are in Firestore; these answer
// who may see what, push the student's phone, and keep the long-term archive.

// May this admin open this student's chat, and whose rooms are they?
export const resolveAccess = (adminId, studentId) =>
  post("/admin/chat/resolve_chat_access.php", { requesting_admin_id: adminId, student_id: studentId });

// Without ids: which students' chats this admin sees ("all" or "assigned").
// With ids: names, phones and groups for those students.
export const resolveInbox = (adminId, studentIds) =>
  post("/admin/chat/resolve_chat_inbox.php", studentIds ? { admin_id: adminId, student_ids: studentIds } : { admin_id: adminId });

export const notifyStudent = ({ adminId, studentId, body, roomId }) =>
  post("/admin/chat/send_chat_notification.php", { admin_id: adminId, student_id: studentId, body, room_id: roomId });

export const archiveMessages = ({ studentId, roomId, messages }) =>
  post("/admin/chat/archive_messages.php", { student_id: studentId, room_id: roomId, messages });

export const selectArchived = ({ studentId, roomId, beforeId, before, limit }) =>
  post("/admin/chat/select_archived_messages.php", {
    student_id: studentId,
    room_id: roomId,
    before_id: beforeId ?? null,
    before,
    limit,
  });
