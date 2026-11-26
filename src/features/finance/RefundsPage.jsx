import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { App, Button, DatePicker, Dropdown, Form, Input, InputNumber, Modal, Select, Table } from "antd";
import dayjs from "dayjs";
import { MoreVertical, Plus, Search } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { useBranches } from "@/features/common/lookups";
import { dateShort, textDir } from "@/lib/format";
import { errorText } from "@/lib/http";
import { useBranchStudents, useDeleteRefund, useFinanceSummary, useRefunds, useSaveRefund } from "./api";
import { DATE_FORMAT, FinanceRangeFilter, useFinanceFilter } from "./FinanceFilters";
import FinanceSummary from "./FinanceSummary";
import { Money, toNumber } from "./money";

const toDate = (v) => (v && !String(v).startsWith("0000") && dayjs(v).isValid() ? dayjs(v) : null);

/* ------------------------------------------------------------------ *
 * Add / edit refund
 * ------------------------------------------------------------------ */

// Adding picks the branch first, then one of that branch's students. The edit
// endpoint only saves title, description, amount and date, so editing shows
// the branch and student as read-only instead of a picker that saves nothing.
function RefundFormModal({ open, refund, branches, branchName, onClose }) {
  const isEdit = !!refund;
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const save = useSaveRefund();
  const branchId = Form.useWatch("branch_id", form);
  const { data: students = [], isFetching: studentsLoading } = useBranchStudents(open && !isEdit ? branchId : null);

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (refund) {
      form.setFieldsValue({
        refunds_title: refund.refunds_title,
        refunds_description: refund.refunds_description,
        refunds_price: toNumber(refund.refunds_price) || undefined,
        refunds_date: toDate(refund.refunds_date),
      });
    }
  }, [open, refund, form]);

  const submit = async () => {
    const v = await form.validateFields();
    const values = {
      refunds_title: v.refunds_title.trim(),
      refunds_description: v.refunds_description.trim(),
      refunds_price: v.refunds_price,
      refunds_date: v.refunds_date.format(DATE_FORMAT),
    };
    if (!isEdit) {
      values.branch_id = v.branch_id;
      values.student_id = v.student_id ?? null;
    }
    try {
      const res = await save.mutateAsync({ id: refund?.id, values });
      message.success(res?.message || (isEdit ? "Refund updated" : "Refund added"));
      onClose();
    } catch (err) {
      message.error(errorText(err));
    }
  };

  return (
    <Modal
      open={open}
      title={isEdit ? `Edit refund${refund?.student_data?.name ? ` · ${refund.student_data.name}` : ""}` : "Add refund"}
      okText={isEdit ? "Save changes" : "Add refund"}
      onOk={submit}
      confirmLoading={save.isPending}
      onCancel={onClose}
      width={560}
      destroyOnClose
    >
      <Form form={form} layout="vertical" className="mt-4">
        {isEdit ? (
          <div className="mb-4 grid gap-1 rounded-lg bg-surface p-3 text-sm">
            <p>
              <span className="text-muted">Branch:</span> <b>{branchName[String(refund.branch_id)] || "-"}</b>
            </p>
            <p>
              <span className="text-muted">Student:</span> <b>{refund.student_data?.name || "-"}</b>
            </p>
          </div>
        ) : (
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Form.Item name="branch_id" label="Branch" rules={[{ required: true, message: "Pick the branch first." }]}>
              <Select
                showSearch
                optionFilterProp="label"
                placeholder="Select a branch"
                onChange={() => form.setFieldValue("student_id", undefined)}
                options={branches.map((b) => ({ value: String(b.branch_id), label: b.branch_name }))}
              />
            </Form.Item>
            <Form.Item name="student_id" label="Student">
              <Select
                showSearch
                allowClear
                optionFilterProp="label"
                disabled={!branchId}
                loading={studentsLoading}
                placeholder={branchId ? "Select a student" : "Pick a branch first"}
                notFoundContent={studentsLoading ? "Loading students..." : "No students in this branch"}
                options={students.map((s) => ({ value: s.student_id, label: s.name || `#${s.student_id}` }))}
              />
            </Form.Item>
          </div>
        )}
        <Form.Item
          name="refunds_title"
          label="Title"
          rules={[{ required: true, whitespace: true, message: "Enter a title for the refund." }]}
        >
          <Input placeholder="e.g. Course cancelled" />
        </Form.Item>
        <Form.Item
          name="refunds_description"
          label="Description"
          rules={[{ required: true, whitespace: true, message: "Say why the money was refunded." }]}
        >
          <Input.TextArea autoSize={{ minRows: 2, maxRows: 5 }} />
        </Form.Item>
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Form.Item
            name="refunds_price"
            label="Amount (EGP)"
            rules={[
              { required: true, message: "Enter the amount refunded." },
              { type: "number", min: 0.01, message: "The amount must be more than zero." },
            ]}
          >
            <InputNumber className="!w-full" min={0} controls={false} />
          </Form.Item>
          <Form.Item name="refunds_date" label="Date" rules={[{ required: true, message: "Pick the date of the refund." }]}>
            <DatePicker className="w-full" format={DATE_FORMAT} />
          </Form.Item>
        </div>
      </Form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * Page
 * ------------------------------------------------------------------ */

export default function RefundsPage() {
  const { message, modal } = App.useApp();
  const filterState = useFinanceFilter();
  const { filter } = filterState;
  const list = useRefunds(filter);
  const summary = useFinanceSummary(filter);
  const { data: branches = [] } = useBranches();
  const remove = useDeleteRefund();
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState({ open: false, refund: null });

  const branchName = useMemo(
    () => Object.fromEntries(branches.map((b) => [String(b.branch_id), b.branch_name])),
    [branches]
  );

  const all = list.data?.rows || [];
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter((r) =>
      [r.student_data?.name, r.refunds_title, r.refunds_description, r.student_id, r.id].join(" ").toLowerCase().includes(q)
    );
  }, [all, search]);
  // The server's own total for the period; a search narrows it on screen.
  const shownTotal = search.trim() ? visible.reduce((s, r) => s + toNumber(r.refunds_price), 0) : list.data?.total || 0;

  const confirmDelete = (r) =>
    modal.confirm({
      title: `Delete "${r.refunds_title}"?`,
      content: "The refund is removed from the branch's records. This can't be undone.",
      okText: "Delete refund",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await remove.mutateAsync(r.id);
          message.success(res?.message || "Refund deleted");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  const columns = [
    {
      title: "Student",
      key: "student",
      render: (_, r) =>
        r.student_data?.name ? (
          <div className="min-w-36">
            <Link to={`/students/${r.student_id}`} className="font-semibold text-ink hover:text-brand-600">
              {r.student_data.name}
            </Link>
            <div className="mt-0.5 text-xs text-muted">
              #{r.student_id} · paid <Money value={r.student_data.total_paid} currency={false} />
            </div>
          </div>
        ) : (
          <span className="text-muted">No student</span>
        ),
    },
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
      title: "Branch",
      dataIndex: "branch_id",
      render: (v) => <span className="whitespace-nowrap">{branchName[String(v)] || "-"}</span>,
    },
    { title: "Date", dataIndex: "refunds_date", render: (v) => <span className="whitespace-nowrap">{dateShort(v)}</span> },
    {
      title: "Amount",
      dataIndex: "refunds_price",
      align: "right",
      render: (v) => <Money value={v} className="font-semibold text-red-600" />,
    },
    {
      title: "",
      key: "actions",
      align: "right",
      width: 120,
      render: (_, r) => (
        <div className="flex items-center justify-end gap-1">
          <Button size="small" onClick={() => setDialog({ open: true, refund: r })}>
            Edit
          </Button>
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [{ key: "delete", label: "Delete refund", danger: true }],
              onClick: () => confirmDelete(r),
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
        crumbs={[{ label: "Finance" }, { label: "Refunds" }]}
        title="Refunds"
        subtitle="Money paid back to students, by period"
        actions={
          <Button type="primary" icon={<Plus size={16} />} onClick={() => setDialog({ open: true, refund: null })}>
            Add refund
          </Button>
        }
      />

      <FinanceSummary query={summary} highlight="refunds" />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Input
            allowClear
            className="w-full sm:!w-64"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search student or refund"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="hidden flex-1 lg:block" />
          <FinanceRangeFilter state={filterState} branches={branches} loading={list.isFetching} />
        </div>

        {list.error && (
          <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(list.error)}</div>
        )}

        <Table
          className="camp-table"
          rowKey="id"
          columns={columns}
          dataSource={visible}
          loading={list.isFetching}
          scroll={{ x: 900 }}
          locale={{ emptyText: search || filterState.isFiltered ? "No refunds match these filters" : "No refunds yet" }}
          pagination={{
            pageSize: 20,
            showSizeChanger: true,
            pageSizeOptions: [20, 50, 100],
            hideOnSinglePage: true,
            className: "!px-4",
          }}
          summary={() =>
            visible.length > 0 && (
              <Table.Summary fixed>
                <Table.Summary.Row>
                  <Table.Summary.Cell index={0} colSpan={4}>
                    <span className="text-xs font-semibold text-muted">
                      {search.trim() ? `${visible.length} of ${all.length}` : visible.length}{" "}
                      {all.length === 1 ? "refund" : "refunds"}
                    </span>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={4} align="right">
                    <Money value={shownTotal} className="font-bold text-red-600" />
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={5} />
                </Table.Summary.Row>
              </Table.Summary>
            )
          }
        />
      </div>

      <RefundFormModal
        open={dialog.open}
        refund={dialog.refund}
        branches={branches}
        branchName={branchName}
        onClose={() => setDialog({ open: false, refund: null })}
      />
    </>
  );
}
