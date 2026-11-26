import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { App, Button, Dropdown, Form, Input, Modal, Table } from "antd";
import { GraduationCap, MapPin, MoreVertical, Phone, Plus, Route, Search } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { useBranches } from "@/features/common/lookups";
import { errorText } from "@/lib/http";
import { useAddBranch, useDeleteBranch, useEditBranch } from "./api";

const clean = (v) => String(v ?? "").trim();

function BranchFormModal({ open, branch, onClose }) {
  const isEdit = !!branch;
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const add = useAddBranch();
  const edit = useEditBranch();

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (branch) {
      form.setFieldsValue({ branch_name: branch.branch_name, location: branch.location, phone: branch.phone });
    }
  }, [open, branch, form]);

  const submit = async () => {
    const v = await form.validateFields();
    const values = { branch_name: clean(v.branch_name), location: clean(v.location), phone: clean(v.phone) };
    try {
      if (isEdit) {
        // edit_branch.php reports "An error occurred" when no row changed,
        // so an untouched form is closed here instead of sent.
        const unchanged =
          values.branch_name === clean(branch.branch_name) &&
          values.location === clean(branch.location) &&
          values.phone === clean(branch.phone);
        if (unchanged) {
          message.info("Nothing changed.");
          onClose();
          return;
        }
        const res = await edit.mutateAsync({ branch_id: branch.branch_id, ...values });
        message.success(res?.message || "Branch updated");
      } else {
        const res = await add.mutateAsync(values);
        message.success(res?.message || "Branch added");
      }
      onClose();
    } catch (err) {
      message.error(errorText(err));
    }
  };

  return (
    <Modal
      open={open}
      title={isEdit ? `Edit ${branch?.branch_name}` : "Add branch"}
      okText={isEdit ? "Save changes" : "Add branch"}
      onOk={submit}
      confirmLoading={add.isPending || edit.isPending}
      onCancel={onClose}
      width={480}
      destroyOnClose
    >
      <Form form={form} layout="vertical" requiredMark="optional" className="mt-4">
        <Form.Item
          name="branch_name"
          label="Branch name"
          rules={[{ required: true, whitespace: true, message: "Please enter the branch's name." }]}
        >
          <Input placeholder="e.g. Nasr City" autoFocus />
        </Form.Item>
        <Form.Item name="location" label="Location">
          <Input placeholder="Address or area" />
        </Form.Item>
        <Form.Item name="phone" label="Phone">
          <Input placeholder="e.g. 01012345678" inputMode="tel" />
        </Form.Item>
      </Form>
    </Modal>
  );
}

export default function BranchesPage() {
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  const { data: branches = [], isFetching, error } = useBranches();
  const remove = useDeleteBranch();
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({ open: false, branch: null });

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return branches;
    return branches.filter((b) =>
      `${b.branch_name} ${b.location || ""} ${b.phone || ""} ${b.branch_id}`.toLowerCase().includes(q)
    );
  }, [branches, search]);

  const confirmDelete = (branch) =>
    modal.confirm({
      title: `Delete ${branch.branch_name}?`,
      content: "The branch is removed. Its rounds, groups and students keep pointing at it. This can't be undone.",
      okText: "Delete branch",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await remove.mutateAsync(branch.branch_id);
          message.success(res?.message || "Branch deleted");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  const menuItems = [
    { key: "students", label: "Branch students", icon: <GraduationCap size={15} /> },
    { key: "edit", label: "Edit branch" },
    { type: "divider" },
    { key: "delete", label: "Delete branch", danger: true },
  ];

  const onMenu = (branch, key) =>
    ({
      students: () => navigate(`/branches/${branch.branch_id}/students`),
      edit: () => setForm({ open: true, branch }),
      delete: () => confirmDelete(branch),
    })[key]?.();

  const columns = [
    {
      title: "Branch",
      key: "branch",
      render: (_, b) => (
        <div className="min-w-40">
          <div className="font-semibold text-ink">{b.branch_name}</div>
          <div className="mt-0.5 text-xs text-muted">#{b.branch_id}</div>
        </div>
      ),
    },
    {
      title: "Location",
      dataIndex: "location",
      render: (v) =>
        clean(v) ? (
          <span className="inline-flex items-center gap-1.5 text-ink">
            <MapPin size={14} className="shrink-0 text-muted" /> {v}
          </span>
        ) : (
          <span className="text-muted">-</span>
        ),
    },
    {
      title: "Phone",
      dataIndex: "phone",
      render: (v) =>
        clean(v) ? (
          <a href={`tel:${clean(v)}`} className="inline-flex items-center gap-1.5 whitespace-nowrap text-ink">
            <Phone size={14} className="text-muted" /> {v}
          </a>
        ) : (
          <span className="text-muted">-</span>
        ),
    },
    {
      title: "Actions",
      key: "actions",
      width: 200,
      render: (_, b) => (
        <div className="flex items-center gap-1.5">
          <Button size="small" icon={<Route size={14} />} onClick={() => navigate(`/branches/${b.branch_id}/rounds`)}>
            Rounds
          </Button>
          <Dropdown trigger={["click"]} menu={{ items: menuItems, onClick: ({ key }) => onMenu(b, key) }}>
            <Button size="small" icon={<MoreVertical size={15} />} aria-label="More actions" />
          </Dropdown>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Branches"
        subtitle={`${branches.length} ${branches.length === 1 ? "branch" : "branches"}`}
        actions={
          <Button type="primary" icon={<Plus size={16} />} onClick={() => setForm({ open: true, branch: null })}>
            Add branch
          </Button>
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Input
            allowClear
            className="w-full sm:!w-72"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search by name, location or phone"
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
          scroll={{ x: 720 }}
          locale={{ emptyText: search ? "No branches match this search" : "No branches yet" }}
          pagination={{ pageSize: 20, hideOnSinglePage: true, className: "!px-4" }}
        />
      </div>

      <BranchFormModal open={form.open} branch={form.branch} onClose={() => setForm({ open: false, branch: null })} />
    </>
  );
}
