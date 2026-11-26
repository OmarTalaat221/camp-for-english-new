import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Button, Segmented, Select, Table, Typography } from "antd";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { NOTE_TYPES } from "@/features/groupStudents/NotesDrawer";
import { dateShort, textDir } from "@/lib/format";
import { errorText } from "@/lib/http";
import SearchBox from "./SearchBox";
import { useAllNotes } from "./api";
import { useUrlState } from "./useUrlState";

const typeOf = (v) =>
  NOTE_TYPES.find((t) => t.value === String(v || "").toLowerCase()) || { value: "", label: v || "Note", tone: "slate" };

const DEFAULTS = { q: "", type: "all", admin: "", page: 1, limit: 20 };

export default function NotesPage() {
  const [state, update] = useUrlState(DEFAULTS);
  const { data: notes = [], isLoading, isFetching, error } = useAllNotes();

  const admins = useMemo(
    () =>
      [...new Map(notes.filter((n) => n.admin_id).map((n) => [String(n.admin_id), n.admin_name || `Admin #${n.admin_id}`]))]
        .map(([value, label]) => ({ value, label }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [notes]
  );

  const counts = useMemo(() => {
    const c = { all: notes.length };
    notes.forEach((n) => {
      const t = typeOf(n.Type).value;
      if (t) c[t] = (c[t] || 0) + 1;
    });
    return c;
  }, [notes]);

  const visible = useMemo(() => {
    const q = state.q.trim().toLowerCase();
    return notes
      .filter((n) => state.type === "all" || typeOf(n.Type).value === state.type)
      .filter((n) => !state.admin || String(n.admin_id) === state.admin)
      .filter(
        (n) =>
          !q ||
          `${n.student_name || ""} ${n.student_id} ${n.Text || ""} ${n.admin_name || ""}`.toLowerCase().includes(q)
      )
      .sort(
        (a, b) =>
          String(b.Date || "").localeCompare(String(a.Date || "")) ||
          Number(b.exceptions_complains_id) - Number(a.exceptions_complains_id)
      );
  }, [notes, state.q, state.type, state.admin]);

  const filtersActive = !!(state.q || state.type !== "all" || state.admin);

  const columns = [
    {
      title: "Student",
      key: "student",
      render: (_, n) => (
        <Link to={`/students/${n.student_id}#notes`} className="block min-w-36 hover:text-teal-900">
          <div className="font-semibold text-ink" dir="auto">
            {n.student_name || "Unknown student"}
          </div>
          <div className="text-xs text-muted">#{n.student_id}</div>
        </Link>
      ),
    },
    {
      title: "Type",
      dataIndex: "Type",
      width: 120,
      render: (v) => {
        const t = typeOf(v);
        return <Pill tone={t.tone}>{t.label}</Pill>;
      },
    },
    {
      title: "Note",
      dataIndex: "Text",
      render: (v) => (
        <Typography.Paragraph
          dir={textDir(v)}
          className="!mb-0 min-w-60 max-w-xl whitespace-pre-wrap text-sm text-ink"
          ellipsis={{ rows: 3, expandable: true, symbol: "more" }}
        >
          {v || "-"}
        </Typography.Paragraph>
      ),
    },
    {
      title: "Added by",
      key: "admin",
      render: (_, n) => (
        <div className="whitespace-nowrap">
          <div className="font-medium text-ink">{n.admin_name || "-"}</div>
          {n.admin_id && <div className="text-xs text-muted">#{n.admin_id}</div>}
        </div>
      ),
    },
    {
      title: "Date",
      dataIndex: "Date",
      width: 130,
      // The old table had an ID column; it sits under the date here.
      render: (v, n) => (
        <div className="whitespace-nowrap">
          <div>{dateShort(v)}</div>
          <div className="text-xs text-muted">#{n.exceptions_complains_id}</div>
        </div>
      ),
    },
  ];

  const total = visible.length;
  const from = total ? (state.page - 1) * state.limit + 1 : 0;
  const to = Math.min(state.page * state.limit, total);

  return (
    <>
      <PageHeader
        title="Notes & exceptions"
        subtitle={notes.length ? `${notes.length} notes, complaints and exceptions written about students` : " "}
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Segmented
            value={state.type}
            onChange={(v) => update({ type: v })}
            options={[
              { value: "all", label: `All${counts.all ? ` (${counts.all})` : ""}` },
              ...NOTE_TYPES.map((t) => ({
                value: t.value,
                label: `${t.label}s${counts[t.value] ? ` (${counts[t.value]})` : ""}`,
              })),
            ]}
          />
          <SearchBox value={state.q} onSearch={(q) => update({ q })} placeholder="Search student, note or admin" />
          <div className="hidden flex-1 lg:block" />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            className="min-w-44 flex-1 sm:flex-none"
            placeholder="Added by: anyone"
            value={state.admin || undefined}
            onChange={(v) => update({ admin: v || "" })}
            options={admins.map((a) => ({ value: a.value, label: `Added by: ${a.label}` }))}
          />
          {filtersActive && (
            <Button type="text" onClick={() => update({ q: "", type: "all", admin: "" })}>
              Clear
            </Button>
          )}
        </div>

        {error && (
          <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>
        )}

        <Table
          className="camp-table"
          rowKey="exceptions_complains_id"
          columns={columns}
          dataSource={visible}
          loading={isLoading || (isFetching && !notes.length)}
          scroll={{ x: 900 }}
          locale={{ emptyText: filtersActive ? "Nothing matches these filters" : "Nothing recorded yet" }}
          pagination={{
            current: state.page,
            pageSize: state.limit,
            total,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50, 100],
            showTotal: () => `Showing ${from}–${to} of ${total}`,
            onChange: (page, limit) => (limit !== state.limit ? update({ limit }) : update({ page })),
            className: "!px-4",
          }}
        />
      </div>
    </>
  );
}
