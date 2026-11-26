import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { App, Button, DatePicker, Select, Table } from "antd";
import dayjs from "dayjs";
import { Download, Mail, Phone } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { StudentAvatar } from "@/components/StudentAvatar";
import { useBranches, useRounds } from "@/features/common/lookups";
import { downloadSheet } from "@/lib/excel";
import { dateShort } from "@/lib/format";
import { errorText } from "@/lib/http";
import { useFetchAllFilteredAbsence, useFilteredAbsence } from "./api";

const PAGE_SIZES = [10, 20, 50, 100];

// Filters and paging live in the URL under the old screen's names.
function useFilterState() {
  const [params, setParams] = useSearchParams();
  const state = {
    branchId: params.get("branch_id") || "",
    roundId: params.get("round_id") || "",
    date: params.get("date") || "",
    page: Number(params.get("page")) || 1,
    limit: Number(params.get("limit")) || 20,
  };
  const update = (patch, { resetPage = true } = {}) => {
    const next = { ...state, ...(resetPage ? { page: 1 } : {}), ...patch };
    const p = new URLSearchParams();
    if (next.branchId) p.set("branch_id", next.branchId);
    if (next.roundId) p.set("round_id", next.roundId);
    if (next.date) p.set("date", next.date);
    if (next.page !== 1) p.set("page", String(next.page));
    if (next.limit !== 20) p.set("limit", String(next.limit));
    setParams(p);
  };
  return [state, update];
}

// Egyptian numbers are dialled with the +2 prefix, as the old screen did.
function PhoneLink({ value, label }) {
  if (!value) return null;
  return (
    <a href={`tel:+2${value}`} className="inline-flex items-center gap-1 text-ink hover:text-brand-600">
      <Phone size={12} className="text-muted" />
      {label && <span className="text-muted">{label}</span>}
      {value}
    </a>
  );
}

export default function AbsenceFilterPage() {
  const { message } = App.useApp();
  const [state, update] = useFilterState();
  const { data, isFetching, error } = useFilteredAbsence(state);
  const { data: branches = [], isLoading: branchesLoading } = useBranches();
  const { data: rounds = [], isFetching: roundsLoading } = useRounds(state.branchId);
  const fetchAll = useFetchAllFilteredAbsence();
  const [exporting, setExporting] = useState(false);

  const list = data?.rows || [];
  const total = data?.total || 0;
  const filtersActive = !!(state.branchId || state.roundId || state.date);

  const branchName = useMemo(
    () => branches.find((b) => String(b.branch_id) === String(state.branchId))?.branch_name,
    [branches, state.branchId]
  );

  const onExport = async () => {
    if (!total) {
      message.warning("There is no absence to export.");
      return;
    }
    setExporting(true);
    try {
      const all = await fetchAll({ ...state, total });
      await downloadSheet({
        fileName: `Absence_${branchName ? `${branchName}_` : ""}${state.date || dayjs().format("YYYY-MM-DD")}.xlsx`.replace(
          /[\\/:*?"<>|\s]+/g,
          "_"
        ),
        sheetName: "Absence",
        columns: [
          { header: "Branch", key: "branch_name", width: 20 },
          { header: "Round", key: "round_name", width: 20 },
          { header: "Group", key: "group_name", width: 28 },
          { header: "Level", key: "level_name", width: 18 },
          { header: "Session", key: "session_name", width: 20 },
          { header: "Date", key: "day_created", width: 14 },
          { header: "Student ID", key: "student_id", width: 12 },
          { header: "Student name", key: "student_name", width: 26 },
          { header: "Student email", key: "student_email", width: 30 },
          { header: "Student phone", key: "student_phone", width: 16 },
          { header: "Parent phone", key: "parent_phone", width: 16 },
        ],
        rows: all.map((r) => ({
          branch_name: r.branch_name,
          round_name: r.round_name || "-",
          group_name: r.group_name,
          level_name: r.level_name || "-",
          session_name: r.session_name,
          day_created: r.day_created,
          student_id: r.student_id,
          student_name: r.student_name,
          student_email: r.student_email,
          student_phone: r.student_phone,
          parent_phone: r.parent_phone,
        })),
      });
      message.success(`Excel downloaded with ${all.length} ${all.length === 1 ? "absence" : "absences"}.`);
    } catch (err) {
      message.error(errorText(err) || "Couldn't export the absence list.");
    } finally {
      setExporting(false);
    }
  };

  const columns = [
    {
      title: "Student",
      key: "student",
      render: (_, r) => (
        <Link to={`/students/${r.student_id}`} className="group flex min-w-48 items-center gap-2.5">
          <StudentAvatar name={r.student_name} id={r.student_id} size={32} />
          <div className="min-w-0">
            <div className="truncate font-semibold text-ink group-hover:text-brand-600">{r.student_name}</div>
            <div className="text-xs text-muted">#{r.student_id}</div>
          </div>
        </Link>
      ),
    },
    {
      title: "Contact",
      key: "contact",
      render: (_, r) => (
        <div className="flex flex-col gap-0.5 whitespace-nowrap text-xs">
          {r.student_email && (
            <a href={`mailto:${r.student_email}`} className="inline-flex items-center gap-1 text-ink hover:text-brand-600">
              <Mail size={12} className="text-muted" />
              {r.student_email}
            </a>
          )}
          <PhoneLink value={r.student_phone} />
          <PhoneLink value={r.parent_phone} label="Parent:" />
        </div>
      ),
    },
    {
      title: "Group & session",
      key: "group",
      render: (_, r) => (
        <div className="min-w-44">
          <div className="font-medium text-ink">{r.group_name}</div>
          <div className="mt-0.5 text-xs text-muted">{r.session_name || "-"}</div>
          {r.level_name && (
            <div className="mt-1">
              <Pill tone="teal">{r.level_name}</Pill>
            </div>
          )}
        </div>
      ),
    },
    {
      title: "Branch & round",
      key: "branch",
      render: (_, r) => (
        <div className="whitespace-nowrap">
          <div className="text-ink">{r.branch_name || "-"}</div>
          <div className="mt-0.5 text-xs text-muted">{r.round_name || "No round"}</div>
        </div>
      ),
    },
    {
      title: "Date",
      dataIndex: "day_created",
      render: (v) => <span className="whitespace-nowrap">{dateShort(v)}</span>,
    },
  ];

  const from = total ? (state.page - 1) * state.limit + 1 : 0;
  const to = Math.min(state.page * state.limit, total);

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Attendance" }, { label: "Absence filter" }]}
        title="Absence filter"
        subtitle={total ? `${total} recorded ${total === 1 ? "absence" : "absences"}` : "Every recorded absence, by branch, round and date."}
        actions={
          <Button icon={<Download size={16} />} onClick={onExport} loading={exporting} disabled={!total}>
            Export to Excel
          </Button>
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            className="min-w-48 flex-1 sm:flex-none"
            placeholder="Branch: all"
            loading={branchesLoading}
            value={state.branchId || undefined}
            // A round belongs to a branch, so a new branch clears the round.
            onChange={(v) => update({ branchId: v ? String(v) : "", roundId: "" })}
            options={branches.map((b) => ({ value: String(b.branch_id), label: `Branch: ${b.branch_name}` }))}
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            className="min-w-56 flex-1 sm:flex-none"
            placeholder={state.branchId ? "Round: all" : "Choose a branch first"}
            disabled={!state.branchId}
            loading={roundsLoading}
            notFoundContent={roundsLoading ? "Loading rounds…" : "No rounds in this branch"}
            value={state.roundId || undefined}
            onChange={(v) => update({ roundId: v ? String(v) : "" })}
            options={rounds.map((r) => ({
              value: String(r.round_id),
              label: [
                r.round_name,
                Number(r.finish) === 1 ? "(Finished)" : "(Active)",
                Number(r.total_students) ? `· ${r.total_students} students` : "",
              ]
                .filter(Boolean)
                .join(" "),
            }))}
          />
          <DatePicker
            allowClear
            className="min-w-40 flex-1 sm:flex-none"
            placeholder="Any date"
            format="YYYY-MM-DD"
            value={state.date ? dayjs(state.date) : null}
            onChange={(d) => update({ date: d ? d.format("YYYY-MM-DD") : "" })}
          />
          {filtersActive && (
            <Button type="text" onClick={() => update({ branchId: "", roundId: "", date: "" })}>
              Clear
            </Button>
          )}
        </div>

        {error && (
          <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>
        )}

        <Table
          className="camp-table"
          // The old endpoint can repeat an absence (once per round), so the
          // round is part of the key.
          rowKey={(r) => `${r.absence_id ?? `${r.student_id}-${r.session_id}`}-${r.round_id ?? ""}`}
          columns={columns}
          dataSource={list}
          loading={isFetching}
          scroll={{ x: 960 }}
          locale={{ emptyText: filtersActive ? "No absence matches these filters" : "No absence recorded" }}
          pagination={{
            current: state.page,
            pageSize: state.limit,
            total,
            showSizeChanger: true,
            pageSizeOptions: PAGE_SIZES,
            showTotal: () => `Showing ${from}–${to} of ${total} records`,
            onChange: (page, limit) =>
              limit !== state.limit ? update({ limit }) : update({ page }, { resetPage: false }),
            className: "!px-4",
          }}
        />
      </div>
    </>
  );
}
