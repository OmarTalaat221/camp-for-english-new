import { useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button, Input, Segmented, Table } from "antd";
import { Search } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { StudentAvatar } from "@/components/StudentAvatar";
import { textDir } from "@/lib/format";
import { errorText } from "@/lib/http";
import { hasReply, useTickets } from "./api";

const STATUS_OPTIONS = [
  { value: "all", label: "All" },
  { value: "waiting", label: "Waiting for reply" },
  { value: "replied", label: "Replied" },
];

function useListState() {
  const [params, setParams] = useSearchParams();
  const state = {
    status: STATUS_OPTIONS.some((o) => o.value === params.get("status")) ? params.get("status") : "all",
    search: params.get("q") || "",
  };
  const update = (patch) => {
    const next = { ...state, ...patch };
    const p = new URLSearchParams();
    if (next.status !== "all") p.set("status", next.status);
    if (next.search) p.set("q", next.search);
    setParams(p, { replace: true });
  };
  return [state, update];
}

export default function TicketsPage() {
  const navigate = useNavigate();
  const [state, update] = useListState();
  const { data: tickets = [], isFetching, error } = useTickets();

  const waiting = useMemo(() => tickets.filter((t) => !hasReply(t)).length, [tickets]);

  const visible = useMemo(() => {
    const q = state.search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (state.status === "waiting" && hasReply(t)) return false;
      if (state.status === "replied" && !hasReply(t)) return false;
      if (!q) return true;
      const s = t.student_data || {};
      return `${t.question_id} ${s.name || ""} ${s.email || ""} ${s.phone || ""} ${t.question_text || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [tickets, state.status, state.search]);

  const open = (t) => navigate(`/tickets/${t.question_id}`, { state: { ticket: t } });

  const columns = [
    {
      title: "#",
      dataIndex: "question_id",
      width: 80,
      sorter: (a, b) => Number(a.question_id) - Number(b.question_id),
      defaultSortOrder: "descend",
      render: (v) => <span className="text-muted">#{v}</span>,
    },
    {
      title: "Student",
      key: "student",
      render: (_, t) => {
        const s = t.student_data || {};
        return (
          <div className="flex min-w-48 items-center gap-2.5">
            <StudentAvatar name={s.name} id={t.student_id} size={32} />
            <div className="min-w-0">
              <div className="truncate font-semibold text-ink">{s.name || "Unknown student"}</div>
              <div className="truncate text-xs text-muted">{s.email || s.phone || "-"}</div>
            </div>
          </div>
        );
      },
    },
    {
      title: "Level",
      dataIndex: "student_level_sub",
      render: (v) => (v ? <Pill tone="teal">{v}</Pill> : <span className="text-xs text-muted">No active level</span>),
    },
    {
      title: "Question",
      dataIndex: "question_text",
      render: (v) => (
        <p dir={textDir(v)} className="line-clamp-2 min-w-56 max-w-md text-ink">
          {v}
        </p>
      ),
    },
    {
      title: "Reply",
      dataIndex: "question_replay",
      render: (v, t) =>
        hasReply(t) ? (
          <p dir={textDir(v)} className="line-clamp-2 min-w-44 max-w-sm text-muted">
            {v}
          </p>
        ) : (
          <Pill tone="amber">Waiting for reply</Pill>
        ),
    },
    {
      title: "",
      key: "action",
      width: 110,
      align: "right",
      render: (_, t) => (
        <Button size="small" type={hasReply(t) ? "default" : "primary"} onClick={() => open(t)}>
          {hasReply(t) ? "View" : "Reply"}
        </Button>
      ),
    },
  ];

  const filtered = !!(state.search || state.status !== "all");

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Community" }, { label: "Support tickets" }]}
        title="Support tickets"
        subtitle={
          tickets.length
            ? `${tickets.length} ${tickets.length === 1 ? "ticket" : "tickets"} · ${waiting} waiting for a reply`
            : "Questions students send from the app."
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Segmented value={state.status} onChange={(v) => update({ status: v })} options={STATUS_OPTIONS} />
          <Input
            allowClear
            className="w-full sm:!w-72"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search by student or question"
            value={state.search}
            onChange={(e) => update({ search: e.target.value })}
          />
          {filtered && (
            <Button type="text" onClick={() => update({ status: "all", search: "" })}>
              Clear
            </Button>
          )}
        </div>

        {error && (
          <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>
        )}

        <Table
          className="camp-table"
          rowKey={(t) => String(t.question_id)}
          columns={columns}
          dataSource={visible}
          loading={isFetching}
          scroll={{ x: 960 }}
          onRow={(t) => ({ onDoubleClick: () => open(t) })}
          locale={{ emptyText: filtered ? "No tickets match these filters" : "No tickets yet" }}
          pagination={{
            defaultPageSize: 20,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50, 100],
            showTotal: (total, [from, to]) => `Showing ${from}–${to} of ${total} tickets`,
            className: "!px-4",
          }}
        />
      </div>
    </>
  );
}
