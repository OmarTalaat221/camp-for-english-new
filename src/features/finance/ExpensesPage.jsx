import { useEffect, useMemo, useState } from "react";
import { App, Button, DatePicker, Dropdown, Form, Input, InputNumber, Modal, Select, Table } from "antd";
import dayjs from "dayjs";
import { MoreVertical, Plus, Search } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { useBranches } from "@/features/common/lookups";
import { dateShort, textDir } from "@/lib/format";
import { errorText } from "@/lib/http";
import { useDeleteExpense, useExpenses, useFinanceSummary, useSaveExpense } from "./api";
import { CategorySelect, categoryLabel } from "./categories";
import { DATE_FORMAT, FinanceRangeFilter, useFinanceFilter } from "./FinanceFilters";
import FinanceSummary from "./FinanceSummary";
import { Money, toNumber } from "./money";

const toDate = (v) => (v && !String(v).startsWith("0000") && dayjs(v).isValid() ? dayjs(v) : null);

/* ------------------------------------------------------------------ *
 * Add / edit expense
 * ------------------------------------------------------------------ */

function ExpenseFormModal({ open, expense, branches, knownCategories, onClose }) {
  const isEdit = !!expense;
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const save = useSaveExpense();

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (expense) {
      form.setFieldsValue({
        expenses_title: expense.expenses_title,
        expenses_description: expense.expenses_description,
        expenses_category: expense.expenses_category || undefined,
        expenses_price: toNumber(expense.expenses_price) || undefined,
        branch_id: expense.branch_id ? String(expense.branch_id) : undefined,
        expenses_date: toDate(expense.expenses_date),
      });
    }
  }, [open, expense, form]);

  const submit = async () => {
    const v = await form.validateFields();
    const values = {
      expenses_title: v.expenses_title.trim(),
      expenses_description: v.expenses_description.trim(),
      expenses_price: v.expenses_price,
      expenses_category: v.expenses_category,
      expenses_date: v.expenses_date.format(DATE_FORMAT),
      branch_id: v.branch_id,
    };
    try {
      const res = await save.mutateAsync({ id: expense?.id, values });
      message.success(res?.message || (isEdit ? "Expense updated" : "Expense added"));
      onClose();
    } catch (err) {
      message.error(errorText(err));
    }
  };

  return (
    <Modal
      open={open}
      title={isEdit ? "Edit expense" : "Add expense"}
      okText={isEdit ? "Save changes" : "Add expense"}
      onOk={submit}
      confirmLoading={save.isPending}
      onCancel={onClose}
      width={560}
      destroyOnClose
    >
      <Form form={form} layout="vertical" className="mt-4">
        <Form.Item
          name="expenses_title"
          label="Title"
          rules={[{ required: true, whitespace: true, message: "Enter a title for the expense." }]}
        >
          <Input placeholder="e.g. Office supplies" />
        </Form.Item>
        <Form.Item
          name="expenses_description"
          label="Description"
          rules={[{ required: true, whitespace: true, message: "Describe what the money was spent on." }]}
        >
          <Input.TextArea autoSize={{ minRows: 2, maxRows: 5 }} />
        </Form.Item>
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Form.Item
            name="expenses_category"
            label="Category"
            rules={[{ required: true, message: "Pick a category or type a new one." }]}
          >
            <CategorySelect known={knownCategories} />
          </Form.Item>
          <Form.Item
            name="expenses_price"
            label="Amount (EGP)"
            rules={[
              { required: true, message: "Enter the amount spent." },
              { type: "number", min: 0.01, message: "The amount must be more than zero." },
            ]}
          >
            <InputNumber className="!w-full" min={0} controls={false} />
          </Form.Item>
          <Form.Item name="branch_id" label="Branch" rules={[{ required: true, message: "Pick the branch that spent it." }]}>
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="Select a branch"
              options={branches.map((b) => ({ value: String(b.branch_id), label: b.branch_name }))}
            />
          </Form.Item>
          <Form.Item name="expenses_date" label="Date" rules={[{ required: true, message: "Pick the date of the expense." }]}>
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

export default function ExpensesPage() {
  const { message, modal } = App.useApp();
  const filterState = useFinanceFilter();
  const { filter } = filterState;
  const list = useExpenses(filter);
  const summary = useFinanceSummary(filter);
  const { data: branches = [] } = useBranches();
  const remove = useDeleteExpense();
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState({ open: false, expense: null });

  const branchName = useMemo(
    () => Object.fromEntries(branches.map((b) => [String(b.branch_id), b.branch_name])),
    [branches]
  );
  const knownCategories = useMemo(
    () => (summary.data?.by_category || []).map((c) => c.category),
    [summary.data]
  );

  const all = list.data?.rows || [];
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter((e) =>
      [e.expenses_title, e.expenses_description, e.expenses_category, categoryLabel(e.expenses_category), e.id]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [all, search]);
  // The server's own total for the period; a search narrows it on screen.
  const shownTotal = search.trim() ? visible.reduce((s, e) => s + toNumber(e.expenses_price), 0) : list.data?.total || 0;

  const confirmDelete = (e) =>
    modal.confirm({
      title: `Delete "${e.expenses_title}"?`,
      content: "The expense is removed from the branch's records. This can't be undone.",
      okText: "Delete expense",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await remove.mutateAsync(e.id);
          message.success(res?.message || "Expense deleted");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  const columns = [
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
    {
      title: "Category",
      dataIndex: "expenses_category",
      render: (v) => <Pill tone="slate">{categoryLabel(v)}</Pill>,
    },
    {
      title: "Branch",
      dataIndex: "branch_id",
      render: (v) => <span className="whitespace-nowrap">{branchName[String(v)] || "-"}</span>,
    },
    { title: "Date", dataIndex: "expenses_date", render: (v) => <span className="whitespace-nowrap">{dateShort(v)}</span> },
    {
      title: "Amount",
      dataIndex: "expenses_price",
      align: "right",
      render: (v) => <Money value={v} className="font-semibold text-ink" />,
    },
    {
      title: "",
      key: "actions",
      align: "right",
      width: 120,
      render: (_, e) => (
        <div className="flex items-center justify-end gap-1">
          <Button size="small" onClick={() => setDialog({ open: true, expense: e })}>
            Edit
          </Button>
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [{ key: "delete", label: "Delete expense", danger: true }],
              onClick: () => confirmDelete(e),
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
        crumbs={[{ label: "Finance" }, { label: "Expenses" }]}
        title="Expenses"
        subtitle="What each branch spent, by period"
        actions={
          <Button type="primary" icon={<Plus size={16} />} onClick={() => setDialog({ open: true, expense: null })}>
            Add expense
          </Button>
        }
      />

      <FinanceSummary query={summary} highlight="expenses" />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Input
            allowClear
            className="w-full sm:!w-64"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search expenses"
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
          scroll={{ x: 860 }}
          locale={{ emptyText: search || filterState.isFiltered ? "No expenses match these filters" : "No expenses yet" }}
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
                      {all.length === 1 ? "expense" : "expenses"}
                    </span>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={4} align="right">
                    <Money value={shownTotal} className="font-bold text-teal-900" />
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={5} />
                </Table.Summary.Row>
              </Table.Summary>
            )
          }
        />
      </div>

      <ExpenseFormModal
        open={dialog.open}
        expense={dialog.expense}
        branches={branches}
        knownCategories={knownCategories}
        onClose={() => setDialog({ open: false, expense: null })}
      />
    </>
  );
}
