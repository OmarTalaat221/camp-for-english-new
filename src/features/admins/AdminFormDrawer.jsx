import { useEffect } from "react";
import { Alert, App, Button, Checkbox, Drawer, Form, Input, Select } from "antd";
import { ShieldCheck } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { useBranches } from "@/features/common/lookups";
import { cn } from "@/lib/cn";
import { errorText } from "@/lib/http";
import {
  ACCESS_KEYS,
  ACCESS_SECTIONS,
  INSTRUCTOR_RECOMMENDED,
  TYPE_OPTIONS,
  joinAccess,
  parseAccess,
} from "./access";
import { useAddAdmin, useEditAdmin } from "./api";

/* The admin's sections as a checklist, grouped like the sidebar. Value is
   the list of access keys. Keys this screen doesn't know (written by hand or
   by an older version) are kept as they are and listed underneath. */
function AccessChecklist({ value = [], onChange }) {
  const set = new Set(value);
  const unknown = value.filter((k) => !ACCESS_KEYS.includes(k));

  const emit = (next) => onChange?.([...next]);
  const toggle = (key, on) => {
    const next = new Set(set);
    if (on) next.add(key);
    else next.delete(key);
    emit(next);
  };
  const toggleSection = (keys, on) => {
    const next = new Set(set);
    keys.forEach((k) => (on ? next.add(k) : next.delete(k)));
    emit(next);
  };

  return (
    <div className="flex flex-col gap-3">
      {ACCESS_SECTIONS.map((section) => {
        const keys = section.items.map((i) => i.key);
        const count = keys.filter((k) => set.has(k)).length;
        return (
          <div key={section.heading} className="rounded-xl border border-line">
            <div className="flex items-center justify-between gap-2 border-b border-line bg-surface px-3 py-2">
              <Checkbox
                checked={count === keys.length}
                indeterminate={count > 0 && count < keys.length}
                onChange={(e) => toggleSection(keys, e.target.checked)}
              >
                <span className="text-[13px] font-semibold text-teal-900">{section.heading}</span>
              </Checkbox>
              <span className="text-xs text-muted">
                {count} of {keys.length}
              </span>
            </div>
            <div className="grid gap-1 p-2 sm:grid-cols-2">
              {section.items.map((item) => (
                <label
                  key={item.key}
                  className={cn(
                    "flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 transition hover:bg-surface",
                    set.has(item.key) && "bg-brand-50 hover:bg-brand-50"
                  )}
                >
                  <Checkbox
                    className="mt-0.5"
                    checked={set.has(item.key)}
                    onChange={(e) => toggle(item.key, e.target.checked)}
                  />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium text-ink">{item.label}</span>
                    <span className="block text-xs text-muted">{item.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>
        );
      })}
      {unknown.length > 0 && (
        <p className="text-xs text-muted">
          Also kept as they are: {unknown.map((k) => <code key={k} className="mr-1 rounded bg-surface px-1">{k}</code>)}
        </p>
      )}
    </div>
  );
}

export default function AdminFormDrawer({ open, admin, onClose }) {
  const isEdit = !!admin;
  const { message } = App.useApp();
  const { adminId: myId } = useAuth();
  const [form] = Form.useForm();
  const type = Form.useWatch("type", form);
  const access = Form.useWatch("access", form) || [];
  const { data: branches = [] } = useBranches(open);
  const add = useAddAdmin();
  const edit = useEditAdmin();
  const isSuper = type === "super_admin";

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (admin) {
      form.setFieldsValue({
        name: admin.name,
        email: admin.email,
        password: admin.password,
        type: admin.type,
        branch_ids: (Array.isArray(admin.branch_ids) ? admin.branch_ids : []).map(Number),
        access: parseAccess(admin.access),
      });
    } else {
      form.setFieldsValue({ access: [] });
    }
  }, [open, admin, form]);

  const onTypeChange = (value) => {
    // A super admin sees everything; their access string is stored empty.
    if (value === "super_admin") form.setFieldValue("access", []);
  };

  const submit = async () => {
    const v = await form.validateFields();
    const values = {
      name: v.name.trim(),
      email: v.email.trim(),
      password: v.password,
      type: v.type,
      branch_ids: v.branch_ids,
      access: v.type === "super_admin" ? "" : joinAccess(v.access || []),
    };
    try {
      const res = isEdit
        ? await edit.mutateAsync({ ...values, admin_id: admin.admin_id })
        : await add.mutateAsync(values);
      message.success(res?.message || (isEdit ? "Admin updated" : "Admin added"));
      onClose();
    } catch (err) {
      message.error(errorText(err));
    }
  };

  const editingSelf = isEdit && String(admin.admin_id) === String(myId);
  const missingRecommended = INSTRUCTOR_RECOMMENDED.filter((k) => !access.includes(k));

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width={typeof window !== "undefined" ? Math.min(640, window.innerWidth) : 640}
      destroyOnClose
      title={
        <div>
          <div className="text-base font-bold text-teal-900">{isEdit ? `Edit ${admin?.name}` : "Add admin"}</div>
          <div className="text-xs font-normal text-muted">Account, branches and the sections they can open</div>
        </div>
      }
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} disabled={add.isPending || edit.isPending}>
            Cancel
          </Button>
          <Button type="primary" loading={add.isPending || edit.isPending} onClick={submit}>
            {isEdit ? "Save changes" : "Add admin"}
          </Button>
        </div>
      }
    >
      {editingSelf && (
        <Alert
          className="!mb-4"
          type="info"
          showIcon
          message="This is your own account"
          description="Changes to your type, branches or sections take effect the next time you sign in."
        />
      )}
      <Form form={form} layout="vertical" requiredMark="optional" autoComplete="off">
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Form.Item
            name="name"
            label="Name"
            rules={[
              { required: true, whitespace: true, message: "Please enter the admin's name." },
              { min: 2, message: "The name needs at least 2 characters." },
            ]}
          >
            <Input placeholder="Full name" />
          </Form.Item>
          <Form.Item
            name="email"
            label="Email"
            rules={[
              { required: true, message: "Please enter an email address." },
              { type: "email", message: "That doesn't look like an email address." },
            ]}
          >
            <Input placeholder="name@example.com" />
          </Form.Item>
          <Form.Item name="password" label="Password" rules={[{ required: true, message: "Please enter a password." }]}>
            <Input.Password placeholder="Password" autoComplete="new-password" />
          </Form.Item>
          <Form.Item name="type" label="Type" rules={[{ required: true, message: "Please choose the admin's type." }]}>
            <Select
              placeholder="Select type"
              onChange={onTypeChange}
              options={TYPE_OPTIONS.map(({ value, label }) => ({ value, label }))}
            />
          </Form.Item>
        </div>

        <Form.Item
          name="branch_ids"
          label="Branches"
          rules={[{ required: true, message: "Please choose at least one branch." }]}
        >
          <Select
            mode="multiple"
            showSearch
            optionFilterProp="label"
            placeholder="Select branches"
            options={branches.map((b) => ({ value: Number(b.branch_id), label: b.branch_name }))}
          />
        </Form.Item>

        {isSuper ? (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
            <ShieldCheck size={17} /> A super admin has full access to every section.
          </div>
        ) : (
          <>
            {type && type.toLowerCase() === "instructor" && missingRecommended.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-50 px-3 py-2 text-[13px] text-brand-700">
                <span>Instructors usually get Absence, Groups and Students.</span>
                <Button
                  size="small"
                  onClick={() => form.setFieldValue("access", [...new Set([...access, ...INSTRUCTOR_RECOMMENDED])])}
                >
                  Add these
                </Button>
              </div>
            )}
            <Form.Item
              name="access"
              label="Sections they can open"
              rules={[
                {
                  validator: (_, value) =>
                    Array.isArray(value) && value.length > 0
                      ? Promise.resolve()
                      : Promise.reject(new Error("Please tick at least one section.")),
                },
              ]}
            >
              <AccessChecklist />
            </Form.Item>
          </>
        )}
      </Form>
    </Drawer>
  );
}
