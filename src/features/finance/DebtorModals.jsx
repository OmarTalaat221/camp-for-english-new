import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { App, Button, Empty, InputNumber, Modal, Skeleton, Table } from "antd";
import { ExternalLink, HandCoins } from "lucide-react";
import { dateShort } from "@/lib/format";
import { errorText } from "@/lib/http";
import { useAddPayment, useStudentMoney } from "./api";
import { Money, StatCard, formatMoney, toNumber } from "./money";

const QUICK_AMOUNTS = [100, 200, 500, 1000];

// What the student still owes. The figures from the student's own payment
// record win once they have loaded; the debtors row is the fallback while
// they load. (The old screen used `a || b`, so a balance of 0 after paying in
// full fell back to the stale row and still offered "Pay now".)
export const remainingOf = (money, debtor) =>
  money ? toNumber(money.student_remaining_money) : toNumber(debtor?.remaining_money);

/* ------------------------------------------------------------------ *
 * Add a payment
 * ------------------------------------------------------------------ */

export function PayModal({ debtor, remaining, onClose }) {
  const { message } = App.useApp();
  const pay = useAddPayment();
  const [amount, setAmount] = useState(null);

  useEffect(() => setAmount(null), [debtor]);

  const value = toNumber(amount);
  const tooMuch = value > remaining;
  const invalid = !amount || value <= 0 || tooMuch;

  const submit = async () => {
    if (!amount || value <= 0) return message.error("Enter a payment amount above zero.");
    if (tooMuch) return message.error("The payment can't be more than what the student still owes.");
    try {
      const res = await pay.mutateAsync({ studentId: debtor.student_id, amount: String(amount) });
      message.success(res?.message || "Payment added");
      onClose();
    } catch (err) {
      message.error(errorText(err));
    }
  };

  return (
    <Modal
      open={!!debtor}
      title={`Add payment · ${debtor?.name || ""}`}
      okText="Confirm payment"
      onOk={submit}
      okButtonProps={{ disabled: invalid }}
      confirmLoading={pay.isPending}
      cancelButtonProps={{ disabled: pay.isPending }}
      onCancel={onClose}
      width={500}
      destroyOnClose
    >
      <div className="mt-4 grid gap-1.5 rounded-lg bg-surface p-3 text-sm">
        <div className="flex justify-between gap-3">
          <span className="text-muted">Student</span>
          <b className="text-ink">{debtor?.name}</b>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-muted">Phone</span>
          <span className="tabular-nums">{debtor?.phone || "-"}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-muted">Still owes</span>
          <Money value={remaining} className="text-base font-bold text-amber-700" />
        </div>
      </div>

      <p className="mb-1.5 mt-4 text-sm font-semibold text-ink">Payment amount (EGP)</p>
      <InputNumber
        size="large"
        className="!w-full"
        min={0}
        max={remaining || undefined}
        controls={false}
        placeholder="Enter the amount received"
        value={amount}
        onChange={setAmount}
        status={tooMuch ? "error" : undefined}
        formatter={(v) => (v === undefined || v === null || v === "" ? "" : `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ","))}
        parser={(v) => (v ? v.replace(/,/g, "") : "")}
      />
      {tooMuch && <p className="mt-1 text-xs text-red-600">The amount can't be more than what the student owes.</p>}

      <p className="mb-1.5 mt-4 text-xs font-medium text-muted">Quick amounts</p>
      <div className="flex flex-wrap gap-2">
        {QUICK_AMOUNTS.map((a) => (
          <Button key={a} onClick={() => setAmount(a)} disabled={a > remaining}>
            <span className="tabular-nums">{formatMoney(a)}</span>
          </Button>
        ))}
        <Button type="dashed" onClick={() => setAmount(remaining || 0)}>
          Pay all
        </Button>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * A debtor's payments and balance
 * ------------------------------------------------------------------ */

export function DebtorDetailsModal({ debtor, onClose }) {
  const { data: money, isLoading, error } = useStudentMoney(debtor?.student_id);
  const [paying, setPaying] = useState(false);
  const remaining = remainingOf(money, debtor);
  const payments = money?.payment_data || [];

  useEffect(() => setPaying(false), [debtor]);

  return (
    <>
      <Modal
        open={!!debtor}
        title={`Details · ${debtor?.name || ""}`}
        onCancel={onClose}
        width={800}
        destroyOnClose
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button onClick={onClose}>Close</Button>
            {remaining > 0 && (
              <Button type="primary" icon={<HandCoins size={16} />} onClick={() => setPaying(true)}>
                Pay now
              </Button>
            )}
          </div>
        }
      >
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-1 rounded-lg bg-surface p-3 text-sm">
          <p>
            <span className="text-muted">Name:</span> <b className="text-ink">{debtor?.name}</b>
          </p>
          <p>
            <span className="text-muted">Phone:</span> <span className="tabular-nums">{debtor?.phone || "-"}</span>
          </p>
          <p>
            <span className="text-muted">Branch:</span> {debtor?.branch_name || "-"}
          </p>
          {debtor && (
            <Link
              to={`/students/${debtor.student_id}#payments`}
              className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              Open profile <ExternalLink size={12} />
            </Link>
          )}
        </div>

        {error && <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{errorText(error)}</div>}

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {isLoading ? (
            Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="card px-5 py-4">
                <Skeleton active paragraph={{ rows: 1 }} title={{ width: "50%" }} />
              </div>
            ))
          ) : (
            <>
              <StatCard label="Total cost" value={money?.student_total_payment || debtor?.total_payment || 0} />
              <StatCard label="Paid" value={money?.student_payed || 0} tone="text-emerald-700" />
              <StatCard label="Remaining" value={remaining} tone={remaining > 0 ? "text-amber-700" : "text-emerald-700"} />
            </>
          )}
        </div>

        <h3 className="mb-2 mt-5 text-[15px] font-bold text-teal-900">Payment history</h3>
        <div className="overflow-hidden rounded-lg border border-line">
          <Table
            className="camp-table"
            size="small"
            rowKey={(p, i) => p.payment_id ?? p.id ?? i}
            loading={isLoading}
            dataSource={payments}
            pagination={{ pageSize: 8, hideOnSinglePage: true, className: "!px-4" }}
            locale={{
              emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No payments recorded for this student" />,
            }}
            columns={[
              { title: "Paid", dataIndex: "payed", render: (v) => <Money value={v} className="font-semibold text-emerald-700" /> },
              { title: "Date", dataIndex: "date", render: dateShort },
            ]}
          />
        </div>
      </Modal>

      <PayModal debtor={paying ? debtor : null} remaining={remaining} onClose={() => setPaying(false)} />
    </>
  );
}
