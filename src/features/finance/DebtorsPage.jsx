import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { App, Button, Dropdown, Input, Select, Table } from "antd";
import { MoreVertical, Search, TrendingUp, Users, Wallet } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { dateShort } from "@/lib/format";
import { errorText } from "@/lib/http";
import { useDebtors, useResetDebtor } from "./api";
import { DebtorDetailsModal } from "./DebtorModals";
import { Money, StatCard, toNumber } from "./money";

const uniqueSorted = (list) => [...new Set(list.filter(Boolean))].sort((a, b) => a.localeCompare(b));

export default function DebtorsPage() {
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  const { data: debtors = [], isFetching, error } = useDebtors();
  const reset = useResetDebtor();
  const [search, setSearch] = useState("");
  const [branch, setBranch] = useState("");
  const [details, setDetails] = useState(null);

  const branchOptions = useMemo(() => uniqueSorted(debtors.map((d) => d.branch_name)), [debtors]);

  // The old screen searched # / name / phone one column at a time; one box
  // covers all three.
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return debtors.filter(
      (d) =>
        (!branch || d.branch_name === branch) &&
        (!q || [d.student_id, d.name, d.phone].join(" ").toLowerCase().includes(q))
    );
  }, [debtors, search, branch]);

  const filtered = !!(search.trim() || branch);
  const totalOwed = visible.reduce((s, d) => s + toNumber(d.remaining_money), 0);
  const largest = visible.reduce((m, d) => Math.max(m, toNumber(d.remaining_money)), 0);

  const confirmRemove = (d) =>
    modal.confirm({
      title: `Remove ${d.name} from debtors?`,
      // What reset_student_data.php does since the hidden_debtors change: the
      // student leaves this list only. No payment is changed, and a new
      // subscription puts them back on the list.
      content:
        "The student is only hidden from this list. Their payments and remaining amount stay on their profile, and a new subscription brings them back here.",
      okText: "Remove from debtors",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await reset.mutateAsync(d.student_id);
          message.success(res?.message || "Removed from debtors");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  const columns = [
    {
      title: "Student",
      key: "student",
      sorter: (a, b) => String(a.name || "").localeCompare(String(b.name || "")),
      render: (_, d) => (
        <div className="min-w-40">
          <Link to={`/students/${d.student_id}`} className="font-semibold text-ink hover:text-brand-600">
            {d.name || "-"}
          </Link>
          <div className="mt-0.5 text-xs text-muted tabular-nums">
            #{d.student_id}
            {d.phone ? ` · ${d.phone}` : ""}
          </div>
        </div>
      ),
    },
    {
      title: "Owes",
      dataIndex: "remaining_money",
      align: "right",
      defaultSortOrder: "descend",
      sorter: (a, b) => toNumber(a.remaining_money) - toNumber(b.remaining_money),
      render: (v) => (
        <Money value={v} className={toNumber(v) > 0 ? "font-bold text-amber-700" : "font-bold text-emerald-700"} />
      ),
    },
    { title: "Branch", dataIndex: "branch_name", render: (v) => <span className="whitespace-nowrap">{v || "-"}</span> },
    { title: "Recorded by", dataIndex: "admin_name", render: (v) => v || "-" },
    {
      title: "Date",
      dataIndex: "date",
      sorter: (a, b) => String(a.date || "").localeCompare(String(b.date || "")),
      render: (v) => <span className="whitespace-nowrap">{dateShort(v)}</span>,
    },
    {
      title: "",
      key: "actions",
      align: "right",
      width: 130,
      render: (_, d) => (
        <div className="flex items-center justify-end gap-1">
          <Button size="small" type="primary" ghost onClick={() => setDetails(d)}>
            Details
          </Button>
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [
                { key: "profile", label: "Open profile" },
                { type: "divider" },
                { key: "remove", label: "Remove from debtors", danger: true },
              ],
              onClick: ({ key }) => (key === "remove" ? confirmRemove(d) : navigate(`/students/${d.student_id}#payments`)),
            }}
          >
            <Button type="text" size="small" icon={<MoreVertical size={16} />} aria-label="More" />
          </Dropdown>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Finance" }, { label: "Debtors" }]}
        title="Debtors"
        subtitle="Students who still owe money on their subscription"
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <StatCard icon={Users} label="Debtors" money={false} value={visible.length} sub={filtered ? "In this view" : "All branches"} />
        <StatCard icon={Wallet} label="Total owed" value={totalOwed} tone="text-amber-700" sub={filtered ? "In this view" : "All branches"} />
        <StatCard icon={TrendingUp} label="Largest balance" value={largest} />
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Input
            allowClear
            className="w-full sm:!w-72"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search name, phone or ID"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="hidden flex-1 lg:block" />
          <Select
            allowClear
            showSearch
            className="min-w-40 flex-1 sm:flex-none"
            placeholder="Branch: all"
            value={branch || undefined}
            onChange={(v) => setBranch(v || "")}
            options={branchOptions.map((v) => ({ value: v, label: `Branch: ${v}` }))}
          />
          {filtered && (
            <Button
              type="text"
              onClick={() => {
                setSearch("");
                setBranch("");
              }}
            >
              Clear
            </Button>
          )}
        </div>

        {error && <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>}

        <Table
          className="camp-table"
          rowKey="student_id"
          columns={columns}
          dataSource={visible}
          loading={isFetching}
          scroll={{ x: 880 }}
          locale={{ emptyText: filtered ? "No debtors match these filters" : "Nobody owes anything" }}
          pagination={{
            pageSize: 20,
            showSizeChanger: true,
            pageSizeOptions: [20, 50, 100],
            hideOnSinglePage: true,
            showTotal: (t) => `${t} debtors`,
            className: "!px-4",
          }}
        />
      </div>

      <DebtorDetailsModal debtor={details} onClose={() => setDetails(null)} />
    </>
  );
}
