import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Alert, App, Button, DatePicker, Input, Modal, Segmented, Table, Tabs } from "antd";
import dayjs from "dayjs";
import { Banknote, Download, ExternalLink, Receipt, Search, Undo2, Users } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { dateShort, textDir } from "@/lib/format";
import { errorText } from "@/lib/http";
import { useDebounced } from "@/lib/useDebounced";
import { useBranchPayments, useExpenses, useRefunds } from "./api";
import { exportBranchPayments } from "./branchPaymentsExport";
import { categoryLabel } from "./categories";
import { DATE_FORMAT } from "./FinanceFilters";
import { Money, StatCard, toNumber } from "./money";

const { RangePicker } = DatePicker;

const TABS = ["payments", "expenses", "refunds"];

const ErrorStrip = ({ error }) =>
  error ? <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div> : null;

const TotalRow = ({ label, span, total, tone = "text-teal-900", trailing = 0 }) => (
  <Table.Summary fixed>
    <Table.Summary.Row>
      <Table.Summary.Cell index={0} colSpan={span}>
        <span className="text-xs font-semibold text-muted">{label}</span>
      </Table.Summary.Cell>
      <Table.Summary.Cell index={span} align="right">
        <Money value={total} className={`font-bold ${tone}`} />
      </Table.Summary.Cell>
      {trailing > 0 && <Table.Summary.Cell index={span + 1} colSpan={trailing} />}
    </Table.Summary.Row>
  </Table.Summary>
);

// The old Date column took free text and matched "contains", so a day, a
// month ("2025-03") or a year ("2025") all worked; the picker offers the same
// three and writes the same string into ?date=.
const DATE_MODES = {
  day: { picker: "date", format: DATE_FORMAT, placeholder: "Any day" },
  month: { picker: "month", format: "YYYY-MM", placeholder: "Any month" },
  year: { picker: "year", format: "YYYY", placeholder: "Any year" },
};
const modeOf = (date) => (date.length === 4 ? "year" : date.length === 7 ? "month" : "day");
const dayjsOf = (date) => dayjs(date.length === 4 ? `${date}-01-01` : date.length === 7 ? `${date}-01` : date);

const PAGINATION = { pageSize: 20, showSizeChanger: true, pageSizeOptions: [20, 50, 100], hideOnSinglePage: true, className: "!px-4" };

/* ------------------------------------------------------------------ *
 * Export the branch's student payments for a date range
 * ------------------------------------------------------------------ */

function ExportModal({ open, payments, onClose }) {
  const { message } = App.useApp();
  const [range, setRange] = useState(null);
  const [busy, setBusy] = useState(false);

  const close = () => {
    setRange(null);
    onClose();
  };

  const run = async () => {
    if (!range?.[0] || !range?.[1]) return message.error("Pick the first and last day to export.");
    const [start, end] = range;
    // Every payment of the branch inside the range, whatever the table's
    // search shows (as before).
    const inRange = payments.filter((p) => {
      const d = dayjs(p.date);
      return d.isValid() && !d.isBefore(start, "day") && !d.isAfter(end, "day");
    });
    if (!inRange.length) return message.error("No payments in the selected dates.");
    setBusy(true);
    try {
      await exportBranchPayments({ rows: inRange, start, end });
      message.success(`Excel downloaded with ${inRange.length} payments`);
      close();
    } catch (err) {
      message.error(errorText(err) || "Couldn't create the Excel file.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} title="Export student payments" okText="Export" onOk={run} confirmLoading={busy} onCancel={close} destroyOnClose>
      <p className="mb-3 mt-3 text-sm text-muted">Every payment the branch received between these two dates goes into the sheet.</p>
      <RangePicker className="w-full" value={range} onChange={setRange} format={DATE_FORMAT} />
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * Page
 * ------------------------------------------------------------------ */

export default function BranchPaymentDetailsPage() {
  const { branchId } = useParams();
  const [params, setParams] = useSearchParams();
  const { data: branch, isLoading, error } = useBranchPayments(branchId);
  // branch_payments.php only carries the first expense and refund of the
  // branch, so the two lists come from the endpoints the Expenses and
  // Refunds screens use, limited to this branch. The totals still come from
  // branch_payments.php, which sums every row.
  const branchFilter = useMemo(() => ({ from: null, to: null, branch_id: branchId }), [branchId]);
  const expenses = useExpenses(branchFilter);
  const refunds = useRefunds(branchFilter);
  const [exporting, setExporting] = useState(false);

  const tab = TABS.includes(params.get("tab")) ? params.get("tab") : "payments";
  const q = params.get("q") || "";
  const date = params.get("date") || "";
  const paid = params.get("paid") || "";
  const [dateMode, setDateMode] = useState(modeOf(date));
  const [searchText, setSearchText] = useState(q);
  const debouncedSearch = useDebounced(searchText);

  const setParam = (patch) => {
    const p = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    setParams(p, { replace: true });
  };

  // Typing settles into the URL, which drives the filter.
  useEffect(() => {
    if (debouncedSearch.trim() !== q) setParam({ q: debouncedSearch.trim() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const payments = branch?.branch_depts || [];
  // Same matching as before: each filter is a "contains" on its field, so a
  // month ("2025-03") filter works like a day one.
  const visiblePayments = useMemo(() => {
    const text = q.trim().toLowerCase();
    return payments.filter(
      (p) =>
        (!text || [p.student_id, p.name, p.phone].join(" ").toLowerCase().includes(text)) &&
        (!date || String(p.date || "").includes(date)) &&
        (!paid || String(p.payed ?? "").includes(paid.trim()))
    );
  }, [payments, q, date, paid]);
  const visibleTotal = visiblePayments.reduce((s, p) => s + toNumber(p.payed), 0);
  const filtersActive = !!(q || date || paid);

  const name = branch?.branch_name || (isLoading ? "Branch" : `Branch #${branchId}`);
  const dateLabel = !date
    ? ""
    : date.length === 4
      ? date
      : date.length === 7
        ? dayjs(`${date}-01`).format("MMMM YYYY")
        : dateShort(date);
  const datePickerValue = date && dayjsOf(date).isValid() ? dayjsOf(date) : null;

  const paymentColumns = [
    {
      title: "Student",
      key: "student",
      render: (_, p) => (
        <div className="min-w-40">
          <div className="font-semibold text-ink">{p.name || "-"}</div>
          <div className="mt-0.5 text-xs text-muted tabular-nums">
            #{p.student_id}
            {p.phone ? ` · ${p.phone}` : ""}
          </div>
        </div>
      ),
    },
    { title: "Date", dataIndex: "date", render: (v) => <span className="whitespace-nowrap">{dateShort(v)}</span> },
    {
      title: "Paid",
      dataIndex: "payed",
      align: "right",
      render: (v) => <Money value={v} className="font-semibold text-emerald-700" />,
    },
    {
      title: "",
      key: "actions",
      align: "right",
      width: 120,
      render: (_, p) => (
        // Opens in a new tab, as the old Profile button did.
        <Link to={`/students/${p.student_id}`} target="_blank" rel="noopener">
          <Button size="small" icon={<ExternalLink size={13} />}>
            Profile
          </Button>
        </Link>
      ),
    },
  ];

  const expenseColumns = [
    {
      title: "Expense",
      key: "expense",
      render: (_, e) => (
        <div className="min-w-48 max-w-md">
          <div className="font-semibold text-ink">
            {e.expenses_title || "-"} <span className="text-xs font-normal text-muted tabular-nums">#{e.id}</span>
          </div>
          {e.expenses_description && (
            <div dir={textDir(e.expenses_description)} className="mt-0.5 line-clamp-2 text-xs text-muted">
              {e.expenses_description}
            </div>
          )}
        </div>
      ),
    },
    { title: "Category", dataIndex: "expenses_category", render: (v) => <Pill tone="slate">{categoryLabel(v)}</Pill> },
    { title: "Date", dataIndex: "expenses_date", render: (v) => <span className="whitespace-nowrap">{dateShort(v)}</span> },
    { title: "Amount", dataIndex: "expenses_price", align: "right", render: (v) => <Money value={v} className="font-semibold text-ink" /> },
  ];

  const refundColumns = [
    {
      title: "Refund",
      key: "refund",
      render: (_, r) => (
        <div className="min-w-48 max-w-md">
          <div className="font-semibold text-ink">
            {r.refunds_title || "-"} <span className="text-xs font-normal text-muted tabular-nums">#{r.id}</span>
          </div>
          {r.refunds_description && (
            <div dir={textDir(r.refunds_description)} className="mt-0.5 line-clamp-2 text-xs text-muted">
              {r.refunds_description}
            </div>
          )}
        </div>
      ),
    },
    {
      title: "Student",
      key: "student",
      render: (_, r) =>
        r.student_data?.name ? (
          <Link to={`/students/${r.student_id}`} className="text-ink hover:text-brand-600">
            {r.student_data.name}
          </Link>
        ) : (
          <span className="text-muted">-</span>
        ),
    },
    { title: "Date", dataIndex: "refunds_date", render: (v) => <span className="whitespace-nowrap">{dateShort(v)}</span> },
    { title: "Amount", dataIndex: "refunds_price", align: "right", render: (v) => <Money value={v} className="font-semibold text-red-600" /> },
  ];

  const expenseRows = expenses.data?.rows || [];
  const refundRows = refunds.data?.rows || [];

  const paymentsTab = (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
        <Input
          allowClear
          className="w-full sm:!w-64"
          prefix={<Search size={15} className="text-muted" />}
          placeholder="Search name, phone or ID"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
        />
        <div className="hidden flex-1 lg:block" />
        <Segmented
          size="small"
          value={dateMode}
          onChange={(m) => {
            setDateMode(m);
            setParam({ date: "" });
          }}
          options={[
            { value: "day", label: "Day" },
            { value: "month", label: "Month" },
            { value: "year", label: "Year" },
          ]}
        />
        <DatePicker
          picker={DATE_MODES[dateMode].picker}
          placeholder={DATE_MODES[dateMode].placeholder}
          value={datePickerValue}
          onChange={(d) => setParam({ date: d ? d.format(DATE_MODES[dateMode].format) : "" })}
          className="min-w-36"
        />
        <Input
          allowClear
          className="!w-32"
          inputMode="decimal"
          placeholder="Amount"
          value={paid}
          onChange={(e) => setParam({ paid: e.target.value.replace(/[^\d.]/g, "") })}
        />
        {filtersActive && (
          <Button
            type="text"
            onClick={() => {
              setSearchText("");
              setParam({ q: "", date: "", paid: "" });
            }}
          >
            Clear
          </Button>
        )}
      </div>
      {date && (
        <Alert
          banner
          type="info"
          showIcon
          message={
            <span>
              Total paid in <b>{dateLabel}</b>: <Money value={visibleTotal} className="font-bold text-teal-900" />
              {(q || paid) && <span className="text-muted"> (with the other filters applied)</span>}
            </span>
          }
        />
      )}
      <Table
        className="camp-table"
        rowKey={(p, i) => `${p.student_id}_${p.date}_${i}`}
        columns={paymentColumns}
        dataSource={visiblePayments}
        loading={isLoading}
        scroll={{ x: 640 }}
        locale={{ emptyText: filtersActive ? "No payments match these filters" : "No student payments yet" }}
        pagination={PAGINATION}
        summary={() =>
          visiblePayments.length > 0 && (
            <TotalRow
              span={2}
              trailing={1}
              tone="text-emerald-700"
              total={visibleTotal}
              label={`${visiblePayments.length} ${visiblePayments.length === 1 ? "payment" : "payments"}${filtersActive ? ` of ${payments.length}` : ""}`}
            />
          )
        }
      />
    </>
  );

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Finance" }, { label: "Branch payments", to: "/finance/branch-payments" }, { label: name }]}
        title={name}
        subtitle={branch?.location || "Income, expenses, refunds and student payments"}
        back="/finance/branch-payments"
        actions={
          <Button icon={<Download size={16} />} onClick={() => setExporting(true)} disabled={!payments.length}>
            Export payments
          </Button>
        }
      />

      {error && (
        <div className="card mb-4 border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          Couldn't load this branch: {errorText(error)}
        </div>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Users} label="Active students" money={false} value={toNumber(branch?.branch_total_students)} />
        <StatCard icon={Banknote} label="Income" value={branch?.branch_income} tone="text-emerald-700" />
        <StatCard icon={Receipt} label="Expenses" value={branch?.branch_total_expenses} tone="text-red-600" />
        <StatCard icon={Undo2} label="Refunds" value={branch?.branch_total_refunds} tone="text-red-600" />
      </div>

      <div className="card overflow-hidden">
        <Tabs
          activeKey={tab}
          onChange={(k) => setParam({ tab: k === "payments" ? "" : k })}
          tabBarStyle={{ margin: 0, paddingInline: 16 }}
          items={[
            { key: "payments", label: `Student payments (${payments.length})`, children: paymentsTab },
            {
              key: "expenses",
              label: `Expenses (${expenseRows.length})`,
              children: (
                <>
                  <ErrorStrip error={expenses.error} />
                  <Table
                    className="camp-table"
                    rowKey="id"
                    columns={expenseColumns}
                    dataSource={expenseRows}
                    loading={expenses.isFetching}
                    scroll={{ x: 640 }}
                    locale={{ emptyText: "No expenses for this branch" }}
                    pagination={PAGINATION}
                    summary={() =>
                      expenseRows.length > 0 && (
                        <TotalRow span={3} total={expenses.data?.total} label={`${expenseRows.length} expenses`} />
                      )
                    }
                  />
                </>
              ),
            },
            {
              key: "refunds",
              label: `Refunds (${refundRows.length})`,
              children: (
                <>
                  <ErrorStrip error={refunds.error} />
                  <Table
                    className="camp-table"
                    rowKey="id"
                    columns={refundColumns}
                    dataSource={refundRows}
                    loading={refunds.isFetching}
                    scroll={{ x: 640 }}
                    locale={{ emptyText: "No refunds for this branch" }}
                    pagination={PAGINATION}
                    summary={() =>
                      refundRows.length > 0 && (
                        <TotalRow span={3} tone="text-red-600" total={refunds.data?.total} label={`${refundRows.length} refunds`} />
                      )
                    }
                  />
                </>
              ),
            },
          ]}
        />
      </div>

      <ExportModal open={exporting} payments={payments} onClose={() => setExporting(false)} />
    </>
  );
}
