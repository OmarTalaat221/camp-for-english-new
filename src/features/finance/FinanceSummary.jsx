import { Empty, Skeleton, Table } from "antd";
import dayjs from "dayjs";
import { CalendarDays, Receipt, Store, Tags, TrendingDown, Undo2, Wallet } from "lucide-react";
import { errorText } from "@/lib/http";
import { categoryLabel } from "./categories";
import { Money, StatCard, toNumber } from "./money";

const empty = (label) => ({
  emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={`No ${label} in this range`} />,
});

const Panel = ({ icon: Icon, title, children }) => (
  <div className="card overflow-hidden">
    <div className="flex items-center gap-2 border-b border-line px-4 py-3 text-[13px] font-bold text-teal-900">
      <Icon size={15} className="text-muted" />
      {title}
    </div>
    {children}
  </div>
);

const amountCol = (title, dataIndex) => ({
  title,
  dataIndex,
  align: "right",
  render: (v) => <Money value={v} muteZero className={toNumber(v) > 0 ? "font-semibold text-ink" : ""} />,
});

const monthLabel = (m) => (dayjs(`${m}-01`).isValid() ? dayjs(`${m}-01`).format("MMM YYYY") : m);

/**
 * The grouped figures above a finance table: period totals as stat cards,
 * then the same money split by category, branch and month. It reads the
 * same filter as the table under it, so both describe one period.
 */
export default function FinanceSummary({ query, highlight = "expenses" }) {
  const { data: summary, isLoading, error } = query;

  if (isLoading) {
    return (
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="card px-5 py-4">
            <Skeleton active paragraph={{ rows: 1 }} title={{ width: "50%" }} />
          </div>
        ))}
      </div>
    );
  }

  if (error && !summary) {
    return (
      <div className="card mb-4 border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
        Couldn't load the totals: {errorText(error)}
      </div>
    );
  }

  if (!summary) return null;

  const totals = summary.totals || {};
  const byCategory = summary.by_category || [];
  const byMonth = summary.by_month || [];
  // Branches with nothing in the period would only pad the table.
  const activeBranches = (summary.by_branch || []).filter((r) => toNumber(r.expenses) > 0 || toNumber(r.refunds) > 0);

  const { from, to } = summary.range || {};
  const period = from || to ? `${from ? dayjs(from).format("MMM D, YYYY") : "Start"} → ${to ? dayjs(to).format("MMM D, YYYY") : "Today"}` : "All time";

  return (
    <div className="mb-4 flex flex-col gap-3">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-muted">
        <CalendarDays size={14} /> {period}
      </p>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard
          icon={Receipt}
          label="Expenses"
          value={totals.expenses}
          sub={`${totals.expenses_records || 0} records`}
          accent={highlight === "expenses"}
          tone="text-red-600"
        />
        <StatCard
          icon={Undo2}
          label="Refunds"
          value={totals.refunds}
          sub={`${totals.refunds_records || 0} records`}
          accent={highlight === "refunds"}
          tone="text-red-600"
        />
        <StatCard icon={TrendingDown} label="Total out" value={totals.net} sub="Expenses + refunds" />
        <StatCard
          icon={Tags}
          label="Categories"
          money={false}
          value={byCategory.length}
          sub={byCategory[0] ? `Top: ${categoryLabel(byCategory[0].category)}` : "—"}
        />
        <StatCard icon={Store} label="Branches" money={false} value={activeBranches.length} sub="With activity in range" />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Panel icon={Tags} title="By category">
          <Table
            size="small"
            rowKey="category"
            dataSource={byCategory}
            pagination={false}
            scroll={{ y: 210 }}
            locale={empty("expenses")}
            columns={[
              { title: "Category", dataIndex: "category", render: categoryLabel },
              amountCol("Total", "total"),
              { title: "#", dataIndex: "records", align: "right", width: 56, className: "tabular-nums" },
            ]}
          />
        </Panel>
        <Panel icon={Store} title="By branch">
          <Table
            size="small"
            rowKey="branch_id"
            dataSource={activeBranches}
            pagination={false}
            scroll={{ y: 210 }}
            locale={empty("activity")}
            columns={[{ title: "Branch", dataIndex: "branch_name" }, amountCol("Expenses", "expenses"), amountCol("Refunds", "refunds")]}
          />
        </Panel>
        <Panel icon={Wallet} title="By month">
          <Table
            size="small"
            rowKey="month"
            dataSource={byMonth}
            pagination={false}
            scroll={{ y: 210 }}
            locale={empty("activity")}
            columns={[
              { title: "Month", dataIndex: "month", render: monthLabel },
              amountCol("Expenses", "expenses"),
              amountCol("Refunds", "refunds"),
            ]}
          />
        </Panel>
      </div>
    </div>
  );
}
