import { useEffect, useMemo, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { Alert, App, Button, Checkbox, Input, Table, Tooltip } from "antd";
import dayjs from "dayjs";
import { Download, Lock, Search } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { StudentAvatar } from "@/components/StudentAvatar";
import { groupCrumbs, useGroupContext } from "@/features/groups/useGroupContext";
import { downloadSheet } from "@/lib/excel";
import { errorText } from "@/lib/http";
import { useConfirmAttendance, useSaveAttendance, useSessionAttendance } from "./api";

const truthy = (v) => v === true || v === 1 || v === "1" || v === "true";
const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));

export default function AttendancePage() {
  const { groupId, sessionId } = useParams();
  const { state } = useLocation();
  const { group, name } = useGroupContext(groupId);
  const { message, modal } = App.useApp();
  const { data, isLoading, error } = useSessionAttendance(groupId, sessionId);
  const save = useSaveAttendance(groupId, sessionId);
  const confirm = useConfirmAttendance(groupId, sessionId);
  const [search, setSearch] = useState("");

  const students = data?.students || [];
  const session = data?.session || {};
  const confirmed = truthy(session.confirmed);
  const sessionName = session.session_name || state?.session?.session_name || `Session #${sessionId}`;

  const savedAbsent = useMemo(
    () => new Set(students.filter((s) => truthy(s.taken_before)).map((s) => String(s.student_id))),
    [students]
  );
  const [absent, setAbsent] = useState(new Set());
  useEffect(() => setAbsent(new Set(savedAbsent)), [savedAbsent]);

  const changed = !sameSet(absent, savedAbsent);
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q
      ? students.filter((s) => `${s.name} ${s.student_id} ${s.phone || ""}`.toLowerCase().includes(q))
      : students;
  }, [students, search]);

  const toggle = (id, isAbsent) =>
    setAbsent((prev) => {
      const next = new Set(prev);
      if (isAbsent) next.add(id);
      else next.delete(id);
      return next;
    });

  const visibleIds = visible.map((s) => String(s.student_id));
  const allVisibleAbsent = visibleIds.length > 0 && visibleIds.every((id) => absent.has(id));
  const someVisibleAbsent = visibleIds.some((id) => absent.has(id));
  const toggleVisible = (isAbsent) =>
    setAbsent((prev) => {
      const next = new Set(prev);
      visibleIds.forEach((id) => (isAbsent ? next.add(id) : next.delete(id)));
      return next;
    });

  const onSave = async () => {
    if (confirmed) return message.warning("This session is already confirmed.");
    if (!changed) return message.info("Nothing changed.");
    try {
      const res = await save.mutateAsync({
        absentIds: [...absent],
        studentIds: students.map((s) => String(s.student_id)),
      });
      message.success(
        `Attendance saved: ${res?.added_count ?? 0} absence added, ${res?.removed_count ?? 0} removed.`
      );
    } catch (err) {
      message.error(errorText(err) || "Couldn't save attendance, please try again.");
    }
  };

  const onConfirm = () =>
    modal.confirm({
      title: "Confirm this session's attendance?",
      content: "Once confirmed, absence can't be added or removed for this session.",
      okText: "Confirm attendance",
      onOk: async () => {
        try {
          const res = await confirm.mutateAsync();
          message.success(res?.message || "Attendance confirmed");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  const onExport = async () => {
    if (!students.length) return message.warning("No students to export.");
    await downloadSheet({
      fileName: `Session_Attendance_${String(sessionName).replace(/[^a-zA-Z0-9]/g, "_")}_${dayjs().format("YYYY-MM-DD")}.xlsx`,
      sheetName: "Session Attendance",
      columns: [
        { header: "Student ID", key: "id", width: 14 },
        { header: "Student name", key: "name", width: 30 },
        { header: "Session", key: "session", width: 32 },
        { header: "Attendance", key: "status", width: 16 },
        { header: "Email", key: "email", width: 32 },
        { header: "Phone", key: "phone", width: 16 },
      ],
      // The saved record, not unsaved ticks.
      rows: students.map((s) => ({
        id: s.student_id,
        name: s.name,
        session: sessionName,
        status: truthy(s.taken_before) ? "Absent" : "Attended",
        email: s.email,
        phone: s.phone || "N/A",
      })),
      highlight: (r) => r.status === "Absent",
    });
    message.success(`Excel downloaded with ${students.length} students`);
  };

  const columns = [
    {
      title: "Student",
      key: "student",
      fixed: "left",
      render: (_, s) => (
        <div className="flex items-center gap-2.5">
          <StudentAvatar name={s.name} image={s.image} id={s.student_id} size={32} />
          <div className="min-w-0">
            <div className="truncate font-semibold text-ink">{s.name}</div>
            <div className="text-xs text-muted">
              #{s.student_id}
              {s.email && (
                <>
                  {" · "}
                  <a href={`mailto:${s.email}`} className="text-muted hover:text-teal-900">
                    {s.email}
                  </a>
                </>
              )}
            </div>
          </div>
        </div>
      ),
    },
    {
      title: "Total absence",
      dataIndex: "total_absence_count",
      width: 130,
      render: (v) => <span className={Number(v) >= 3 ? "font-semibold text-red-600" : ""}>{Number(v) || 0}</span>,
    },
    {
      title: "Status",
      key: "status",
      width: 180,
      render: (_, s) => {
        const id = String(s.student_id);
        const isAbsent = absent.has(id);
        return (
          <div className="flex items-center gap-1.5">
            <Pill tone={isAbsent ? "red" : "green"}>{isAbsent ? "Absent" : "Attended"}</Pill>
            {isAbsent !== savedAbsent.has(id) && <Pill tone="orange">Unsaved</Pill>}
          </div>
        );
      },
    },
    {
      // The old list's header checkbox ticked or cleared everyone at once.
      title: (
        <Checkbox
          checked={allVisibleAbsent}
          indeterminate={!allVisibleAbsent && someVisibleAbsent}
          disabled={confirmed || !visible.length}
          onChange={(e) => toggleVisible(e.target.checked)}
        >
          Absent
        </Checkbox>
      ),
      key: "absent",
      width: 120,
      align: "center",
      render: (_, s) => {
        const id = String(s.student_id);
        return (
          <Checkbox
            checked={absent.has(id)}
            disabled={confirmed}
            onChange={(e) => toggle(id, e.target.checked)}
            aria-label={`Mark ${s.name} absent`}
          />
        );
      },
    },
  ];

  const absentCount = absent.size;

  return (
    <>
      <PageHeader
        crumbs={groupCrumbs(name, { label: "Attendance", to: `/groups/${groupId}/sessions` }, { label: sessionName })}
        title={sessionName}
        subtitle={name}
        back={`/groups/${groupId}/sessions`}
        actions={
          confirmed ? (
            <Button icon={<Download size={16} />} onClick={onExport} disabled={!students.length}>
              Export to Excel
            </Button>
          ) : (
            <>
              <Tooltip title={changed ? "Save the attendance first" : ""}>
                <Button icon={<Lock size={15} />} onClick={onConfirm} disabled={changed}>
                  Confirm attendance
                </Button>
              </Tooltip>
              <Button type="primary" onClick={onSave} loading={save.isPending} disabled={!changed}>
                {changed ? `Save attendance (${absentCount} absent)` : "Saved"}
              </Button>
            </>
          )
        }
      />

      {/* Summary */}
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Students", value: students.length, tone: "text-teal-900" },
          { label: "Absent", value: absentCount, tone: "text-red-600" },
          { label: "Attended", value: students.length - absentCount, tone: "text-emerald-700" },
          {
            label: "Status",
            value: confirmed ? "Confirmed" : changed ? "Unsaved" : "Open",
            tone: confirmed ? "text-emerald-700" : changed ? "text-brand-600" : "text-slate-600",
          },
        ].map((s) => (
          <div key={s.label} className="card px-4 py-3">
            <p className="text-xs font-medium text-muted">{s.label}</p>
            <p className={`mt-0.5 text-xl font-bold ${s.tone}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {!confirmed && (
        <Alert
          className="mb-4"
          type="info"
          showIcon
          message="Tick the students who were absent, then save."
          description="Saving can be changed later. Confirming locks the session and makes the attendance sheet downloadable, so save first."
        />
      )}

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
          rowKey={(s) => String(s.student_id)}
          loading={isLoading}
          dataSource={visible}
          columns={columns}
          rowClassName={(s) => (absent.has(String(s.student_id)) ? "row-absent" : "")}
          scroll={{ x: 640 }}
          pagination={false}
          locale={{ emptyText: "No students in this group" }}
        />
      </div>
    </>
  );
}
