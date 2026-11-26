import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { App, Button, Input, Modal, Segmented, Select, Table, Tooltip } from "antd";
import dayjs from "dayjs";
import { CalendarX2, Download, Search } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill, Unassigned, isUnassigned } from "@/components/Badges";
import { useAuth } from "@/features/auth/AuthContext";
import { isSuperAdmin } from "@/features/auth/roles";
import { useBranches } from "@/features/common/lookups";
import { downloadSheet } from "@/lib/excel";
import { dateShort } from "@/lib/format";
import { errorText } from "@/lib/http";
import { cn } from "@/lib/cn";
import { useFetchTodayAbsence, useGroupAbsence } from "./api";
import { exportAbsenceTable } from "./exportAbsenceTable";

const STATUS_OPTIONS = [
  { value: "all", label: "All groups" },
  { value: "current", label: "Current" },
  { value: "previous", label: "Previous" },
];

const taken = (s) => Number(s?.take_absence) === 1;

// Tab, round and search live in the URL (the old screen kept status and
// round_name there under the same names).
function useListState() {
  const [params, setParams] = useSearchParams();
  const state = {
    status: STATUS_OPTIONS.some((o) => o.value === params.get("status")) ? params.get("status") : "all",
    round: params.get("round_name") || "",
    search: params.get("q") || "",
  };
  const update = (patch) => {
    const next = { ...state, ...patch };
    const p = new URLSearchParams();
    if (next.status !== "all") p.set("status", next.status);
    if (next.round) p.set("round_name", next.round);
    if (next.search) p.set("q", next.search);
    setParams(p, { replace: true });
  };
  return [state, update];
}

// One square per session, in the order they happened: green when attendance
// was taken, red when it wasn't.
function SessionStrip({ sessions }) {
  if (!sessions.length) return <span className="text-xs text-muted">No sessions yet</span>;
  const done = sessions.filter(taken).length;
  return (
    <div className="min-w-48">
      <div className="flex max-w-80 flex-wrap gap-1">
        {sessions.map((s, i) => (
          <Tooltip
            key={s.session_id ?? i}
            title={
              <div className="text-xs">
                <div className="font-semibold">
                  Session {i + 1}
                  {s.session_name ? ` · ${s.session_name}` : ""}
                </div>
                {s.end_date && <div>{dateShort(s.end_date)}</div>}
                <div>{taken(s) ? "Attendance taken" : "Attendance not taken"}</div>
              </div>
            }
          >
            <span
              className={cn(
                "grid size-5 place-items-center rounded text-[10px] font-semibold text-white",
                taken(s) ? "bg-emerald-600" : "bg-red-500"
              )}
              aria-label={`Session ${i + 1}: ${taken(s) ? "attendance taken" : "attendance not taken"}`}
            >
              {i + 1}
            </span>
          </Tooltip>
        ))}
      </div>
      <div className="mt-1 text-xs text-muted">
        {done} of {sessions.length} taken
      </div>
    </div>
  );
}

export default function AbsenceListPage() {
  const { admin, branchId } = useAuth();
  const superAdmin = isSuperAdmin(admin);
  const { message } = App.useApp();
  const [state, update] = useListState();
  const { data: groups = [], isFetching, error } = useGroupAbsence(state.status);
  const { data: branches = [] } = useBranches(superAdmin);
  const fetchToday = useFetchTodayAbsence();

  const [branchModal, setBranchModal] = useState(false);
  const [exportBranch, setExportBranch] = useState(null);
  const [exportingToday, setExportingToday] = useState(false);
  const [exportingTable, setExportingTable] = useState(false);

  const roundOptions = useMemo(
    () =>
      [...new Set(groups.map((g) => g.round_name).filter((v) => v && String(v).trim()))]
        .sort((a, b) => String(a).localeCompare(String(b)))
        .map((v) => ({ value: v, label: `Round: ${v}` })),
    [groups]
  );

  const visible = useMemo(() => {
    const q = state.search.trim().toLowerCase();
    return groups.filter((g) => {
      if (state.round && g.round_name !== state.round) return false;
      if (!q) return true;
      return `${g.group_name} ${g.admin_name || ""} ${g.branch_name || ""} ${g.group_id}`.toLowerCase().includes(q);
    });
  }, [groups, state.round, state.search]);

  const filtered = !!(state.round || state.search);

  /* -------------------------- Today's report -------------------------- */

  const exportToday = async (id) => {
    setExportingToday(true);
    try {
      const list = await fetchToday(id);
      if (!list.length) {
        message.info("There is no absence today.");
        return;
      }
      await downloadSheet({
        fileName: `Absence_Report_${dayjs().format("YYYY-MM-DD")}.xlsx`,
        sheetName: "Absence Report",
        columns: [
          { header: "Branch", key: "branch_name", width: 20 },
          { header: "Round", key: "round_name", width: 20 },
          { header: "Group", key: "group_name", width: 25 },
          { header: "Session", key: "session_name", width: 18 },
          { header: "Date", key: "end_date", width: 15 },
          { header: "Student name", key: "name", width: 25 },
          { header: "Phone", key: "phone", width: 15 },
          { header: "Email", key: "email", width: 30 },
          { header: "Total absence", key: "total_absence_count", width: 15 },
        ],
        rows: list.map((r) => ({
          branch_name: r.branch_name,
          round_name: r.round_name,
          group_name: r.group_name,
          session_name: r.session_name,
          end_date: r.end_date,
          name: r.name,
          phone: r.phone,
          email: r.email,
          total_absence_count: Number(r.total_absence_count) || 0,
        })),
      });
      message.success(`Excel downloaded with ${list.length} absent ${list.length === 1 ? "student" : "students"}.`);
      setBranchModal(false);
      setExportBranch(null);
    } catch (err) {
      message.error(errorText(err) || "Couldn't load today's absence.");
    } finally {
      setExportingToday(false);
    }
  };

  // Super admins pick a branch; everyone else exports their current branch.
  const onTodayClick = () => {
    if (superAdmin) {
      setBranchModal(true);
      return;
    }
    if (!branchId) {
      message.error("No branch is selected for your account.");
      return;
    }
    exportToday(branchId);
  };

  const onBranchExport = () => {
    if (!exportBranch) {
      message.error("Please choose a branch.");
      return;
    }
    exportToday(exportBranch);
  };

  /* --------------------------- Table export --------------------------- */

  const onExportTable = async () => {
    if (!visible.length) {
      message.warning("There are no groups to export.");
      return;
    }
    setExportingTable(true);
    try {
      const suffix = state.round ? `_${state.round}` : "";
      await exportAbsenceTable({
        fileName: `Absence_Table_${state.status}${suffix}_${dayjs().format("YYYY-MM-DD")}.xlsx`,
        groups: visible,
      });
      message.success(`Excel downloaded with ${visible.length} groups.`);
    } catch (err) {
      message.error(errorText(err) || "Couldn't export the table.");
    } finally {
      setExportingTable(false);
    }
  };

  /* ------------------------------ Columns ------------------------------ */

  const columns = [
    {
      title: "Group",
      key: "group",
      render: (_, g) => (
        <div className="min-w-44">
          <div className="font-semibold text-ink">{g.group_name}</div>
          <div className="mt-0.5 text-xs text-muted">#{g.group_id}</div>
        </div>
      ),
    },
    {
      title: "Round & branch",
      key: "round",
      render: (_, g) => (
        <div className="whitespace-nowrap">
          <div className="font-medium text-ink">{g.round_name || <Unassigned />}</div>
          <div className="mt-0.5 text-xs text-muted">{g.branch_name || "-"}</div>
        </div>
      ),
    },
    {
      title: "Instructor",
      dataIndex: "admin_name",
      render: (v) => (isUnassigned(v) ? <Unassigned /> : <span className="whitespace-nowrap text-ink">{v}</span>),
    },
    {
      title: "Status",
      dataIndex: "finished",
      render: (v) => (Number(v) === 1 ? <Pill tone="red">Finished</Pill> : <Pill tone="teal">Current</Pill>),
    },
    {
      title: "Attendance taken",
      key: "sessions",
      render: (_, g) => <SessionStrip sessions={g.group_sessions || []} />,
    },
  ];

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Attendance" }, { label: "Absence list" }]}
        title="Absence list"
        subtitle="Which sessions had their attendance taken, group by group."
        actions={
          <>
            <Button icon={<Download size={16} />} onClick={onExportTable} loading={exportingTable}>
              {filtered ? "Export table (filtered)" : "Export table"}
            </Button>
            <Button type="primary" icon={<CalendarX2 size={16} />} onClick={onTodayClick} loading={exportingToday && !branchModal}>
              Today's absence report
            </Button>
          </>
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Segmented value={state.status} onChange={(v) => update({ status: v })} options={STATUS_OPTIONS} />
          <Input
            allowClear
            className="w-full sm:!w-64"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search groups or instructors"
            value={state.search}
            onChange={(e) => update({ search: e.target.value })}
          />
          <div className="hidden flex-1 lg:block" />
          <Select
            allowClear
            showSearch
            className="min-w-44 flex-1 sm:flex-none"
            placeholder="Round: all"
            value={state.round || undefined}
            onChange={(v) => update({ round: v || "" })}
            options={roundOptions}
          />
          {filtered && (
            <Button type="text" onClick={() => update({ round: "", search: "" })}>
              Clear
            </Button>
          )}
        </div>

        {error && (
          <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>
        )}

        <Table
          className="camp-table"
          rowKey={(g) => String(g.group_id ?? g.id)}
          columns={columns}
          dataSource={visible}
          loading={isFetching}
          scroll={{ x: 900 }}
          locale={{ emptyText: filtered ? "No groups match these filters" : "No groups yet" }}
          pagination={{
            defaultPageSize: 20,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50, 100],
            showTotal: (total, [from, to]) =>
              filtered
                ? `Showing ${from}–${to} of ${total} matching groups (${groups.length} in all)`
                : `Showing ${from}–${to} of ${total} groups`,
            className: "!px-4",
          }}
        />
      </div>

      <Modal
        title="Today's absence report"
        open={branchModal}
        onOk={onBranchExport}
        onCancel={() => {
          setBranchModal(false);
          setExportBranch(null);
        }}
        okText="Export"
        confirmLoading={exportingToday}
        destroyOnClose
      >
        <p className="mb-2 text-sm text-muted">Choose the branch to export today's absent students for.</p>
        <Select
          showSearch
          optionFilterProp="label"
          className="w-full"
          placeholder="Choose a branch"
          value={exportBranch}
          onChange={setExportBranch}
          options={branches.map((b) => ({ value: b.branch_id, label: b.branch_name }))}
        />
      </Modal>
    </>
  );
}
