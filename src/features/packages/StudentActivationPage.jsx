import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { App, Button, Form, Input, Modal, Select, Table } from "antd";
import { Search } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { StudentAvatar } from "@/components/StudentAvatar";
import { isUnassigned } from "@/components/Badges";
import { useLevels } from "@/features/common/lookups";
import { useGroupOptions } from "@/features/groups/api";
import { errorText } from "@/lib/http";
import { useActivationStudents, useAddStudentSubscription } from "./api";

/* ------------------------------------------------------------------ *
 * Add a level subscription for a student
 * ------------------------------------------------------------------ */

function AddSubscriptionModal({ student, onClose }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const add = useAddStudentSubscription();
  const { data: levels = [] } = useLevels(!!student);
  const { data: groups = [], isFetching: groupsLoading } = useGroupOptions();

  useEffect(() => {
    if (student) form.resetFields();
  }, [student, form]);

  const submit = async () => {
    const v = await form.validateFields();
    try {
      const res = await add.mutateAsync({ student, levelId: v.level_id, groupId: v.group_id });
      message.success(res?.message || "Subscription added");
      onClose();
    } catch (err) {
      message.error(errorText(err));
    }
  };

  const groupLabel = (g) =>
    [g.group_name, isUnassigned(g.branch_name) ? "" : g.branch_name].filter(Boolean).join(" · ");

  return (
    <Modal
      open={!!student}
      title="Add student subscription"
      okText="Add subscription"
      onOk={submit}
      confirmLoading={add.isPending}
      onCancel={onClose}
      destroyOnClose
    >
      <div className="mb-4 mt-3 rounded-lg bg-surface p-3 text-sm">
        <b className="text-ink">{student?.student_name || `Student #${student?.student_id}`}</b>
        {student?.email && <span className="text-muted"> · {student.email}</span>}
      </div>
      <Form form={form} layout="vertical">
        <Form.Item name="level_id" label="Level" rules={[{ required: true, message: "Select the level to activate." }]}>
          <Select
            showSearch
            optionFilterProp="label"
            placeholder="Select a level"
            options={levels.map((l) => ({ value: l.level_id, label: l.level_name }))}
          />
        </Form.Item>
        <Form.Item name="group_id" label="Group" rules={[{ required: true, message: "Select the group the student joins." }]}>
          <Select
            showSearch
            optionFilterProp="label"
            loading={groupsLoading}
            placeholder="Select a group"
            options={groups.map((g) => ({ value: g.group_id, label: groupLabel(g) }))}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * Page
 * ------------------------------------------------------------------ */

export default function StudentActivationPage() {
  const { data: students = [], isFetching, error } = useActivationStudents();
  const [search, setSearch] = useState("");
  const [branch, setBranch] = useState("");
  const [adding, setAdding] = useState(null);

  const branchOptions = useMemo(
    () => [...new Set(students.map((s) => s.branch_name).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [students]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter(
      (s) =>
        (!branch || s.branch_name === branch) &&
        (!q || [s.student_id, s.subscription_id, s.student_name, s.email, s.phone].join(" ").toLowerCase().includes(q))
    );
  }, [students, search, branch]);
  const filtered = !!(search.trim() || branch);

  const columns = [
    {
      title: "Student",
      key: "student",
      render: (_, s) => (
        <div className="flex min-w-48 items-center gap-2.5">
          <StudentAvatar name={s.student_name} image={s.image} id={s.student_id} size={32} />
          <div className="min-w-0">
            <Link to={`/students/${s.student_id}`} className="block truncate font-semibold text-ink hover:text-brand-600">
              {s.student_name || `Student #${s.student_id}`}
            </Link>
            {s.email ? (
              <a href={`mailto:${s.email}`} className="block truncate text-xs text-muted hover:text-brand-600">
                {s.email}
              </a>
            ) : (
              <span className="text-xs text-muted">#{s.student_id}</span>
            )}
          </div>
        </div>
      ),
    },
    { title: "Phone", dataIndex: "phone", render: (v) => <span className="tabular-nums">{v || "-"}</span> },
    { title: "Branch", dataIndex: "branch_name", render: (v) => <span className="whitespace-nowrap">{v || "-"}</span> },
    { title: "Subscription", dataIndex: "subscription_id", render: (v) => <span className="tabular-nums text-muted">#{v}</span> },
    {
      title: "Remaining",
      dataIndex: "remaining_sub_count",
      align: "center",
      render: (v) => (v === null || v === undefined || v === "" ? <span className="text-muted">—</span> : <b className="tabular-nums">{v}</b>),
    },
    {
      title: "",
      key: "actions",
      align: "right",
      render: (_, s) => (
        <Button size="small" type="primary" ghost onClick={() => setAdding(s)}>
          Add subscription
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Finance" }, { label: "Packages", to: "/packages" }, { label: "Student activation" }]}
        title="Student activation"
        subtitle="Students with a subscription, ready to be put on their next level"
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Input
            allowClear
            className="w-full sm:!w-72"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search name, email, phone or ID"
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
          rowKey={(s) => `${s.student_id}_${s.subscription_id}`}
          columns={columns}
          dataSource={visible}
          loading={isFetching}
          scroll={{ x: 860 }}
          locale={{ emptyText: filtered ? "No students match these filters" : "No students to activate" }}
          pagination={{
            pageSize: 20,
            showSizeChanger: true,
            pageSizeOptions: [20, 50, 100],
            hideOnSinglePage: true,
            showTotal: (t) => `${t} students`,
            className: "!px-4",
          }}
        />
      </div>

      <AddSubscriptionModal student={adding} onClose={() => setAdding(null)} />
    </>
  );
}
