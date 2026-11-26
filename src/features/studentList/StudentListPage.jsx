import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { App, Button, Dropdown, Input, Select, Table, Tooltip } from "antd";
import dayjs from "dayjs";
import { ChevronDown, Download, Eye, EyeOff, MoreVertical, Plus, Search, Upload, UserRound } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { StudentAvatar } from "@/components/StudentAvatar";
import NotesDrawer from "@/features/groupStudents/NotesDrawer";
import { downloadSheet } from "@/lib/excel";
import { errorText } from "@/lib/http";
import { useDebounced } from "@/lib/useDebounced";
import { NO_SUBSCRIPTION, SEARCH_FIELDS, searchFieldFor, useStudents } from "./api";
import {
  AddStudentDrawer,
  EditStudentModal,
  ImportStudentsModal,
  PaymentModal,
  PlacementResultModal,
  SubscriptionModal,
  TEMPLATE_URL,
  UpdateGroupModal,
} from "./StudentModals";

const PAGE_SIZES = [10, 20, 50, 100];

// Search, field and paging live in the URL, so a search can be shared,
// refreshed or come back to with the back button.
function useListState() {
  const [params, setParams] = useSearchParams();
  // Old links (/students/list?name=…, ?phone=…, ?email=…) are redirected here
  // with their query, so read those too. The first one found wins.
  const legacy = ["name", "phone", "email"].find((k) => params.get(k));
  const state = {
    page: Number(params.get("page")) || 1,
    limit: Number(params.get("limit")) || 20,
    search: params.get("q") || (legacy ? params.get(legacy) : ""),
    by: params.get("by") || (!params.get("q") && legacy) || "auto",
  };
  const update = (patch, { resetPage = true } = {}) => {
    const next = { ...state, ...(resetPage ? { page: 1 } : {}), ...patch };
    const p = new URLSearchParams();
    const put = (k, v, skip) => v && v !== skip && p.set(k, String(v));
    put("q", next.search);
    put("by", next.by, "auto");
    put("page", next.page, 1);
    put("limit", next.limit, 20);
    setParams(p, { replace: true });
  };
  return [state, update];
}

const isKids = (s) => String(s?.age_type || "").toLowerCase() === "kids";

function Password({ value }) {
  const [shown, setShown] = useState(false);
  if (!value) return <span className="text-muted">-</span>;
  return (
    <span className="inline-flex items-center gap-1">
      <span className="font-mono text-[13px] text-ink">{shown ? value : "••••••"}</span>
      <Tooltip title={shown ? "Hide" : "Show password"}>
        <Button
          type="text"
          size="small"
          className="!h-6 !w-6 !min-w-0"
          icon={shown ? <EyeOff size={14} /> : <Eye size={14} />}
          onClick={() => setShown((v) => !v)}
          aria-label={shown ? "Hide password" : "Show password"}
        />
      </Tooltip>
    </span>
  );
}

function LevelsLeft({ value }) {
  if (value === undefined || value === null || value === NO_SUBSCRIPTION) return <Pill tone="slate">No subscription</Pill>;
  const n = Number(value) || 0;
  if (n <= 0) return <Pill tone="amber">No levels left</Pill>;
  return <Pill tone="green">{n === 1 ? "1 level left" : `${n} levels left`}</Pill>;
}

export default function StudentListPage() {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const [state, update] = useListState();
  const [searchText, setSearchText] = useState(state.search);
  const debouncedSearch = useDebounced(searchText);
  const [dialog, setDialog] = useState({ type: null, student: null });
  const [payment, setPayment] = useState(null);
  const open = (type, student = null) => setDialog({ type, student });
  const close = () => setDialog({ type: null, student: null });
  const opened = (type) => (dialog.type === type ? dialog.student : null);

  useEffect(() => {
    if (debouncedSearch !== state.search) update({ search: debouncedSearch });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const { data, isFetching, error } = useStudents(state);
  const students = data?.rows || [];
  const total = data?.total || 0;
  const from = total ? (state.page - 1) * state.limit + 1 : 0;
  const to = Math.min(state.page * state.limit, total);
  const searching = !!state.search.trim();
  const field = searching ? searchFieldFor(state.search, state.by) : null;

  const menuItems = (s) => [
    { key: "edit", label: "Edit details" },
    { key: "subscription", label: "Add subscription" },
    { key: "group", label: "Change group" },
    { type: "divider" },
    { key: "certificates", label: "Certificates" },
    { key: "placement", label: "Placement speaking test", disabled: !s.student_gemini_data },
    { key: "notes", label: "Notes & exceptions" },
  ];

  const onMenu = (s, key) => {
    const go = {
      edit: () => open("edit", s),
      subscription: () => open("subscription", s),
      group: () => open("group", s),
      certificates: () => navigate(`/students/${s.student_id}/certificates`, { state: { student: s } }),
      placement: () =>
        s.student_gemini_data ? open("placement", s) : message.info("This student hasn't taken the speaking test yet."),
      notes: () => open("notes", s),
    };
    go[key]?.();
  };

  const columns = [
    {
      title: "Student",
      key: "student",
      render: (_, s) => (
        <Link to={`/students/${s.student_id}`} className="group flex min-w-48 items-center gap-2.5">
          <StudentAvatar name={s.name} image={s.image} id={s.student_id} size={36} />
          <div className="min-w-0">
            <div className="truncate font-semibold text-ink group-hover:text-teal-900" dir="auto">
              {s.name}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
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
          <div className="whitespace-nowrap text-ink">{s.phone || <span className="text-muted">No phone</span>}</div>
          {s.parent_phone && <div className="whitespace-nowrap text-xs text-muted">Parent: {s.parent_phone}</div>}
          {s.email && (
            <a href={`mailto:${s.email}`} className="text-xs text-muted hover:text-teal-900">
              {s.email}
            </a>
          )}
        </div>
      ),
    },
    {
      title: "Branch",
      dataIndex: "branch_name",
      render: (v) => (v ? <span className="whitespace-nowrap">{v}</span> : <span className="text-muted">-</span>),
    },
    {
      title: "Subscription",
      key: "sub",
      render: (_, s) => (
        <div className="flex flex-col items-start gap-1">
          <LevelsLeft value={s.remaining_sub_count} />
          <span className="whitespace-nowrap text-xs text-muted">
            Placement test: {s.student_score_in_placement_test ?? "not taken"}
          </span>
        </div>
      ),
    },
    {
      title: "Password",
      dataIndex: "password",
      render: (v) => <Password value={v} />,
    },
    {
      title: "",
      key: "actions",
      align: "right",
      render: (_, s) => (
        <div className="flex items-center justify-end gap-1.5">
          {/* A real link, so ctrl/cmd-click opens the profile in a new tab as before. */}
          <Link to={`/students/${s.student_id}`}>
            <Button size="small" className="!h-8" icon={<UserRound size={15} />}>
              Profile
            </Button>
          </Link>
          <Dropdown trigger={["click"]} menu={{ items: menuItems(s), onClick: ({ key }) => onMenu(s, key) }}>
            <Button type="text" size="small" className="!h-8" icon={<MoreVertical size={16} />} aria-label="More actions" />
          </Dropdown>
        </div>
      ),
    },
  ];

  const onExport = async () => {
    if (!students.length) return message.warning("Nothing to export on this page.");
    await downloadSheet({
      fileName: `Students_page_${state.page}_${dayjs().format("YYYY-MM-DD")}.xlsx`,
      sheetName: "Students",
      columns: [
        { header: "Student ID", key: "student_id", width: 12 },
        { header: "Name", key: "name", width: 28 },
        { header: "Email", key: "email", width: 30 },
        { header: "Phone", key: "phone", width: 16 },
        { header: "Parent phone", key: "parent_phone", width: 16 },
        { header: "Branch", key: "branch_name", width: 16 },
        { header: "Branch phone", key: "branch_phone", width: 16 },
        { header: "Age type", key: "age_type", width: 10 },
        { header: "Gender", key: "gender", width: 10 },
        { header: "Age", key: "age", width: 8 },
        { header: "Uses the app for", key: "app_used_for", width: 14 },
        { header: "Learning", key: "learning", width: 12 },
        { header: "Student type", key: "student_type", width: 12 },
        { header: "Password", key: "password", width: 16 },
        { header: "Levels bought", key: "levels_bought", width: 14 },
        { header: "Levels left", key: "remaining", width: 16 },
        { header: "Placement test score", key: "placement", width: 18 },
        { header: "Speaking test CEFR", key: "cefr", width: 16 },
        { header: "Absences", key: "absence", width: 10 },
        // The old export dumped every row field, these totals included.
        { header: "Total fees (EGP)", key: "student_total_payment", width: 16 },
        { header: "Paid (EGP)", key: "student_payed", width: 14 },
        { header: "Left to pay (EGP)", key: "student_remaining_money", width: 16 },
        { header: "Date added", key: "date_added", width: 14 },
      ],
      rows: students.map((s) => ({
        ...s,
        learning: s.type_of_learning === "remotly" ? "Online" : s.type_of_learning === "onsite" ? "On site" : s.type_of_learning,
        levels_bought: Number(s.total_level_sub) || 0,
        remaining: s.remaining_sub_count === NO_SUBSCRIPTION ? "No subscription" : s.remaining_sub_count,
        placement: s.student_score_in_placement_test ?? "",
        cefr: s.student_gemini_data?.CEFR_level ?? "",
        absence: Number(s.total_absence_count) || 0,
      })),
    });
    message.success(`Excel downloaded with ${students.length} students`);
  };

  const importMenu = {
    items: [
      { key: "template", label: "Download template", icon: <Download size={15} /> },
      { key: "import", label: "Import from Excel", icon: <Upload size={15} /> },
    ],
    onClick: ({ key }) => (key === "template" ? window.open(TEMPLATE_URL, "_blank", "noopener") : open("import")),
  };

  return (
    <>
      <PageHeader
        title="Students"
        subtitle={total ? `${total.toLocaleString()} ${searching ? "matching " : ""}students` : " "}
        actions={
          <>
            <Dropdown trigger={["click"]} menu={importMenu}>
              <Button icon={<Upload size={15} />}>
                Import <ChevronDown size={14} />
              </Button>
            </Dropdown>
            <Button icon={<Download size={15} />} onClick={onExport} disabled={!students.length}>
              Export this page
            </Button>
            <Button type="primary" icon={<Plus size={16} />} onClick={() => open("add")}>
              Add student
            </Button>
          </>
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Input
            allowClear
            className="w-full sm:!w-80"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search by name, phone or email"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
          <Select
            className="min-w-36 flex-1 sm:flex-none"
            value={state.by}
            onChange={(v) => update({ by: v })}
            options={SEARCH_FIELDS.map((f) => ({ value: f.value, label: `Search in: ${f.label}` }))}
          />
          {searching && state.by === "auto" && (
            <span className="text-xs text-muted">
              Searching <b className="text-ink">{field}</b> across every branch
            </span>
          )}
          <div className="hidden flex-1 lg:block" />
          {searching && (
            <Button
              type="text"
              onClick={() => {
                setSearchText("");
                update({ search: "", by: "auto" });
              }}
            >
              Clear
            </Button>
          )}
        </div>

        {error && (
          <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>
        )}

        <Table
          className="camp-table"
          rowKey="student_id"
          columns={columns}
          dataSource={students}
          loading={isFetching}
          scroll={{ x: 980 }}
          locale={{ emptyText: searching ? "No students match this search" : "No students yet" }}
          pagination={{
            current: state.page,
            pageSize: state.limit,
            total,
            showSizeChanger: true,
            pageSizeOptions: PAGE_SIZES,
            showTotal: () => `Showing ${from}–${to} of ${total.toLocaleString()} students`,
            onChange: (page, limit) =>
              limit !== state.limit ? update({ limit }) : update({ page }, { resetPage: false }),
            className: "!px-4",
          }}
        />
      </div>

      <AddStudentDrawer open={dialog.type === "add"} onClose={close} />
      <ImportStudentsModal open={dialog.type === "import"} onClose={close} />
      <EditStudentModal student={opened("edit")} onClose={close} />
      <UpdateGroupModal student={opened("group")} onClose={close} />
      <PlacementResultModal student={opened("placement")} onClose={close} />
      <SubscriptionModal
        student={opened("subscription")}
        onClose={close}
        onCreated={(student, info) => {
          close();
          setPayment({ student, info });
        }}
      />
      <PaymentModal payment={payment} onClose={() => setPayment(null)} />
      <NotesDrawer student={opened("notes")} onClose={close} />
    </>
  );
}
