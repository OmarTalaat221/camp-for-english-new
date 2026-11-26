import { useMemo, useState } from "react";
import { App, Button, Dropdown, Input, Select, Table, Tooltip } from "antd";
import { Eye, EyeOff, MoreVertical, Plus, Search } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { useAuth } from "@/features/auth/AuthContext";
import { useBranches } from "@/features/common/lookups";
import { errorText } from "@/lib/http";
import { ACCESS_LABEL, TYPE_OPTIONS, parseAccess, typeInfo } from "./access";
import { useAdmins, useDeleteAdmin } from "./api";
import AdminFormDrawer from "./AdminFormDrawer";
import AdminGroupsModal from "./AdminGroupsModal";

function Password({ value }) {
  const [shown, setShown] = useState(false);
  if (!value) return <span className="text-muted">-</span>;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className="font-mono text-[13px] text-ink">{shown ? value : "••••••••"}</span>
      <Button
        size="small"
        type="text"
        icon={shown ? <EyeOff size={14} /> : <Eye size={14} />}
        onClick={() => setShown((s) => !s)}
        aria-label={shown ? "Hide password" : "Show password"}
      />
    </span>
  );
}

function AccessSummary({ admin }) {
  if (String(admin.type).toLowerCase() === "super_admin") return <Pill tone="green">Full access</Pill>;
  const keys = parseAccess(admin.access);
  if (!keys.length) return <Pill tone="amber">No sections</Pill>;
  const labels = keys.map((k) => ACCESS_LABEL[k] || k);
  return (
    <Tooltip title={labels.join(", ")}>
      <div className="flex max-w-64 flex-wrap gap-1">
        {labels.slice(0, 3).map((l) => (
          <Pill key={l} tone="slate">
            {l}
          </Pill>
        ))}
        {labels.length > 3 && <Pill tone="slate">+{labels.length - 3}</Pill>}
      </div>
    </Tooltip>
  );
}

export default function AdminsPage() {
  const { message, modal } = App.useApp();
  const { adminId: myId } = useAuth();
  const { data: admins = [], isFetching, error } = useAdmins();
  const { data: branches = [] } = useBranches();
  const remove = useDeleteAdmin();

  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [branch, setBranch] = useState("");
  const [drawer, setDrawer] = useState({ open: false, admin: null });
  const [groupsFor, setGroupsFor] = useState(null);

  const branchName = (id) => branches.find((b) => String(b.branch_id) === String(id))?.branch_name || `#${id}`;

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return admins.filter((a) => {
      if (type && typeInfo(a.type).value !== type) return false;
      if (branch && !(a.branch_ids || []).some((id) => String(id) === String(branch))) return false;
      return !q || `${a.name} ${a.email} ${a.admin_id}`.toLowerCase().includes(q);
    });
  }, [admins, search, type, branch]);

  const confirmDelete = (a) =>
    modal.confirm({
      title: `Delete ${a.name}?`,
      content:
        String(a.admin_id) === String(myId)
          ? "This is your own account: you will not be able to sign in again. This can't be undone."
          : "They will no longer be able to sign in. This can't be undone.",
      okText: "Delete admin",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await remove.mutateAsync(a.admin_id);
          message.success(res?.message || "Admin deleted");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  const menuItems = [
    { key: "groups", label: "Group assignments" },
    { type: "divider" },
    { key: "delete", label: "Delete admin", danger: true },
  ];

  const onMenu = (a, key) =>
    ({
      groups: () => setGroupsFor(a),
      delete: () => confirmDelete(a),
    })[key]?.();

  const columns = [
    {
      title: "Admin",
      key: "admin",
      render: (_, a) => (
        <div className="min-w-48">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-ink">{a.name}</span>
            {String(a.admin_id) === String(myId) && <Pill tone="orange">You</Pill>}
          </div>
          <div className="mt-0.5 text-xs text-muted">
            {a.email} · #{a.admin_id}
          </div>
        </div>
      ),
    },
    {
      title: "Type",
      dataIndex: "type",
      width: 130,
      render: (v) => {
        const t = typeInfo(v);
        return <Pill tone={t.tone}>{t.label}</Pill>;
      },
    },
    {
      title: "Branches",
      dataIndex: "branch_ids",
      render: (ids) =>
        Array.isArray(ids) && ids.length ? (
          <div className="flex max-w-56 flex-wrap gap-1">
            {ids.map((id) => (
              <Pill key={id} tone="teal">
                {branchName(id)}
              </Pill>
            ))}
          </div>
        ) : (
          <span className="text-muted">-</span>
        ),
    },
    { title: "Sections", key: "access", render: (_, a) => <AccessSummary admin={a} /> },
    { title: "Password", dataIndex: "password", width: 150, render: (v) => <Password value={v} /> },
    {
      title: "Actions",
      key: "actions",
      width: 130,
      render: (_, a) => (
        <div className="flex items-center gap-1.5">
          <Button size="small" onClick={() => setDrawer({ open: true, admin: a })}>
            Edit
          </Button>
          <Dropdown trigger={["click"]} menu={{ items: menuItems, onClick: ({ key }) => onMenu(a, key) }}>
            <Button size="small" icon={<MoreVertical size={15} />} aria-label="More actions" />
          </Dropdown>
        </div>
      ),
    },
  ];

  const filtersActive = !!(search || type || branch);

  return (
    <>
      <PageHeader
        title="Admins"
        subtitle={`${admins.length} ${admins.length === 1 ? "admin" : "admins"}`}
        actions={
          <Button type="primary" icon={<Plus size={16} />} onClick={() => setDrawer({ open: true, admin: null })}>
            Add admin
          </Button>
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Input
            allowClear
            className="w-full sm:!w-64"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search by name or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select
            allowClear
            className="min-w-36 flex-1 sm:flex-none"
            placeholder="Type: all"
            value={type || undefined}
            onChange={(v) => setType(v || "")}
            options={TYPE_OPTIONS.map((t) => ({ value: t.value, label: `Type: ${t.label}` }))}
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            className="min-w-36 flex-1 sm:flex-none"
            placeholder="Branch: all"
            value={branch || undefined}
            onChange={(v) => setBranch(v || "")}
            options={branches.map((b) => ({ value: String(b.branch_id), label: `Branch: ${b.branch_name}` }))}
          />
          {filtersActive && (
            <Button
              type="text"
              onClick={() => {
                setSearch("");
                setType("");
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
          rowKey="admin_id"
          columns={columns}
          dataSource={visible}
          loading={isFetching}
          scroll={{ x: 1000 }}
          locale={{ emptyText: filtersActive ? "No admins match these filters" : "No admins yet" }}
          pagination={{ pageSize: 20, hideOnSinglePage: true, className: "!px-4" }}
        />
      </div>

      <AdminFormDrawer
        open={drawer.open}
        admin={drawer.admin}
        onClose={() => setDrawer({ open: false, admin: null })}
      />
      <AdminGroupsModal admin={groupsFor} onClose={() => setGroupsFor(null)} />
    </>
  );
}
