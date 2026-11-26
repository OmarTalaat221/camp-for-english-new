import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button, Input, Table } from "antd";
import { Building2, Search } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { useBranches } from "@/features/common/lookups";
import { errorText } from "@/lib/http";

const detailsPath = (b) => `/finance/branch-payments/${b.branch_id}`;

export default function BranchPaymentsPage() {
  const { data: branches = [], isFetching, error } = useBranches();
  const [search, setSearch] = useState("");

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q
      ? branches.filter((b) => [b.branch_name, b.location, b.phone, b.id].join(" ").toLowerCase().includes(q))
      : branches;
  }, [branches, search]);

  const columns = [
    {
      title: "Branch",
      key: "branch",
      render: (_, b) => (
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-800">
            <Building2 size={17} />
          </span>
          <div className="min-w-0">
            {/* A real link, so ctrl/cmd-click opens it in a new tab as before. */}
            <Link to={detailsPath(b)} className="font-semibold text-ink hover:text-brand-600">
              {b.branch_name || "-"}
            </Link>
            <div className="mt-0.5 text-xs text-muted">#{b.id ?? b.branch_id}</div>
          </div>
        </div>
      ),
    },
    { title: "Location", dataIndex: "location", render: (v) => v || "-" },
    { title: "Phone", dataIndex: "phone", render: (v) => <span className="tabular-nums">{v || "-"}</span> },
    {
      title: "",
      key: "actions",
      align: "right",
      render: (_, b) => (
        <Link to={detailsPath(b)}>
          <Button size="small" type="primary" ghost>
            Branch payments
          </Button>
        </Link>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Finance" }, { label: "Branch payments" }]}
        title="Branch payments"
        subtitle="Pick a branch to see its income, expenses, refunds and student payments"
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Input
            allowClear
            className="w-full sm:!w-72"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search branches"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {error && <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>}

        <Table
          className="camp-table"
          rowKey="branch_id"
          columns={columns}
          dataSource={visible}
          loading={isFetching}
          scroll={{ x: 640 }}
          locale={{ emptyText: search ? "No branches match this search" : "No branches yet" }}
          pagination={{ pageSize: 20, hideOnSinglePage: true, className: "!px-4" }}
        />
      </div>
    </>
  );
}
