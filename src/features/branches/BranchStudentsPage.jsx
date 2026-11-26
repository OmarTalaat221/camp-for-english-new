import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { App, Button, Descriptions, Dropdown, Input, Modal, Select, Table } from "antd";
import { Download, Mail, MoreVertical, Phone, Search } from "lucide-react";
import dayjs from "dayjs";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { StudentAvatar } from "@/components/StudentAvatar";
import { useBranches } from "@/features/common/lookups";
import NotesDrawer from "@/features/groupStudents/NotesDrawer";
import { downloadSheet } from "@/lib/excel";
import { errorText } from "@/lib/http";
import { textDir } from "@/lib/format";
import { useBranchStudents } from "./api";
import SubscriptionModal from "./SubscriptionModal";

const NOT_SUBSCRIBED = "not subscription yet";

const subscriptionState = (s) => {
  const v = s.remaining_sub_count;
  if (v === undefined || v === null || v === "") return "unknown";
  if (v === NOT_SUBSCRIBED) return "none";
  return Number(v) > 0 ? "left" : "finished";
};

function LevelsLeft({ student }) {
  const state = subscriptionState(student);
  if (state === "unknown") return <span className="text-muted">-</span>;
  if (state === "none") return <Pill tone="amber">Not subscribed</Pill>;
  const n = Number(student.remaining_sub_count) || 0;
  return <Pill tone={state === "left" ? "green" : "red"}>{n === 1 ? "1 level left" : `${n} levels left`}</Pill>;
}

// The AI speaking test result kept in score_analysis_test.
const GEMINI_FIELDS = [
  ["CEFR_level", "CEFR level"],
  ["overall_score", "Overall score"],
  ["grammar", "Grammar"],
  ["vocabulary", "Vocabulary"],
  ["pronunciation", "Pronunciation"],
  ["energy_level", "Energy level"],
  ["content", "Content"],
  ["detailed_feedback", "Detailed feedback"],
  ["recommendation", "Recommendation"],
  ["score_analysis_test_id", "Test ID"],
];

function GeminiModal({ data, studentName, onClose }) {
  return (
    <Modal
      open={!!data}
      onCancel={onClose}
      footer={<Button onClick={onClose}>Close</Button>}
      width={640}
      title={
        <div>
          <div>AI placement result</div>
          <div className="text-xs font-normal text-muted">{studentName}</div>
        </div>
      }
    >
      {data?.audio_url && <audio src={data.audio_url} controls className="mb-3 mt-2 w-full" />}
      <Descriptions
        size="small"
        column={1}
        bordered
        items={GEMINI_FIELDS.map(([key, label]) => ({
          key,
          label,
          children: (
            <span dir={textDir(String(data?.[key] ?? ""))} className="whitespace-pre-wrap">
              {data?.[key] ?? "-"}
            </span>
          ),
        }))}
      />
    </Modal>
  );
}

// "student_score_in_placement_test" -> "Student score in placement test"
const humanize = (key) => {
  const text = String(key).replace(/_/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
};

const EXPORT_FIRST = [
  ["student_id", "Student ID", 12],
  ["name", "Name", 28],
  ["email", "Email", 30],
  ["phone", "Phone", 16],
  ["remaining_sub_count", "Levels left", 16],
  ["student_score_in_placement_test", "Placement test score", 20],
];

export default function BranchStudentsPage() {
  const { branchId } = useParams();
  const navigate = useNavigate();
  const { message } = App.useApp();
  const { data: branches = [] } = useBranches();
  const { data, isFetching, error } = useBranchStudents(branchId);
  const students = useMemo(() => data?.rows || [], [data]);
  const full = !!data?.full;

  const [search, setSearch] = useState("");
  const [subFilter, setSubFilter] = useState("");
  const [subscribeFor, setSubscribeFor] = useState(null);
  const [gemini, setGemini] = useState(null);
  const [notesFor, setNotesFor] = useState(null);

  const branchName = branches.find((b) => String(b.branch_id) === String(branchId))?.branch_name || `Branch #${branchId}`;

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (subFilter && subscriptionState(s) !== subFilter) return false;
      if (!q) return true;
      return [s.student_id, s.name, s.email, s.phone, s.student_score_in_placement_test]
        .map((v) => String(v ?? "").toLowerCase())
        .some((v) => v.includes(q));
    });
  }, [students, search, subFilter]);

  // Every field the server sends, the readable ones first, like the old
  // export (which wrote whole rows). Nested data (the AI result) is left out.
  const onExport = async () => {
    if (!visible.length) {
      message.warning("No students to export.");
      return;
    }
    const known = new Set(EXPORT_FIRST.map(([k]) => k));
    const extra = [];
    visible.forEach((s) =>
      Object.entries(s).forEach(([k, v]) => {
        if (known.has(k) || extra.includes(k)) return;
        if (v !== null && typeof v === "object") return;
        extra.push(k);
      })
    );
    const columns = [
      ...EXPORT_FIRST.filter(([k]) => full || !["remaining_sub_count", "student_score_in_placement_test"].includes(k)).map(
        ([key, header, width]) => ({ key, header, width })
      ),
      ...extra.map((key) => ({ key, header: humanize(key), width: 18 })),
    ];
    try {
      await downloadSheet({
        fileName: `${String(branchName).replace(/[^\w؀-ۿ]+/g, "_")}_students_${dayjs().format("YYYY-MM-DD")}.xlsx`,
        sheetName: "Students",
        columns,
        rows: visible.map((s) => ({
          ...s,
          remaining_sub_count: s.remaining_sub_count === NOT_SUBSCRIBED ? "Not subscribed" : s.remaining_sub_count,
        })),
      });
      message.success(`Excel downloaded with ${visible.length} students`);
    } catch (err) {
      message.error(errorText(err) || "Couldn't build the Excel file.");
    }
  };

  const menu = () => [
    { key: "profile", label: "Open profile" },
    { key: "notes", label: "Notes & exceptions" },
    { key: "certificates", label: "Certificates" },
    full
      ? { key: "gemini", label: "AI placement result" }
      : { key: "gemini", label: "AI placement result (not available)", disabled: true },
  ];

  const onMenu = (s, key) =>
    ({
      profile: () => navigate(`/students/${s.student_id}`),
      notes: () => setNotesFor(s),
      certificates: () => navigate(`/students/${s.student_id}/certificates`, { state: { rowData: s } }),
      gemini: () =>
        s.student_gemini_data
          ? setGemini({ data: s.student_gemini_data, name: s.name })
          : message.error("This student has not taken the exam yet."),
    })[key]?.();

  const columns = [
    {
      title: "Student",
      key: "student",
      render: (_, s) => (
        <div className="flex min-w-48 items-center gap-2.5">
          <StudentAvatar name={s.name} image={s.image} id={s.student_id} size={34} />
          <div className="min-w-0">
            <Link to={`/students/${s.student_id}`} className="block truncate font-semibold text-ink hover:text-brand-600">
              {s.name}
            </Link>
            <div className="text-xs text-muted">#{s.student_id}</div>
          </div>
        </div>
      ),
    },
    {
      title: "Contact",
      key: "contact",
      render: (_, s) => (
        <div className="min-w-44 text-[13px]">
          {s.phone ? (
            <a href={`tel:${s.phone}`} className="flex items-center gap-1.5 text-ink">
              <Phone size={13} className="text-muted" /> {s.phone}
            </a>
          ) : (
            <span className="text-muted">No phone</span>
          )}
          {s.email && (
            <a
              href={`mailto:${s.email}`}
              target="_blank"
              rel="noreferrer"
              className="mt-0.5 flex items-center gap-1.5 truncate text-muted hover:text-brand-600"
            >
              <Mail size={13} /> {s.email}
            </a>
          )}
        </div>
      ),
    },
    ...(full
      ? [
          {
            title: "Package",
            key: "remaining",
            width: 150,
            render: (_, s) => <LevelsLeft student={s} />,
          },
          {
            title: "Placement score",
            dataIndex: "student_score_in_placement_test",
            width: 150,
            render: (v) => (v === null || v === undefined || v === "" ? <span className="text-muted">-</span> : v),
          },
        ]
      : []),
    {
      title: "Actions",
      key: "actions",
      width: 200,
      render: (_, s) => (
        <div className="flex items-center gap-1.5">
          <Button size="small" type="primary" onClick={() => setSubscribeFor(s)}>
            Add subscription
          </Button>
          <Dropdown trigger={["click"]} menu={{ items: menu(), onClick: ({ key }) => onMenu(s, key) }}>
            <Button size="small" icon={<MoreVertical size={15} />} aria-label="More actions" />
          </Dropdown>
        </div>
      ),
    },
  ];

  const filtersActive = !!(search || subFilter);

  return (
    <>
      <PageHeader
        title={`${branchName} students`}
        subtitle={`${students.length} ${students.length === 1 ? "student" : "students"}`}
        crumbs={[{ label: "Branches", to: "/branches" }, { label: branchName }, { label: "Students" }]}
        back="/branches"
        actions={
          <Button icon={<Download size={16} />} onClick={onExport} disabled={!visible.length}>
            Export to Excel
          </Button>
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Input
            allowClear
            className="w-full sm:!w-72"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search by name, ID, email or phone"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {full && (
            <Select
              allowClear
              className="min-w-44 flex-1 sm:flex-none"
              placeholder="Package: all"
              value={subFilter || undefined}
              onChange={(v) => setSubFilter(v || "")}
              options={[
                { value: "left", label: "Has levels left" },
                { value: "finished", label: "No levels left" },
                { value: "none", label: "Not subscribed" },
              ]}
            />
          )}
          {filtersActive && (
            <Button
              type="text"
              onClick={() => {
                setSearch("");
                setSubFilter("");
              }}
            >
              Clear
            </Button>
          )}
          <div className="flex-1" />
          {filtersActive && (
            <span className="text-xs text-muted">
              {visible.length} of {students.length} shown · the export follows this list
            </span>
          )}
        </div>

        {error && <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>}

        <Table
          className="camp-table"
          rowKey="student_id"
          columns={columns}
          dataSource={visible}
          loading={isFetching}
          scroll={{ x: 860 }}
          locale={{ emptyText: filtersActive ? "No students match these filters" : "No students in this branch yet" }}
          pagination={{
            defaultPageSize: 20,
            showSizeChanger: true,
            pageSizeOptions: [20, 50, 100],
            showTotal: (total) => `${total} students`,
            className: "!px-4",
          }}
        />
      </div>

      <SubscriptionModal student={subscribeFor} branchId={branchId} onClose={() => setSubscribeFor(null)} />
      <GeminiModal data={gemini?.data} studentName={gemini?.name} onClose={() => setGemini(null)} />
      <NotesDrawer student={notesFor} onClose={() => setNotesFor(null)} />
    </>
  );
}
