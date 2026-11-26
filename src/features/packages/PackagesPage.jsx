import { useEffect, useMemo, useState } from "react";
import { App, Button, Dropdown, Form, Input, InputNumber, Modal, Select, Table } from "antd";
import { Layers, MoreVertical, Package, Plus, Search, UserCheck } from "lucide-react";
import { Link } from "react-router-dom";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { errorText } from "@/lib/http";
import { Money, toNumber } from "@/features/finance/money";
import { useDeletePackage, usePackages, useSavePackage } from "./api";

/* ------------------------------------------------------------------ *
 * Add / edit package
 * ------------------------------------------------------------------ */

function PackageFormModal({ open, pkg, onClose }) {
  const isEdit = !!pkg;
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const save = useSavePackage();

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (pkg) {
      form.setFieldsValue({
        title: pkg.title,
        price: pkg.price === "" || pkg.price == null ? undefined : toNumber(pkg.price),
        num_of_levels: pkg.num_of_levels === "" || pkg.num_of_levels == null ? undefined : toNumber(pkg.num_of_levels),
      });
    }
  }, [open, pkg, form]);

  const submit = async () => {
    const v = await form.validateFields();
    const values = { title: v.title.trim(), num_of_levels: v.num_of_levels, price: v.price };
    // The edit endpoint answers "error" when no row changed, so saving an
    // untouched form would look like a failure.
    if (
      isEdit &&
      values.title === String(pkg.title ?? "") &&
      toNumber(values.price) === toNumber(pkg.price) &&
      toNumber(values.num_of_levels) === toNumber(pkg.num_of_levels)
    ) {
      message.info("Nothing changed.");
      onClose();
      return;
    }
    try {
      const res = await save.mutateAsync({ id: pkg?.package_id, values });
      message.success(res?.message || (isEdit ? "Package updated" : "Package added"));
      onClose();
    } catch (err) {
      message.error(errorText(err) || (isEdit ? "Couldn't edit the package." : "Couldn't add the package."));
    }
  };

  return (
    <Modal
      open={open}
      title={isEdit ? `Edit ${pkg?.title || "package"}` : "Add package"}
      okText={isEdit ? "Save changes" : "Add package"}
      onOk={submit}
      confirmLoading={save.isPending}
      onCancel={onClose}
      destroyOnClose
    >
      <Form form={form} layout="vertical" className="mt-4">
        <Form.Item
          name="title"
          label="Package title"
          rules={[{ required: true, whitespace: true, message: "Enter a title for the package." }]}
        >
          <Input placeholder="e.g. 3 levels offer" />
        </Form.Item>
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Form.Item name="price" label="Price (EGP)" rules={[{ required: true, message: "Enter the package price." }]}>
            <InputNumber className="!w-full" min={0} controls={false} />
          </Form.Item>
          <Form.Item
            name="num_of_levels"
            label="Number of levels"
            rules={[{ required: true, message: "Enter how many levels the package covers." }]}
          >
            <InputNumber className="!w-full" min={1} precision={0} />
          </Form.Item>
        </div>
      </Form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * Page
 * ------------------------------------------------------------------ */

export default function PackagesPage() {
  const { message, modal } = App.useApp();
  const { data: packages = [], isFetching, error } = usePackages();
  const remove = useDeletePackage();
  const [search, setSearch] = useState("");
  const [levels, setLevels] = useState("");
  const [dialog, setDialog] = useState({ open: false, pkg: null });

  const levelOptions = useMemo(
    () => [...new Set(packages.map((p) => String(p.num_of_levels ?? "")).filter(Boolean))].sort((a, b) => toNumber(a) - toNumber(b)),
    [packages]
  );

  // The old table searched Title and Number of levels; that is a search box
  // and a levels filter here.
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return packages.filter(
      (p) =>
        (!q || String(p.title || "").toLowerCase().includes(q)) &&
        (!levels || String(p.num_of_levels ?? "") === levels)
    );
  }, [packages, search, levels]);
  const filtered = !!(search.trim() || levels);

  const confirmDelete = (p) =>
    modal.confirm({
      title: `Delete ${p.title || "this package"}?`,
      content: "The package can no longer be picked for new subscriptions. This can't be undone.",
      okText: "Delete package",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await remove.mutateAsync(p.package_id);
          message.success(res?.message || "Package deleted");
        } catch (err) {
          message.error(errorText(err) || "Couldn't delete the package.");
        }
      },
    });

  const columns = [
    {
      title: "Package",
      key: "package",
      sorter: (a, b) => String(a.title || "").localeCompare(String(b.title || "")),
      render: (_, p) => (
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600">
            <Package size={17} />
          </span>
          <div className="min-w-0">
            <div className="font-semibold text-ink">{p.title || "-"}</div>
            <div className="mt-0.5 text-xs text-muted">#{p.package_id}</div>
          </div>
        </div>
      ),
    },
    {
      title: "Levels",
      dataIndex: "num_of_levels",
      sorter: (a, b) => toNumber(a.num_of_levels) - toNumber(b.num_of_levels),
      render: (v) => (
        <Pill tone="teal">
          <Layers size={11} /> {toNumber(v)} {toNumber(v) === 1 ? "level" : "levels"}
        </Pill>
      ),
    },
    {
      title: "Price",
      dataIndex: "price",
      align: "right",
      sorter: (a, b) => toNumber(a.price) - toNumber(b.price),
      render: (v) => <Money value={v} className="font-semibold text-ink" />,
    },
    {
      title: "",
      key: "actions",
      align: "right",
      width: 120,
      render: (_, p) => (
        <div className="flex items-center justify-end gap-1">
          <Button size="small" onClick={() => setDialog({ open: true, pkg: p })}>
            Edit
          </Button>
          <Dropdown
            trigger={["click"]}
            menu={{ items: [{ key: "delete", label: "Delete package", danger: true }], onClick: () => confirmDelete(p) }}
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
        crumbs={[{ label: "Finance" }, { label: "Packages" }]}
        title="Packages"
        subtitle={packages.length ? `${packages.length} subscription ${packages.length === 1 ? "package" : "packages"}` : "Subscription packages students can buy"}
        actions={
          <>
            <Link to="/packages/activation">
              <Button icon={<UserCheck size={16} />}>Student activation</Button>
            </Link>
            <Button type="primary" icon={<Plus size={16} />} onClick={() => setDialog({ open: true, pkg: null })}>
              Add package
            </Button>
          </>
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Input
            allowClear
            className="w-full sm:!w-64"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search packages"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="hidden flex-1 lg:block" />
          <Select
            allowClear
            className="min-w-36 flex-1 sm:flex-none"
            placeholder="Levels: any"
            value={levels || undefined}
            onChange={(v) => setLevels(v || "")}
            options={levelOptions.map((v) => ({ value: v, label: `Levels: ${v}` }))}
          />
          {filtered && (
            <Button
              type="text"
              onClick={() => {
                setSearch("");
                setLevels("");
              }}
            >
              Clear
            </Button>
          )}
        </div>

        {error && <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>}

        <Table
          className="camp-table"
          rowKey="package_id"
          columns={columns}
          dataSource={visible}
          loading={isFetching}
          scroll={{ x: 640 }}
          locale={{ emptyText: filtered ? "No packages match these filters" : "No packages yet" }}
          pagination={{ pageSize: 20, hideOnSinglePage: true, className: "!px-4" }}
        />
      </div>

      <PackageFormModal open={dialog.open} pkg={dialog.pkg} onClose={() => setDialog({ open: false, pkg: null })} />
    </>
  );
}
