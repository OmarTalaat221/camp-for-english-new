import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { App, Button, Input, Skeleton, Table } from "antd";
import dayjs from "dayjs";
import { Building2, CircleCheck, CirclePlay, Download, GraduationCap, MapPin, Phone, Search, Users } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { downloadSheet } from "@/lib/excel";
import { errorText } from "@/lib/http";
import { cn } from "@/lib/cn";
import { useBranchStats } from "./api";

const fmt = (n) => (Number(n) || 0).toLocaleString("en-US");

function StatCard({ to, icon: Icon, label, value, note, tone, loading }) {
  return (
    <Link
      to={to}
      className="card group flex items-center gap-3.5 px-4 py-4 transition-colors hover:border-brand-200 hover:bg-brand-50/40"
    >
      <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", tone)}>
        <Icon size={20} />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted">{label}</p>
        {loading ? (
          <Skeleton.Button active size="small" className="!mt-1 !h-6 !w-16" />
        ) : (
          <p className="text-2xl font-bold leading-tight text-teal-900">{fmt(value)}</p>
        )}
        {note && !loading && <p className="mt-0.5 truncate text-[11px] text-muted">{note}</p>}
      </div>
    </Link>
  );
}

// A thin horizontal bar, sized against the largest value in the column.
function Bar({ value, max, className }) {
  const pct = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return (
    <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-100">
      <div className={cn("h-full rounded-full", className)} style={{ width: `${value ? pct : 0}%` }} />
    </div>
  );
}

// Active and finished groups side by side in one bar.
function SplitBar({ active, finished }) {
  const total = active + finished;
  if (!total) return <div className="h-1.5 w-28 rounded-full bg-slate-100" />;
  return (
    <div className="flex h-1.5 w-28 overflow-hidden rounded-full bg-slate-100">
      <div className="h-full bg-emerald-500" style={{ width: `${(active / total) * 100}%` }} />
      <div className="h-full bg-brand-300" style={{ width: `${(finished / total) * 100}%` }} />
    </div>
  );
}

const SORTERS = {
  total_students: (a, b) => a.total_students - b.total_students,
  total_groups: (a, b) => a.total_groups - b.total_groups,
  active_groups: (a, b) => a.active_groups - b.active_groups,
};

export default function OverviewPage() {
  const { message } = App.useApp();
  const { data, isLoading, error } = useBranchStats();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState({ field: "", order: "" });

  const branches = data?.branches || [];
  const totals = data?.totals || { branches: 0, students: 0, groups: 0, active: 0, finished: 0 };

  // What the table shows (searched and sorted) is also what gets exported.
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? branches.filter((b) => `${b.branch_name} ${b.location || ""} ${b.phone || ""}`.toLowerCase().includes(q))
      : [...branches];
    const by = SORTERS[sort.field];
    if (by && sort.order) list.sort((a, b) => (sort.order === "descend" ? by(b, a) : by(a, b)));
    return list;
  }, [branches, search, sort]);

  const maxStudents = Math.max(0, ...branches.map((b) => b.total_students));
  const share = (part) => (totals.groups ? `${Math.round((part / totals.groups) * 100)}% of all groups` : "");

  const cards = [
    { to: "/branches", icon: Building2, label: "Branches", value: totals.branches, tone: "bg-teal-50 text-teal-800" },
    { to: "/students", icon: GraduationCap, label: "Students", value: totals.students, tone: "bg-brand-50 text-brand-600" },
    { to: "/groups", icon: Users, label: "Groups", value: totals.groups, tone: "bg-act-students-bg text-act-students" },
    {
      to: "/groups?status=current",
      icon: CirclePlay,
      label: "Active groups",
      value: totals.active,
      note: share(totals.active),
      tone: "bg-act-attendance-bg text-act-attendance",
    },
    {
      to: "/groups?status=finished",
      icon: CircleCheck,
      label: "Finished groups",
      value: totals.finished,
      note: share(totals.finished),
      tone: "bg-act-chat-bg text-act-chat",
    },
  ];

  const onExport = async () => {
    if (!visible.length) {
      message.warning("There are no branches to export.");
      return;
    }
    try {
      await downloadSheet({
        fileName: `Branches_overview_${dayjs().format("YYYY-MM-DD")}.xlsx`,
        sheetName: "Branches",
        columns: [
          { header: "Branch ID", key: "branch_id", width: 10 },
          { header: "Branch", key: "branch_name", width: 24 },
          { header: "Location", key: "location", width: 30 },
          { header: "Phone", key: "phone", width: 16 },
          { header: "Students", key: "total_students", width: 12 },
          { header: "Groups", key: "total_groups", width: 12 },
          { header: "Active groups", key: "active_groups", width: 14 },
          { header: "Finished groups", key: "finished_groups", width: 15 },
        ],
        rows: visible,
      });
      message.success(`Excel downloaded with ${visible.length} ${visible.length === 1 ? "branch" : "branches"}.`);
    } catch (err) {
      message.error(errorText(err) || "Couldn't export the branches.");
    }
  };

  const sortOrder = (field) => (sort.field === field ? sort.order || null : null);

  const columns = [
    {
      title: "Branch",
      key: "branch",
      render: (_, b) => (
        <div className="min-w-44">
          <div className="font-semibold text-ink">{b.branch_name}</div>
          {b.location && (
            <div className="mt-0.5 flex items-center gap-1 text-xs text-muted">
              <MapPin size={12} className="shrink-0" />
              <span className="truncate">{b.location}</span>
            </div>
          )}
        </div>
      ),
    },
    {
      title: "Phone",
      dataIndex: "phone",
      render: (v) =>
        v ? (
          <a href={`tel:${v}`} className="inline-flex items-center gap-1 whitespace-nowrap text-ink hover:text-brand-600">
            <Phone size={12} className="text-muted" />
            {v}
          </a>
        ) : (
          <span className="text-muted">-</span>
        ),
    },
    {
      title: "Students",
      dataIndex: "total_students",
      sorter: true,
      sortOrder: sortOrder("total_students"),
      render: (v) => (
        <div className="whitespace-nowrap">
          <div className="font-semibold text-ink">{fmt(v)}</div>
          <div className="mt-1">
            <Bar value={v} max={maxStudents} className="bg-brand-500" />
          </div>
        </div>
      ),
    },
    {
      title: "Groups",
      dataIndex: "total_groups",
      sorter: true,
      sortOrder: sortOrder("total_groups"),
      render: (v, b) => (
        <div className="whitespace-nowrap">
          <div className="font-semibold text-ink">{fmt(v)}</div>
          <div className="mt-1">
            <SplitBar active={b.active_groups} finished={b.finished_groups} />
          </div>
        </div>
      ),
    },
    {
      title: "Active / finished",
      dataIndex: "active_groups",
      sorter: true,
      sortOrder: sortOrder("active_groups"),
      render: (_, b) => (
        <div className="flex flex-col gap-0.5 whitespace-nowrap text-xs">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-emerald-500" />
            <span className="font-semibold text-ink">{fmt(b.active_groups)}</span>
            <span className="text-muted">active</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-brand-300" />
            <span className="font-semibold text-ink">{fmt(b.finished_groups)}</span>
            <span className="text-muted">finished</span>
          </span>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Overview" subtitle="Students and groups across every branch." />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {cards.map((c) => (
          <StatCard key={c.label} {...c} loading={isLoading} />
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <h2 className="mr-2 text-sm font-bold text-teal-900">By branch</h2>
          <Input
            allowClear
            className="w-full sm:!w-64"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search branches or locations"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="hidden flex-1 sm:block" />
          <Button icon={<Download size={16} />} onClick={onExport} disabled={!visible.length}>
            Export to Excel
          </Button>
        </div>

        {error && (
          <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>
        )}

        <Table
          className="camp-table"
          rowKey={(b) => String(b.branch_id)}
          columns={columns}
          dataSource={visible}
          loading={isLoading}
          scroll={{ x: 760 }}
          locale={{ emptyText: search ? "No branches match this search" : "No branches yet" }}
          onChange={(_, __, sorter, extra) => {
            if (extra?.action !== "sort") return;
            setSort({ field: sorter?.order ? sorter.field : "", order: sorter?.order || "" });
          }}
          pagination={{
            defaultPageSize: 10,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50],
            hideOnSinglePage: true,
            showTotal: (total, [from, to]) => `Showing ${from}–${to} of ${total} branches`,
            className: "!px-4",
          }}
        />
      </div>
    </>
  );
}
