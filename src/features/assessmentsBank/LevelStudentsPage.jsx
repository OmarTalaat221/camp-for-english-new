import { useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { App, Button, Dropdown, Input, Segmented, Table } from "antd";
import dayjs from "dayjs";
import { Download, ListChecks, MoreVertical, Search } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill, isUnassigned } from "@/components/Badges";
import { StudentAvatar } from "@/components/StudentAvatar";
import { downloadSheet } from "@/lib/excel";
import { errorText } from "@/lib/http";
import { dateShort } from "@/lib/format";
import { useLevelEnrolled, useLevelExamResults, usePauseSubscription, useResetExamScore } from "./api";
import { levelCrumbs, useLevelContext } from "./useLevelContext";

// Two old screens answered /levels/:id/students (LevelStudents for
// :level_id, Students for :levelId). React Router matched the first, so the
// second was unreachable. Both live here as tabs.
const TABS = [
  { value: "results", label: "Exam results" },
  { value: "enrolled", label: "Subscribed students" },
];

const matches = (q, values) => values.some((v) => String(v ?? "").toLowerCase().includes(q));
const isPaused = (s) => String(s?.pused) === "1";
const scoreLabel = (v) => (v === "not_yet" || v == null || v === "" ? null : v);

function StudentCell({ id, name, image, sub }) {
  return (
    <Link to={`/students/${id}`} className="flex min-w-44 items-center gap-2.5">
      <StudentAvatar name={name} image={image} id={id} size={32} />
      <div className="min-w-0">
        <div className="truncate font-semibold text-ink hover:text-teal-900">{name || "Unnamed student"}</div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
          #{id}
          {sub}
        </div>
      </div>
    </Link>
  );
}

export default function LevelStudentsPage() {
  const { levelId } = useParams();
  const { levelName } = useLevelContext(levelId);
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "enrolled" ? "enrolled" : "results";
  const setTab = (v) => {
    const p = new URLSearchParams(params);
    if (v === "results") p.delete("tab");
    else p.set("tab", v);
    setParams(p, { replace: true });
  };
  const [search, setSearch] = useState("");

  const results = useLevelExamResults(levelId);
  const enrolled = useLevelEnrolled(levelId, tab === "enrolled");
  const reset = useResetExamScore(levelId);
  const pause = usePauseSubscription(levelId);
  const active = tab === "results" ? results : enrolled;

  const q = search.trim().toLowerCase();
  const visibleResults = useMemo(
    () =>
      q
        ? (results.data || []).filter((r) => matches(q, [r.student_id, r.student_name, r.score_value]))
        : results.data || [],
    [results.data, q]
  );
  const visibleEnrolled = useMemo(
    () =>
      q
        ? (enrolled.data || []).filter((s) =>
            matches(q, [s.student_id, s.name, s.email, s.phone, s.student_score, s.branch_name])
          )
        : enrolled.data || [],
    [enrolled.data, q]
  );

  const confirmReset = (row) =>
    modal.confirm({
      title: `Reset ${row.student_name || "this student"}'s score?`,
      content: "Their level exam score is deleted and their subscription to this level becomes active again, so they can retake the exam.",
      okText: "Reset score",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await reset.mutateAsync(row);
          message.success(res?.message || "Score reset");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  const confirmPause = (s) =>
    modal.confirm({
      title: `Pause ${s.name || "this student"}'s subscription?`,
      content: "Their subscription to this level is put on hold.",
      okText: "Pause subscription",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await pause.mutateAsync(s.student_id);
          message.success(res?.message || "Subscription paused");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  const onExport = async () => {
    if (!visibleResults.length) return message.warning("No students to export.");
    await downloadSheet({
      fileName: `Level_exam_students_${String(levelName).replace(/[^a-zA-Z0-9]/g, "_")}_${dayjs().format("YYYY-MM-DD")}.xlsx`,
      sheetName: "Students",
      columns: [
        { header: "Student ID", key: "id", width: 14 },
        { header: "Student name", key: "name", width: 30 },
        { header: "Score", key: "score", width: 14 },
        { header: "Date completed", key: "date", width: 22 },
        { header: "Score ID", key: "scoreId", width: 12 },
      ],
      rows: visibleResults.map((r) => ({
        id: r.student_id,
        name: r.student_name,
        score: r.score_value,
        date: r.date_solve || "",
        scoreId: r.score_id,
      })),
    });
    message.success(`Excel downloaded with ${visibleResults.length} students`);
  };

  const resultColumns = [
    {
      title: "Student",
      key: "student",
      render: (_, r) => <StudentCell id={r.student_id} name={r.student_name} />,
    },
    {
      title: "Score",
      dataIndex: "score_value",
      width: 120,
      sorter: (a, b) => (parseFloat(a.score_value) || 0) - (parseFloat(b.score_value) || 0),
      render: (v) => <span className="font-semibold text-ink">{v ?? "-"}</span>,
    },
    {
      title: "Date completed",
      dataIndex: "date_solve",
      width: 170,
      sorter: (a, b) => String(a.date_solve || "").localeCompare(String(b.date_solve || "")),
      render: (v) =>
        v ? (
          <div className="whitespace-nowrap">
            <div className="text-ink">{dateShort(v)}</div>
            {String(v).includes(" ") && <div className="text-xs text-muted">{dayjs(v).format("h:mm A")}</div>}
          </div>
        ) : (
          <span className="text-muted">-</span>
        ),
    },
    {
      title: "Actions",
      key: "actions",
      width: 150,
      render: (_, r) => (
        <div className="flex items-center gap-1">
          <Button
            size="small"
            icon={<ListChecks size={14} />}
            onClick={() =>
              navigate(`/levels/${levelId}/students/${r.student_id}/answers`, { state: { studentName: r.student_name } })
            }
          >
            Answers
          </Button>
          <Dropdown
            trigger={["click"]}
            menu={{ items: [{ key: "reset", label: "Reset score", danger: true }], onClick: () => confirmReset(r) }}
          >
            <Button type="text" size="small" className="!h-8" icon={<MoreVertical size={16} />} aria-label="More" />
          </Dropdown>
        </div>
      ),
    },
  ];

  const enrolledColumns = [
    {
      title: "Student",
      key: "student",
      render: (_, s) => (
        <StudentCell
          id={s.student_id}
          name={s.name}
          image={s.image}
          sub={
            <>
              {!isUnassigned(s.branch_name) && <span>• {s.branch_name}</span>}
              {isPaused(s) && <Pill tone="red">Paused</Pill>}
            </>
          }
        />
      ),
    },
    {
      title: "Contact & login",
      key: "contact",
      render: (_, s) => (
        <div className="text-[13px] leading-relaxed">
          <div className="whitespace-nowrap">{s.phone || <span className="text-muted">No phone</span>}</div>
          {s.email && (
            <a href={`mailto:${s.email}`} className="block text-xs text-muted hover:text-teal-900">
              {s.email}
            </a>
          )}
          {s.password && <div className="text-xs text-muted">Password: {s.password}</div>}
        </div>
      ),
    },
    {
      title: "Profile",
      key: "profile",
      render: (_, s) => {
        const about = [s.gender, s.age && `${s.age} years`].filter(Boolean).join(" • ");
        const learning = [s.type_of_learning, s.app_used_for && `Uses the app for: ${s.app_used_for}`].filter(Boolean);
        return (
          <div className="min-w-40 text-[13px] leading-relaxed">
            <div className="text-ink">{about || <span className="text-muted">-</span>}</div>
            {learning.map((t) => (
              <div key={t} className="text-xs text-muted">
                {t}
              </div>
            ))}
          </div>
        );
      },
    },
    {
      title: "Level exam score",
      dataIndex: "student_score",
      width: 140,
      render: (v) =>
        scoreLabel(v) ? <span className="font-semibold text-ink">{v}</span> : <Pill tone="slate">Not taken yet</Pill>,
    },
    {
      title: "Actions",
      key: "actions",
      width: 80,
      render: (_, s) => (
        <Dropdown
          trigger={["click"]}
          menu={{
            items: [
              { key: "profile", label: <Link to={`/students/${s.student_id}`}>Open profile</Link> },
              { type: "divider" },
              isPaused(s)
                ? { key: "paused", label: "Subscription paused", disabled: true }
                : { key: "pause", label: "Pause subscription", danger: true },
            ],
            onClick: ({ key }) => key === "pause" && confirmPause(s),
          }}
        >
          <Button type="text" size="small" className="!h-8" icon={<MoreVertical size={16} />} aria-label="More" />
        </Dropdown>
      ),
    },
  ];

  const count = (tab === "results" ? results.data : enrolled.data)?.length || 0;

  return (
    <>
      <PageHeader
        crumbs={levelCrumbs(levelId, levelName, { label: "Students" })}
        title={`${levelName} students`}
        subtitle={
          active.isLoading
            ? " "
            : tab === "results"
              ? `${count} ${count === 1 ? "student" : "students"} took the level exam`
              : `${count} subscribed ${count === 1 ? "student" : "students"}`
        }
        back={`/levels/${levelId}/sections`}
        actions={
          tab === "results" && (
            <Button icon={<Download size={16} />} onClick={onExport} disabled={!visibleResults.length}>
              Export to Excel
            </Button>
          )
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Segmented value={tab} onChange={setTab} options={TABS} />
          <Input
            allowClear
            className="w-full sm:!w-72"
            prefix={<Search size={15} className="text-muted" />}
            placeholder={tab === "results" ? "Search by name, ID or score" : "Search by name, ID, phone or email"}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {active.error && (
          <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(active.error)}</div>
        )}

        {tab === "results" ? (
          <Table
            key="results"
            className="camp-table"
            rowKey={(r) => String(r.score_id ?? r.student_id)}
            columns={resultColumns}
            dataSource={visibleResults}
            loading={results.isFetching}
            scroll={{ x: 720 }}
            locale={{ emptyText: q ? "No students match this search" : "No one has taken this level's exam yet" }}
            pagination={{
              pageSize: 20,
              showSizeChanger: true,
              pageSizeOptions: [10, 20, 50, 100],
              showTotal: (t) => `${t} ${t === 1 ? "student" : "students"}`,
              className: "!px-4",
            }}
          />
        ) : (
          <Table
            key="enrolled"
            className="camp-table"
            rowKey={(s) => String(s.student_id)}
            columns={enrolledColumns}
            dataSource={visibleEnrolled}
            loading={enrolled.isFetching}
            rowClassName={(s) => (isPaused(s) ? "opacity-70" : "")}
            scroll={{ x: 960 }}
            locale={{ emptyText: q ? "No students match this search" : "No students are subscribed to this level" }}
            pagination={{
              pageSize: 20,
              showSizeChanger: true,
              pageSizeOptions: [10, 20, 50, 100],
              showTotal: (t) => `${t} ${t === 1 ? "student" : "students"}`,
              className: "!px-4",
            }}
          />
        )}
      </div>
    </>
  );
}
