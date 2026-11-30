import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Badge, Button, Empty, Input, Segmented, Spin, Tooltip } from "antd";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { MessageCircle, RefreshCw, Search, X } from "lucide-react";
import { StudentAvatar } from "@/components/StudentAvatar";
import { useAuth } from "@/features/auth/AuthContext";
import { cn } from "@/lib/cn";
import { useGroupContext } from "@/features/groups/useGroupContext";
import { useDebounced } from "@/lib/useDebounced";
import { resolveInbox } from "./api";
import { groupOfChat, useChatInbox } from "./useChatInbox";
import ChatRoom from "./ChatRoom";

dayjs.extend(relativeTime);

// Where the conversation list was scrolled, kept between visits.
const listScroll = { top: 0 };

const when = (d) => {
  if (!d) return "";
  const t = dayjs(d);
  if (t.isSame(dayjs(), "day")) return t.format("h:mm A");
  if (t.isSame(dayjs().subtract(1, "day"), "day")) return "Yesterday";
  if (t.isAfter(dayjs().subtract(6, "day"))) return t.format("ddd");
  return t.format("MMM D");
};

const preview = (c) => {
  const m = c.lastMessage || "";
  const media = { "[image]": "📷 Photo", "[video]": "🎬 Video", "[audio]": "🎤 Voice note", "[document]": "📄 File" };
  if (media[m]) return media[m];
  return m || "No messages yet";
};

// Messages (brief sidebar): the conversation list on the left and the open
// chat on the right, so an instructor goes through them without leaving the
// page. On a phone it's one or the other.
export default function MessagesPage() {
  const { studentId } = useParams();
  const [q, setQ] = useSearchParams();
  const navigate = useNavigate();
  const { adminId } = useAuth();
  const { chats, unreadCount, scope, loading, detailsLoading, error, refresh } = useChatInbox({ adminId });
  const groupId = q.get("group_id");
  const { name: groupName } = useGroupContext(groupId || "");
  // The search lives in the URL (as on the old inbox), so it survives
  // leaving for a profile and coming back.
  const search = q.get("search") || "";
  const [searchDraft, setSearchDraft] = useState(search);
  const debouncedSearch = useDebounced(searchDraft);
  useEffect(() => setSearchDraft(search), [search]);
  useEffect(() => {
    if (debouncedSearch === search) return;
    setQ(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (debouncedSearch) next.set("search", debouncedSearch);
        else next.delete("search");
        return next;
      },
      { replace: true }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);
  const [filter, setFilter] = useState("all");

  // The list stays where it was scrolled: across chats, after going back on
  // a phone (where the list is hidden while a chat is open), and when coming
  // back to Messages from another page.
  const listRef = useRef(null);
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && !loading && listScroll.top) el.scrollTop = listScroll.top;
  }, [loading, studentId]);

  // From a group's student row: /chats?student_id=… opens that chat.
  const directStudent = q.get("student_id");

  const visible = useMemo(() => {
    const s = search.trim().toLowerCase();
    const digits = s.replace(/\D/g, "");
    return chats.filter((c) => {
      if (filter === "unread" && !c.hasUnread) return false;
      if (groupId) {
        const inGroup = (c.student?.groups || []).some((g) => String(g.group_id) === String(groupId)) || String(c.student?.group_id) === String(groupId);
        if (!inGroup) return false;
      }
      if (!s) return true;
      const hay = [c.student?.name, groupOfChat(c)?.group_name || c.student?.group_name, c.studentId].join(" ").toLowerCase();
      return hay.includes(s) || (digits && String(c.student?.phone || "").replace(/\D/g, "").includes(digits));
    });
  }, [chats, search, filter, groupId]);

  const roomParam = q.get("room");
  const active = studentId ? chats.find((c) => c.studentId === String(studentId) && (!roomParam || c.adminId === roomParam)) : null;
  const listedStudent = active?.student || chats.find((c) => c.studentId === String(studentId))?.student;

  // A student with no chat yet (opened from a group's student list) isn't in
  // the inbox; fetch their name for the header, as the old screen had it.
  const { data: fetchedStudent } = useQuery({
    queryKey: ["chat-student", String(adminId), String(studentId)],
    enabled: !!studentId && !!adminId && !loading && !listedStudent,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const res = await resolveInbox(adminId, [Number(studentId)]);
      return (Array.isArray(res?.message) ? res.message : [])[0] || null;
    },
  });
  const headerStudent = listedStudent || fetchedStudent || undefined;

  // Keep the page title honest about what's waiting.
  useEffect(() => {
    const base = "Camp For English · Messages";
    document.title = unreadCount ? `(${unreadCount}) ${base}` : base;
    return () => {
      document.title = "Camp For English · Dashboard";
    };
  }, [unreadCount]);

  if (directStudent && !studentId) {
    const keep = new URLSearchParams(q);
    keep.delete("student_id");
    return <Navigate to={`/chats/${directStudent}?${keep}`} replace />;
  }

  const open = (c) =>
    navigate(
      `/chats/${c.studentId}?${new URLSearchParams({ ...(groupId ? { group_id: groupId } : {}), ...(search ? { search } : {}), room: c.adminId })}`
    );

  return (
    <div className="card -mx-1 flex h-[calc(100dvh-7.5rem)] min-h-[480px] overflow-hidden sm:mx-0">
      {/* Conversation list */}
      <aside className={cn("flex w-full flex-col border-r border-line lg:w-[340px] lg:shrink-0", studentId && "hidden lg:flex")}>
        <div className="border-b border-line p-4">
          <div className="mb-3 flex items-center gap-2">
            <h1 className="flex-1 text-lg font-bold text-teal-900">Messages</h1>
            <Tooltip title="Refresh names">
              <Button type="text" size="small" icon={<RefreshCw size={15} />} onClick={refresh} aria-label="Refresh" />
            </Tooltip>
          </div>
          <p className="-mt-2 mb-3 text-xs text-muted">
            {scope === "all" ? "Every student, across all instructors" : "Students in your groups"}
          </p>
          {groupId && (
            <div className="mb-3 flex items-center gap-2 rounded-lg bg-act-chat-bg px-3 py-1.5 text-xs font-semibold text-act-chat">
              <span className="flex-1 truncate">Group: {groupName}</span>
              <button
                type="button"
                onClick={() => {
                  const next = new URLSearchParams(q);
                  next.delete("group_id");
                  setQ(next, { replace: true });
                }}
                aria-label="Show every group"
              >
                <X size={14} />
              </button>
            </div>
          )}
          <Input
            allowClear
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Name, phone, group or id"
            value={searchDraft}
            onChange={(e) => setSearchDraft(e.target.value)}
          />
          <Segmented
            block
            className="!mt-3"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All" },
              { value: "unread", label: unreadCount ? `Unread (${unreadCount})` : "Unread" },
            ]}
          />
        </div>

        <div
          ref={listRef}
          onScroll={(e) => {
            // A hidden list (phone, chat open) reports 0; that isn't a scroll.
            if (e.currentTarget.offsetParent) listScroll.top = e.currentTarget.scrollTop;
          }}
          className="scroll-thin min-h-0 flex-1 overflow-y-auto"
        >
          {loading ? (
            <div className="grid h-40 place-items-center">
              <Spin />
            </div>
          ) : error ? (
            <p className="p-4 text-sm text-red-600">{error}</p>
          ) : visible.length === 0 ? (
            <Empty className="!mt-10" image={Empty.PRESENTED_IMAGE_SIMPLE} description={chats.length ? "No chats match" : "No chats yet"} />
          ) : (
            <ul>
              {visible.map((c) => {
                const g = groupOfChat(c);
                const selected = active?.roomId === c.roomId;
                return (
                  <li key={c.roomId}>
                    <button
                      type="button"
                      onClick={() => open(c)}
                      className={cn(
                        "flex w-full items-center gap-3 border-b border-line/70 px-4 py-3 text-left transition",
                        selected ? "bg-brand-50" : c.hasUnread ? "bg-[#fffaf6] hover:bg-brand-50/60" : "hover:bg-surface"
                      )}
                    >
                      <Badge dot={c.hasUnread} color="#EB5E28" offset={[-3, 3]}>
                        <StudentAvatar name={c.student?.name} image={c.student?.image} id={c.studentId} size={42} />
                      </Badge>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span className={cn("flex-1 truncate text-[14px]", c.hasUnread ? "font-bold text-ink" : "font-semibold text-ink")}>
                            {c.student?.name || `Student #${c.studentId}`}
                          </span>
                          <span
                            title={c.lastMessageAt ? dayjs(c.lastMessageAt).format("ddd, D MMM YYYY · h:mm A") : undefined}
                            className={cn("shrink-0 text-[11px]", c.hasUnread ? "font-semibold text-brand-600" : "text-muted")}
                          >
                            {when(c.lastMessageAt)}
                          </span>
                        </span>
                        <span className="mt-0.5 flex items-center gap-2">
                          <span className={cn("flex-1 truncate text-[12.5px]", c.hasUnread ? "font-medium text-ink" : "text-muted")}>
                            {c.lastSenderRole === "admin" && "You: "}
                            {preview(c)}
                          </span>
                          {c.unreadCount > 0 && (
                            <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand-500 px-1.5 text-[10.5px] font-bold text-white">
                              {c.unreadCount}
                            </span>
                          )}
                        </span>
                        {(g?.group_name || c.student?.group_name) && (
                          <span className="mt-0.5 block truncate text-[11px] text-slate-400">
                            {g?.group_name || c.student?.group_name}
                            {g?.instructor_name ? ` · ${g.instructor_name}` : ""}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {detailsLoading && !loading && (
            <p className="flex items-center gap-2 px-4 py-3 text-xs text-muted">
              <Spin size="small" /> Loading student details…
            </p>
          )}
        </div>
      </aside>

      {/* Open chat */}
      <section className={cn("min-w-0 flex-1", !studentId && "hidden lg:block")}>
        {studentId ? (
          <ChatRoom
            key={`${studentId}-${roomParam || ""}`}
            studentId={studentId}
            roomAdminParam={roomParam}
            student={headerStudent}
            subtitle={(() => {
              const g = groupOfChat(active);
              return g ? `${g.group_name}${g.instructor_name ? ` · ${g.instructor_name}` : ""}` : undefined;
            })()}
            onBack={() => {
              const back = new URLSearchParams({ ...(groupId ? { group_id: groupId } : {}), ...(search ? { search } : {}) }).toString();
              navigate(`/chats${back ? `?${back}` : ""}`);
            }}
          />
        ) : (
          <div className="grid h-full place-items-center bg-surface text-center">
            <div>
              <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-act-chat-bg text-act-chat">
                <MessageCircle size={26} />
              </div>
              <p className="mt-3 font-semibold text-ink">Pick a conversation</p>
              <p className="mt-1 text-sm text-muted">Unread chats are at the top.</p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
