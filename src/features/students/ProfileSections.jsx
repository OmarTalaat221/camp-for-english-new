import { useEffect, useState } from "react";
import { App, Button, DatePicker, Dropdown, Form, InputNumber, Modal, Select, Table } from "antd";
import dayjs from "dayjs";
import { MoreVertical, Printer } from "lucide-react";
import { Pill } from "@/components/Badges";
import { dateOnly, dateShort, textDir } from "@/lib/format";
import { errorText } from "@/lib/http";
import { useLevels } from "@/features/common/lookups";
import { NOTE_TYPES } from "@/features/groupStudents/NotesDrawer";
import InstructionContent from "@/features/instructions/InstructionContent";
import {
  useDeletePayment,
  useEditLevelGroup,
  useGroupsForLevel,
  useRemoveSubscription,
  useStudentInstructions,
  useUpdatePaymentAmount,
  useUpdatePaymentDate,
} from "./api";

export const Section = ({ title, subtitle, actions, children }) => (
  <div className="card overflow-hidden">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
      <div>
        <h3 className="text-[15px] font-bold text-teal-900">{title}</h3>
        {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
      </div>
      {actions}
    </div>
    {children}
  </div>
);

const statusPill = (v) => (
  <Pill tone={String(v).toLowerCase() === "active" ? "green" : "red"}>{v || "-"}</Pill>
);

/* ------------------------------------------------------------------ *
 * Level scores (brief 06: readable headings instead of column names)
 * ------------------------------------------------------------------ */

export function LevelScores({ student }) {
  return (
    <Section title="Level scores" subtitle="Scores from each level's final test">
      <Table
        className="camp-table"
        rowKey={(r, i) => `${r.level_id}_${i}`}
        dataSource={student?.student_levels || []}
        pagination={false}
        scroll={{ x: 560 }}
        locale={{ emptyText: "No level scores yet" }}
        columns={[
          { title: "ID", dataIndex: "level_id", width: 70 },
          { title: "Level", dataIndex: "level_name" },
          { title: "Score", dataIndex: "score_value", render: (v) => (v ?? "") === "" ? "-" : <b>{v}</b> },
          { title: "Date completed", dataIndex: "date_solve", render: dateShort },
          { title: "Status", dataIndex: "level_status", render: statusPill },
        ]}
      />
    </Section>
  );
}

/* ------------------------------------------------------------------ *
 * Study history: one row per level/group subscription
 * ------------------------------------------------------------------ */

function EditLevelGroupModal({ studentId, ageType, subscription, onClose }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const levelId = Form.useWatch("level_id", form);
  const { data: levels = [] } = useLevels(!!subscription);
  const { data: groups = [], isFetching } = useGroupsForLevel(subscription ? levelId : null, ageType);
  const edit = useEditLevelGroup(studentId);

  // Opens on the current level and group, as the old modal did.
  useEffect(() => {
    if (!subscription) return;
    form.resetFields();
    const real = (v) => (v && String(v) !== "0" ? v : undefined);
    form.setFieldsValue({
      level_id: real(subscription.level_data?.level_id || subscription.level_id),
      group_id: real(subscription.group_data?.group_id || subscription.group_id),
    });
  }, [subscription, form]);

  const submit = async () => {
    const v = await form.validateFields();
    try {
      const res = await edit.mutateAsync({ subscriptionId: subscription.subscription_id, levelId: v.level_id, groupId: v.group_id });
      message.success(res?.message || "Level and group updated");
      onClose();
    } catch (err) {
      message.error(errorText(err));
    }
  };

  return (
    <Modal
      open={!!subscription}
      title="Change level & group"
      okText="Update"
      onOk={submit}
      confirmLoading={edit.isPending}
      onCancel={onClose}
      destroyOnClose
    >
      <div className="mb-4 mt-3 rounded-lg bg-surface p-3 text-sm">
        <p>
          <span className="text-muted">Now:</span> <b>{subscription?.level_data?.level_name || "-"}</b> in{" "}
          <b>{subscription?.group_data?.group_name || "-"}</b>
        </p>
      </div>
      <Form form={form} layout="vertical">
        <Form.Item name="level_id" label="New level" rules={[{ required: true, message: "Select a level" }]}>
          <Select
            showSearch
            optionFilterProp="label"
            placeholder="Select a level"
            onChange={() => form.setFieldValue("group_id", undefined)}
            options={levels.map((l) => ({ value: l.level_id, label: l.level_name }))}
          />
        </Form.Item>
        <Form.Item name="group_id" label="New group" rules={[{ required: true, message: "Select a group" }]}>
          <Select
            showSearch
            optionFilterProp="label"
            disabled={!levelId}
            loading={isFetching}
            placeholder={levelId ? "Select a group" : "Pick a level first"}
            notFoundContent={levelId ? "No groups on this level" : null}
            options={groups.map((g) => ({ value: g.group_id, label: g.group_name }))}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}

export function StudyHistory({ student, studentId }) {
  const { message, modal } = App.useApp();
  const remove = useRemoveSubscription(studentId);
  const [editing, setEditing] = useState(null);

  const confirmRemove = (s) =>
    modal.confirm({
      title: "Remove the student from this group?",
      content: `${s.group_data?.group_name || "Group"} · ${s.level_data?.level_name || "Level"}`,
      okText: "Remove from group",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await remove.mutateAsync(s.subscription_id);
          message.success(res?.message || "Removed from the group");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  return (
    <Section title="Study history" subtitle="Every level and group the student has been in">
      <Table
        className="camp-table"
        rowKey="subscription_id"
        dataSource={student?.student_subscriptions || []}
        pagination={false}
        scroll={{ x: 720 }}
        locale={{ emptyText: "Not in any group yet" }}
        columns={[
          {
            title: "Level",
            key: "level",
            render: (_, s) => (
              <div>
                <b className="capitalize text-ink">{s.level_data?.level_name || "-"}</b>
                {s.level_id ? <div className="text-xs text-muted">Level #{s.level_id}</div> : null}
              </div>
            ),
          },
          { title: "Group", key: "group", render: (_, s) => s.group_data?.group_name || "-" },
          { title: "Round", key: "round", render: (_, s) => s.group_data?.round_name || "-" },
          { title: "Joined", dataIndex: "created_at", render: dateShort },
          { title: "Status", dataIndex: "status", render: statusPill },
          {
            title: "",
            key: "actions",
            align: "right",
            render: (_, s) => (
              <Dropdown
                trigger={["click"]}
                menu={{
                  items: [
                    { key: "edit", label: "Change level & group" },
                    { key: "remove", label: "Remove from group", danger: true },
                  ],
                  onClick: ({ key }) => (key === "edit" ? setEditing(s) : confirmRemove(s)),
                }}
              >
                <Button type="text" size="small" icon={<MoreVertical size={16} />} aria-label="More" />
              </Dropdown>
            ),
          },
        ]}
      />
      <EditLevelGroupModal
        studentId={studentId}
        ageType={student?.age_type}
        subscription={editing}
        onClose={() => setEditing(null)}
      />
    </Section>
  );
}

/* ------------------------------------------------------------------ *
 * Payments
 * ------------------------------------------------------------------ */

const money = (v) => (Number(v) || 0).toLocaleString("en-US");

// Rewritten on purpose: the old receipt read keys the profile never returns
// (student_name, student.city, a student-level admin_data) and printed them
// blank. This prints everything the old one meant to: the invoice number and
// date, the admin who took the payment (name, email, role), the student's
// name and phone, the payment row (id, paid, package, status), the totals and
// the branch address. The students table has no city, so none is printed.
const printReceipt = (student, p) => {
  const w = window.open("", "_blank", "width=480,height=640");
  if (!w) return false;
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const by = p.admin_data || {};
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Receipt #${esc(p.payment_id)}</title>
<style>body{font-family:system-ui,sans-serif;color:#1d2433;padding:28px;max-width:420px;margin:auto}
h1{color:#0E4D49;font-size:20px;margin:0}.muted{color:#667085;font-size:12px}table{width:100%;border-collapse:collapse;margin:18px 0}
td{padding:7px 0;border-bottom:1px solid #eaecef;font-size:14px}td:last-child{text-align:right;font-weight:600}
.total{font-size:16px;color:#EB5E28}</style></head><body>
<img src="${location.origin}/camp_logo_wide.png" alt="Camp for English" style="height:44px"/><h1>Camp for English · Payment receipt</h1>
<p class="muted">Invoice #${esc(p.payment_id)} · ${esc(p.date)}</p>
<table><tr><td>Student</td><td>${esc(student?.name)} (#${esc(student?.student_id)})</td></tr>
<tr><td>Phone</td><td>${esc(student?.phone)}</td></tr>
<tr><td>Payment id</td><td>#${esc(p.payment_id)}</td></tr>
<tr><td>Paid</td><td class="total">${esc(money(p.payed))}</td></tr>
<tr><td>Package id</td><td>${esc(p.package_id)}</td></tr>
<tr><td>Status</td><td>${esc(p.status)}</td></tr>
<tr><td>Received by</td><td>${esc(by.name || "")}${by.email ? `<br/><span class="muted">${esc(by.email)}</span>` : ""}${by.type ? `<br/><span class="muted">${esc(by.type)}</span>` : ""}</td></tr>
<tr><td>Total cost</td><td>${esc(money(student?.student_total_payment))}</td></tr>
<tr><td>Paid so far</td><td>${esc(money(student?.student_payed))}</td></tr>
<tr><td>Remaining</td><td>${esc(money(student?.student_remaining_money))}</td></tr></table>
<p class="muted">${esc(student?.branch_name || "")}${student?.branch_location ? " · Branch address: " + esc(student.branch_location) : ""}</p>
<script>window.onload=()=>{window.print()}</script></body></html>`);
  w.document.close();
  return true;
};

function PaymentModal({ studentId, payment, kind, onClose }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const amount = useUpdatePaymentAmount(studentId);
  const date = useUpdatePaymentDate(studentId);

  useEffect(() => {
    if (!payment) return;
    form.resetFields();
    form.setFieldsValue({
      payed: payment.payed === "" || payment.payed == null || Number.isNaN(Number(payment.payed)) ? undefined : Number(payment.payed),
      date: payment.date && dayjs(payment.date).isValid() ? dayjs(payment.date) : null,
    });
  }, [payment, form]);

  const submit = async () => {
    const v = await form.validateFields();
    try {
      const res =
        kind === "amount"
          ? await amount.mutateAsync({ paymentId: payment.payment_id, paid: v.payed })
          : await date.mutateAsync({ paymentId: payment.payment_id, date: v.date.format("YYYY-MM-DD") });
      message.success(res?.message || "Payment updated");
      onClose();
    } catch (err) {
      message.error(errorText(err));
    }
  };

  return (
    <Modal
      open={!!payment}
      title={`${kind === "amount" ? "Edit amount" : "Change date"} · Payment #${payment?.payment_id}`}
      okText="Save"
      onOk={submit}
      confirmLoading={amount.isPending || date.isPending}
      onCancel={onClose}
      destroyOnClose
    >
      <Form form={form} layout="vertical" className="mt-4">
        {kind === "amount" ? (
          <Form.Item name="payed" label="Amount paid" rules={[{ required: true, message: "Enter the amount" }]}>
            <InputNumber min={0} className="w-full" />
          </Form.Item>
        ) : (
          <Form.Item name="date" label="Payment date" rules={[{ required: true, message: "Pick the date" }]}>
            <DatePicker className="w-full" />
          </Form.Item>
        )}
      </Form>
    </Modal>
  );
}

export function Payments({ student, studentId }) {
  const { message, modal } = App.useApp();
  const remove = useDeletePayment(studentId);
  const [editing, setEditing] = useState({ payment: null, kind: null });
  const payments = (student?.student_payments || []).filter((p) => p.status == "payment");

  const confirmDelete = (p) =>
    modal.confirm({
      title: `Delete payment #${p.payment_id}?`,
      content: "This can't be undone.",
      okText: "Delete payment",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await remove.mutateAsync(p.payment_id);
          message.success(res?.message || "Payment deleted");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: "Total cost", value: student?.student_total_payment, tone: "text-teal-900" },
          { label: "Paid", value: student?.student_payed, tone: "text-emerald-700" },
          { label: "Remaining", value: student?.student_remaining_money, tone: Number(student?.student_remaining_money) > 0 ? "text-red-600" : "text-emerald-700" },
        ].map((s) => (
          <div key={s.label} className="card px-5 py-4">
            <p className="text-xs font-medium text-muted">{s.label}</p>
            <p className={`mt-1 text-2xl font-bold tabular-nums ${s.tone}`}>{money(s.value)}</p>
          </div>
        ))}
      </div>
      <Section title="Payments">
        <Table
          className="camp-table"
          rowKey="payment_id"
          dataSource={payments}
          pagination={{ pageSize: 10, hideOnSinglePage: true, className: "!px-4" }}
          scroll={{ x: 560 }}
          locale={{ emptyText: "No payments yet" }}
          columns={[
            { title: "Receipt", dataIndex: "payment_id", render: (v) => `#${v}` },
            { title: "Paid", dataIndex: "payed", render: (v) => <b className="tabular-nums">{money(v)}</b> },
            { title: "Date", dataIndex: "date", render: dateShort },
            { title: "Received by", key: "by", render: (_, p) => p.admin_data?.name || "-" },
            {
              title: "",
              key: "actions",
              align: "right",
              render: (_, p) => (
                <div className="flex items-center justify-end gap-1">
                  <Button size="small" icon={<Printer size={14} />} onClick={() => printReceipt(student, p) || message.error("Allow pop-ups for this site to print the receipt")}>
                    Receipt
                  </Button>
                  <Dropdown
                    trigger={["click"]}
                    menu={{
                      items: [
                        { key: "amount", label: "Edit amount" },
                        { key: "date", label: "Change date" },
                        { type: "divider" },
                        { key: "delete", label: "Delete payment", danger: true },
                      ],
                      onClick: ({ key }) => (key === "delete" ? confirmDelete(p) : setEditing({ payment: p, kind: key })),
                    }}
                  >
                    <Button type="text" size="small" icon={<MoreVertical size={16} />} aria-label="More" />
                  </Dropdown>
                </div>
              ),
            },
          ]}
        />
      </Section>
      <PaymentModal
        studentId={studentId}
        payment={editing.payment}
        kind={editing.kind}
        onClose={() => setEditing({ payment: null, kind: null })}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Notes and absence
 * ------------------------------------------------------------------ */

export function NotesAndAbsence({ student, onAddNote }) {
  const typeOf = (v) => NOTE_TYPES.find((t) => t.value === String(v || "").toLowerCase()) || { label: v, tone: "slate" };
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Section
        title="Notes & exceptions"
        actions={
          <Button size="small" type="primary" ghost onClick={onAddNote}>
            Add note
          </Button>
        }
      >
        <Table
          className="camp-table"
          rowKey="exceptions_complains_id"
          dataSource={student?.student_notes || []}
          pagination={{ pageSize: 8, hideOnSinglePage: true, className: "!px-4" }}
          locale={{ emptyText: "Nothing recorded" }}
          columns={[
            { title: "Type", dataIndex: "Type", width: 110, render: (v) => <Pill tone={typeOf(v).tone}>{typeOf(v).label}</Pill> },
            { title: "Note", dataIndex: "Text", render: (v) => <span dir={textDir(v)} className="whitespace-pre-wrap">{v}</span> },
            { title: "By", dataIndex: "admin_name", width: 120 },
            { title: "Date", dataIndex: "Date", width: 120, render: dateShort },
          ]}
        />
      </Section>
      <Section title="Absence" subtitle={`${student?.student_absence?.length || 0} sessions missed`}>
        <Table
          className="camp-table"
          rowKey="absence_id"
          dataSource={student?.student_absence || []}
          pagination={{ pageSize: 8, hideOnSinglePage: true, className: "!px-4" }}
          locale={{ emptyText: "Never absent" }}
          columns={[
            { title: "Session", dataIndex: "session_name", render: (v) => v || "-" },
            { title: "Recorded by", dataIndex: "admin_name" },
          ]}
        />
      </Section>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Instructions sent to the student
 * ------------------------------------------------------------------ */

export function Instructions({ studentId }) {
  const { data, isLoading, error } = useStudentInstructions(studentId);
  const [open, setOpen] = useState(null);
  return (
    <Section
      title="Instructions"
      subtitle="What the student was sent, and whether they opened it"
      actions={
        data && (
          <div className="flex gap-2">
            <Pill tone="green">Read {data.read}</Pill>
            <Pill tone="red">Unread {data.unread}</Pill>
          </div>
        )
      }
    >
      {error && <div className="bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>}
      <Table
        className="camp-table"
        rowKey="id"
        loading={isLoading}
        dataSource={data?.list || []}
        pagination={{ pageSize: 10, hideOnSinglePage: true, className: "!px-4" }}
        scroll={{ x: 640 }}
        locale={{ emptyText: "No instructions sent yet" }}
        onRow={(r) => ({ onClick: () => setOpen(r), className: "cursor-pointer" })}
        columns={[
          { title: "Title", dataIndex: "title", render: (v) => <b className="text-ink">{v || "Untitled"}</b> },
          { title: "Type", dataIndex: "instruction_type", render: (v) => <span className="capitalize">{String(v || "text").replace("_", " ")}</span> },
          { title: "Group", dataIndex: "group_name", render: (v) => v || "-" },
          {
            title: "Read",
            key: "read",
            render: (_, r) =>
              Number(r.is_read) ? <Pill tone="green">Read {r.read_at ? dateOnly(r.read_at) : ""}</Pill> : <Pill tone="red">Unread</Pill>,
          },
        ]}
      />
      <Modal open={!!open} title={open?.title || "Instruction"} footer={null} onCancel={() => setOpen(null)} width={720}>
        {open && (
          <>
            <div className="mb-4 flex flex-wrap gap-2">
              <Pill tone="slate">{String(open.instruction_type || "text").replace("_", " ")}</Pill>
              {open.group_name && <Pill tone="teal">{open.group_name}</Pill>}
              {Number(open.is_read) ? <Pill tone="green">Read {open.read_at || ""}</Pill> : <Pill tone="red">Unread</Pill>}
            </div>
            <InstructionContent item={open} />
          </>
        )}
      </Modal>
    </Section>
  );
}
