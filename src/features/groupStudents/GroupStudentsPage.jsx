import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { App, Button, Dropdown, Input, Table, Tooltip } from "antd";
import { ClipboardCheck, MessageCircle, MoreVertical, NotebookPen, Search, UserRound } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { StudentAvatar } from "@/components/StudentAvatar";
import { ACTION_TONES } from "@/components/QuickAction";
import GroupTabs from "@/features/groups/GroupTabs";
import { groupCrumbs, useGroupContext } from "@/features/groups/useGroupContext";
import DailyReportModal from "@/features/assessments/DailyReportModal";
import { useGroupNotesCount } from "@/features/v2/api";
import { useAuth } from "@/features/auth/AuthContext";
import { errorText } from "@/lib/http";
import { cn } from "@/lib/cn";
import { useGroupStudents, useRemoveFromGroup } from "./api";
import NotesDrawer from "./NotesDrawer";

const isKids = (s) => String(s?.age_type).toLowerCase() === "kids";

function IconAction({ tone, icon: Icon, label, onClick, to, state, count }) {
  const className = cn(
    "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[12.5px] font-semibold transition hover:brightness-95",
    ACTION_TONES[tone]
  );
  const body = (
    <>
      <Icon size={14} strokeWidth={2.2} />
      {label}
      {count > 0 && <span className="rounded-full bg-white/70 px-1.5 text-[11px]">{count}</span>}
    </>
  );
  return to ? (
    <Link to={to} state={state} className={className}>
      {body}
    </Link>
  ) : (
    <button type="button" className={className} onClick={onClick}>
      {body}
    </button>
  );
}

export default function GroupStudentsPage() {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const { adminId } = useAuth();
  const { message, modal } = App.useApp();
  const { data: students = [], isLoading, error } = useGroupStudents(groupId);
  const { data: notesCount = {} } = useGroupNotesCount(groupId);
  const { group, name } = useGroupContext(groupId, students[0]?.group_name);
  const remove = useRemoveFromGroup(groupId);
  const [search, setSearch] = useState("");
  const [notesFor, setNotesFor] = useState(null);
  const [dailyFor, setDailyFor] = useState(null);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) => `${s.name} ${s.student_id} ${s.phone || ""} ${s.email || ""}`.toLowerCase().includes(q));
  }, [students, search]);

  const confirmRemove = (s) =>
    modal.confirm({
      title: `Remove ${s.name} from ${name}?`,
      content: (
        <div className="mt-2 rounded-lg bg-surface p-3 text-sm">
          <p>
            <b>Student:</b> {s.name} (#{s.student_id})
          </p>
          <p>
            <b>Group:</b> {s.group_name || name}
          </p>
        </div>
      ),
      okText: "Remove from group",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await remove.mutateAsync(s.subscription_id);
          message.success(res?.message || "Student removed from the group");
        } catch (err) {
          message.error(errorText(err) || "Couldn't remove the student");
        }
      },
    });

  const columns = [
    {
      title: "Student",
      key: "student",
      fixed: "left",
      width: 250,
      render: (_, s) => (
        <Link to={`/students/${s.student_id}`} state={{ group }} className="flex items-center gap-2.5 text-inherit">
          <StudentAvatar name={s.name} image={s.image} id={s.student_id} size={34} />
          <div className="min-w-0">
            <div className="truncate font-semibold text-ink hover:text-brand-600">{s.name}</div>
            <div className="flex items-center gap-1.5 text-xs text-muted">
              #{s.student_id}
              {s.age_type && <Pill tone={isKids(s) ? "orange" : "teal"}>{isKids(s) ? "Kids" : "Adult"}</Pill>}
            </div>
          </div>
        </Link>
      ),
    },
    {
      title: "Contact",
      key: "contact",
      render: (_, s) => (
        <div className="text-[13px] leading-relaxed">
          <div className="whitespace-nowrap">{s.phone || <span className="text-muted">No phone</span>}</div>
          {s.email && (
            <a href={`mailto:${s.email}`} className="text-xs text-muted hover:text-teal-900">
              {s.email}
            </a>
          )}
        </div>
      ),
    },
    {
      title: "Absence",
      dataIndex: "absence_count",
      width: 100,
      render: (v) => (
        <span className={cn("font-semibold", Number(v) >= 3 ? "text-red-600" : "text-ink")}>{Number(v) || 0}</span>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      render: (_, s) => {
        const notes = notesCount[String(s.student_id)] || 0;
        return (
          <div className="flex items-center gap-1.5">
            <IconAction
              tone="chat"
              icon={MessageCircle}
              label="Chat"
              to={`/chats?group_id=${groupId}&student_id=${s.student_id}`}
            />
            {isKids(s) ? (
              <IconAction tone="attendance" icon={ClipboardCheck} label="Daily report" onClick={() => setDailyFor(s)} />
            ) : (
              <IconAction
                tone="attendance"
                icon={ClipboardCheck}
                label="SS Profile"
                to={`/students/${s.student_id}?group_id=${groupId}#reports`}
                state={{ group }}
              />
            )}
            <IconAction tone="instructions" icon={NotebookPen} label="Notes" count={notes} onClick={() => setNotesFor(s)} />
            <Tooltip title="Profile">
              <Button
                type="text"
                size="small"
                className="!h-8"
                icon={<UserRound size={16} />}
                onClick={() => navigate(`/students/${s.student_id}`, { state: { group } })}
                aria-label="Profile"
              />
            </Tooltip>
            <Dropdown
              trigger={["click"]}
              menu={{
                items: [{ key: "remove", label: "Remove from group", danger: true }],
                onClick: () => confirmRemove(s),
              }}
            >
              <Button type="text" size="small" className="!h-8" icon={<MoreVertical size={16} />} aria-label="More" />
            </Dropdown>
          </div>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        crumbs={groupCrumbs(name, { label: "Students" })}
        title={name}
        subtitle={`${students.length} ${students.length === 1 ? "student" : "students"}`}
        back="/groups"
      />
      <GroupTabs groupId={groupId} group={group} />

      <div className="card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-line p-3 sm:p-4">
          <Input
            allowClear
            className="sm:!w-72"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Find a student"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {error && <div className="bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>}
        <Table
          className="camp-table"
          rowKey={(s) => `${s.student_id}_${s.subscription_id}`}
          loading={isLoading}
          dataSource={visible}
          columns={columns}
          scroll={{ x: 900 }}
          pagination={{ pageSize: 25, hideOnSinglePage: true, className: "!px-4" }}
          locale={{ emptyText: "No students in this group yet" }}
        />
      </div>

      <NotesDrawer student={notesFor} onClose={() => setNotesFor(null)} />
      <DailyReportModal
        open={!!dailyFor}
        student={dailyFor}
        groupId={groupId}
        adminId={adminId}
        onClose={() => setDailyFor(null)}
      />
    </>
  );
}
