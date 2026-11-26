import { useEffect, useMemo, useState } from "react";
import { Alert, App, Button, Drawer, Form, Input, InputNumber, Modal, Segmented, Select, Skeleton, Upload } from "antd";
import { FileSpreadsheet } from "lucide-react";
import { Pill } from "@/components/Badges";
import { useAuth } from "@/features/auth/AuthContext";
import { isSuperAdmin } from "@/features/auth/roles";
import { useBranches } from "@/features/common/lookups";
import { useGroupsForLevel, useStudentProfile } from "@/features/students/api";
import { API_BASE_URL, errorText } from "@/lib/http";
import { textDir } from "@/lib/format";
import {
  hasLevelsLeft,
  useAddPayment,
  useAddStudent,
  useAddSubscription,
  useEditStudent,
  useImportStudents,
  usePackages,
  useStudentPackages,
  useTrackLevels,
  useUpdateStudentGroup,
} from "./api";

const AGE_TYPES = [
  { value: "adult", label: "Adult" },
  { value: "kids", label: "Kids" },
];

const digitsOnly = (e) => String(e?.target?.value ?? e ?? "").replace(/[^0-9]/g, "");

const phoneRules = (what, { min } = {}) => [
  { required: true, message: `Enter the ${what}.` },
  { pattern: /^[0-9]+$/, message: "Use numbers only." },
  ...(min ? [{ min, message: `The ${what} needs at least ${min} digits.` }] : []),
];

const money = (v) => `${Number(v || 0).toLocaleString()} EGP`;

const packageLabel = (p) =>
  [p.title, `${p.num_of_levels} ${Number(p.num_of_levels) === 1 ? "level" : "levels"}`, p.price ? money(p.price) : ""]
    .filter(Boolean)
    .join(" · ");

/* ------------------------------------------------------------------ *
 * Add student (long form, so a drawer)
 * ------------------------------------------------------------------ */

export function AddStudentDrawer({ open, onClose }) {
  const { message } = App.useApp();
  const { branchId } = useAuth();
  const [form] = Form.useForm();
  const add = useAddStudent();
  const { data: branches = [] } = useBranches(open);

  useEffect(() => {
    if (open) {
      form.resetFields();
      if (branchId) form.setFieldValue("branch_id", branchId);
    }
  }, [open, form, branchId]);

  const submit = async () => {
    const values = await form.validateFields();
    try {
      await add.mutateAsync({ ...values, name: values.name.trim(), email: values.email.trim(), age: String(values.age) });
      // The endpoint answers with the new student's row, not a sentence.
      message.success(`${values.name.trim()} was added`);
      onClose();
    } catch (err) {
      message.error(errorText(err));
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width={620}
      title="Add a student"
      destroyOnClose
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="primary" loading={add.isPending} onClick={submit}>
            Add student
          </Button>
        </div>
      }
    >
      <Form form={form} layout="vertical" requiredMark="optional">
        <Form.Item name="name" label="Full name" rules={[{ required: true, whitespace: true, message: "Enter the student's name." }]}>
          <Input placeholder="e.g. Mohamed Ahmed" dir="auto" />
        </Form.Item>
        <Form.Item
          name="email"
          label="Email"
          rules={[
            { required: true, message: "Enter an email address." },
            { type: "email", message: "This email address isn't valid." },
          ]}
        >
          <Input placeholder="name@example.com" />
        </Form.Item>
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Form.Item name="phone" label="Phone" rules={phoneRules("phone number")} getValueFromEvent={digitsOnly}>
            <Input maxLength={15} inputMode="numeric" placeholder="01xxxxxxxxx" />
          </Form.Item>
          <Form.Item
            name="parent_phone"
            label="Parent phone"
            rules={phoneRules("parent's phone number")}
            getValueFromEvent={digitsOnly}
          >
            <Input maxLength={15} inputMode="numeric" placeholder="01xxxxxxxxx" />
          </Form.Item>
        </div>
        <Form.Item name="password" label="Password" rules={[{ required: true, message: "Set a password for the app." }]}>
          <Input.Password placeholder="The student signs in to the app with this" />
        </Form.Item>
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Form.Item name="gender" label="Gender" rules={[{ required: true, message: "Choose the gender." }]}>
            <Select
              placeholder="Male or female"
              options={[
                { value: "male", label: "Male" },
                { value: "female", label: "Female" },
              ]}
            />
          </Form.Item>
          <Form.Item name="age" label="Age" rules={[{ required: true, message: "Enter the student's age." }]}>
            <InputNumber min={1} max={100} precision={0} className="w-full" placeholder="e.g. 12" />
          </Form.Item>
          <Form.Item name="age_type" label="Age type" rules={[{ required: true, message: "Choose kids or adult." }]}>
            <Select placeholder="Kids or adult" options={AGE_TYPES} />
          </Form.Item>
          <Form.Item name="app_used_for" label="Uses the app for" rules={[{ required: true, message: "Choose what the app is for." }]}>
            <Select
              placeholder="Study or work"
              options={[
                { value: "study", label: "Study" },
                { value: "work", label: "Work" },
              ]}
            />
          </Form.Item>
          <Form.Item
            name="type_of_learning"
            label="Learning"
            rules={[{ required: true, message: "Choose online or on site." }]}
          >
            <Select
              placeholder="Online or on site"
              // "remotly" is the value the backend stores.
              options={[
                { value: "remotly", label: "Online" },
                { value: "onsite", label: "On site" },
              ]}
            />
          </Form.Item>
          <Form.Item name="student_type" label="Student" rules={[{ required: true, message: "Choose new or returning." }]}>
            <Select
              placeholder="New or returning"
              options={[
                { value: "new", label: "New student" },
                { value: "old", label: "Returning student" },
              ]}
            />
          </Form.Item>
        </div>
        <Form.Item name="branch_id" label="Branch" rules={[{ required: true, message: "Choose a branch." }]}>
          <Select
            showSearch
            optionFilterProp="label"
            placeholder="Select a branch"
            options={branches.map((b) => ({ value: b.branch_id, label: b.branch_name }))}
          />
        </Form.Item>
      </Form>
    </Drawer>
  );
}

/* ------------------------------------------------------------------ *
 * Edit student
 * ------------------------------------------------------------------ */

export function EditStudentModal({ student, onClose }) {
  const { message } = App.useApp();
  const { admin } = useAuth();
  const [form] = Form.useForm();
  const edit = useEditStudent();
  const superAdmin = isSuperAdmin(admin);
  const { data: branches = [] } = useBranches(!!student && superAdmin);

  useEffect(() => {
    if (!student) return;
    form.resetFields();
    form.setFieldsValue({
      name: student.name,
      email: student.email,
      phone: student.phone,
      parent_phone: student.parent_phone,
      branch_id: student.branch_id,
      // The old form left this empty, so every save had to re-pick it.
      age_type: student.age_type ? String(student.age_type).toLowerCase() : undefined,
    });
  }, [student, form]);

  const submit = async () => {
    const values = await form.validateFields();
    try {
      const res = await edit.mutateAsync({
        student_id: student.student_id,
        // Only a super admin moves a student between branches.
        branch_id: superAdmin ? values.branch_id : student.branch_id,
        name: values.name.trim(),
        email: values.email.trim(),
        phone: values.phone,
        parent_phone: values.parent_phone,
        age_type: values.age_type,
      });
      message.success(res?.message || "Student updated");
      onClose();
    } catch (err) {
      const status = err?.payload?.status;
      if (status === "error_email") message.error("Another student already uses this email.");
      else if (status === "error_phone") message.error("Another student already uses this phone number.");
      else message.error(errorText(err));
    }
  };

  return (
    <Modal
      open={!!student}
      title={`Edit ${student?.name || "student"}`}
      okText="Save changes"
      onOk={submit}
      confirmLoading={edit.isPending}
      onCancel={onClose}
      destroyOnClose
    >
      <Form form={form} layout="vertical" requiredMark="optional" className="mt-4">
        <Form.Item name="name" label="Name" rules={[{ required: true, whitespace: true, message: "Enter the student's name." }]}>
          <Input dir="auto" />
        </Form.Item>
        <Form.Item
          name="email"
          label="Email"
          rules={[
            { required: true, message: "Enter an email address." },
            { type: "email", message: "This email address isn't valid." },
          ]}
        >
          <Input />
        </Form.Item>
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Form.Item name="phone" label="Phone" rules={phoneRules("phone number", { min: 10 })} getValueFromEvent={digitsOnly}>
            <Input maxLength={15} inputMode="numeric" />
          </Form.Item>
          <Form.Item
            name="parent_phone"
            label="Parent phone"
            rules={phoneRules("parent's phone number", { min: 10 })}
            getValueFromEvent={digitsOnly}
          >
            <Input maxLength={15} inputMode="numeric" />
          </Form.Item>
        </div>
        <Form.Item name="age_type" label="Age type" rules={[{ required: true, message: "Choose kids or adult." }]}>
          <Select placeholder="Kids or adult" options={AGE_TYPES} />
        </Form.Item>
        {superAdmin && (
          <Form.Item name="branch_id" label="Branch" rules={[{ required: true, message: "Choose a branch." }]}>
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="Select a branch"
              options={branches.map((b) => ({ value: b.branch_id, label: b.branch_name }))}
            />
          </Form.Item>
        )}
      </Form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * Import from Excel
 * ------------------------------------------------------------------ */

export const TEMPLATE_URL = `${API_BASE_URL}/admin/home/download_student_template.php`;

export function ImportStudentsModal({ open, onClose }) {
  const { message } = App.useApp();
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(0);
  const importer = useImportStudents();

  useEffect(() => {
    if (open) {
      setFile(null);
      setProgress(0);
    }
  }, [open]);

  const submit = async () => {
    if (!file) return message.warning("Choose the Excel file first.");
    try {
      const res = await importer.mutateAsync({ file, onProgress: setProgress });
      const inserted = Number(res?.inserted) || 0;
      const skipped = Number(res?.skipped) || 0;
      // The endpoint answers with counts only, no message.
      if (skipped) message.warning(`${inserted} students imported, ${skipped} rows skipped.`);
      else message.success(`${inserted} students imported.`);
      onClose();
    } catch (err) {
      message.error(errorText(err) || "The file couldn't be imported.");
    }
  };

  return (
    <Modal
      open={open}
      title="Import students from Excel"
      okText="Upload and import"
      onOk={submit}
      okButtonProps={{ disabled: !file }}
      confirmLoading={importer.isPending}
      onCancel={importer.isPending ? undefined : onClose}
      destroyOnClose
    >
      <ol className="my-3 list-decimal space-y-1 rounded-lg bg-surface py-3 pl-8 pr-4 text-sm text-ink">
        <li>
          Download the{" "}
          <a href={TEMPLATE_URL} target="_blank" rel="noreferrer" className="font-semibold text-teal-900 underline">
            template
          </a>{" "}
          to see the columns.
        </li>
        <li>Fill in one student per row, keeping the header.</li>
        <li>Upload the file (.xlsx or .xls).</li>
      </ol>
      <Upload.Dragger
        accept=".xlsx,.xls"
        multiple={false}
        maxCount={1}
        beforeUpload={(f) => {
          setFile(f);
          return false;
        }}
        onRemove={() => setFile(null)}
        fileList={file ? [{ uid: "-1", name: file.name, status: importer.isPending ? "uploading" : "done", percent: progress }] : []}
      >
        <div className="flex flex-col items-center gap-2 py-2">
          <FileSpreadsheet size={36} className="text-teal-600" />
          <p className="text-sm font-semibold text-ink">Click or drop the Excel file here</p>
          <p className="text-xs text-muted">.xlsx and .xls only</p>
        </div>
      </Upload.Dragger>
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * Add subscription, then the payment for it
 * ------------------------------------------------------------------ */

const MODES = {
  now: { label: "Assign now", hint: "A new package, with the level and group chosen now." },
  later: { label: "Assign later", hint: "A new package. The level and group are chosen later." },
  GL: { label: "Use remaining levels", hint: "Place the student with a level left on a package they already have." },
};

export function SubscriptionModal({ student, onClose, onCreated }) {
  const { message } = App.useApp();
  const canUseRemaining = hasLevelsLeft(student);
  const [mode, setMode] = useState("now");
  const [packageId, setPackageId] = useState();
  const [levelId, setLevelId] = useState();
  const [groupId, setGroupId] = useState();
  const ageType = student?.age_type ? String(student.age_type).toLowerCase() : "";

  const { data: packages = [], isLoading: packagesLoading } = usePackages(!!student);
  const { data: ownPackages = [], isLoading: ownLoading } = useStudentPackages(student && canUseRemaining ? student.student_id : null);
  const { data: levels = [], isLoading: levelsLoading } = useTrackLevels(student ? ageType : "");
  const { data: groups = [], isFetching: groupsLoading } = useGroupsForLevel(levelId, ageType);
  const add = useAddSubscription();

  useEffect(() => {
    if (!student) return;
    setMode(canUseRemaining ? "GL" : "now");
    setPackageId(undefined);
    setLevelId(undefined);
    setGroupId(undefined);
  }, [student, canUseRemaining]);

  const changeMode = (m) => {
    setMode(m);
    setPackageId(undefined);
    setLevelId(undefined);
    setGroupId(undefined);
  };

  const packageList = mode === "GL" ? ownPackages : packages;
  const chosenOwn = mode === "GL" ? ownPackages.find((p) => String(p.package_id) === String(packageId)) : null;
  const openGroups = useMemo(() => groups.filter((g) => Number(g.finished) !== 1), [groups]);
  const needsPlacement = mode !== "later";

  const submit = async () => {
    if (!packageId) return message.warning("Choose a package.");
    if (needsPlacement && !levelId) return message.warning("Choose a level.");
    if (needsPlacement && !groupId) return message.warning("Choose a group.");
    try {
      const res = await add.mutateAsync({
        type: "level",
        package_id: packageId,
        level_id: needsPlacement ? levelId : 0,
        group_id: needsPlacement ? groupId : 0,
        student_id: student.student_id,
        status: mode,
      });
      message.success(res?.message || "Subscription added");
      onCreated(student, res?.payment_info || {});
    } catch (err) {
      message.error(errorText(err));
    }
  };

  const modeOptions = ["now", "later", ...(canUseRemaining ? ["GL"] : [])].map((m) => ({ value: m, label: MODES[m].label }));

  return (
    <Modal
      open={!!student}
      title={`Add a subscription for ${student?.name || ""}`}
      okText="Add subscription"
      onOk={submit}
      confirmLoading={add.isPending}
      onCancel={onClose}
      width={560}
      destroyOnClose
    >
      <div className="mt-4 flex flex-col gap-4">
        <div>
          <Segmented block value={mode} onChange={changeMode} options={modeOptions} />
          <p className="mt-1.5 text-xs text-muted">{MODES[mode].hint}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">Student type</span>
          {ageType ? (
            <Pill tone={ageType === "kids" ? "orange" : "teal"}>{ageType === "kids" ? "Kids" : "Adult"}</Pill>
          ) : (
            <Pill tone="amber">Not set</Pill>
          )}
        </div>
        {!ageType && needsPlacement && (
          <Alert
            type="warning"
            showIcon
            message="This student has no age type, so no levels can be listed. Edit the student and set it first."
          />
        )}

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink">Package</span>
          <Select
            showSearch
            className="w-full"
            placeholder={mode === "GL" ? "A package with levels left" : "Select a package"}
            loading={mode === "GL" ? ownLoading : packagesLoading}
            value={packageId}
            onChange={setPackageId}
            optionFilterProp="label"
            notFoundContent={mode === "GL" && !ownLoading ? "No package with levels left" : undefined}
            options={packageList.map((p) => ({ value: p.package_id, label: packageLabel(p) }))}
          />
        </label>

        {chosenOwn && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <b>{chosenOwn.remaining_levels}</b> {Number(chosenOwn.remaining_levels) === 1 ? "level" : "levels"} left in this
            package.
          </p>
        )}

        {needsPlacement && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink">Level</span>
              <Select
                showSearch
                className="w-full"
                placeholder="Select a level"
                loading={levelsLoading}
                disabled={!ageType}
                value={levelId}
                onChange={(v) => {
                  setLevelId(v);
                  setGroupId(undefined);
                }}
                optionFilterProp="label"
                options={levels.map((l) => ({ value: l.level_id, label: l.level_name }))}
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink">Group</span>
              <Select
                showSearch
                className="w-full"
                placeholder={levelId ? "Select a group" : "Pick a level first"}
                loading={groupsLoading}
                disabled={!levelId}
                value={groupId}
                onChange={setGroupId}
                optionFilterProp="label"
                notFoundContent={groupsLoading ? "Loading…" : "No open groups on this level"}
                options={openGroups.map((g) => ({ value: g.group_id, label: g.group_name }))}
              />
            </label>
          </div>
        )}
      </div>
    </Modal>
  );
}

export function PaymentModal({ payment, onClose }) {
  const { message } = App.useApp();
  const [amount, setAmount] = useState(null);
  const pay = useAddPayment();
  const info = payment?.info || {};
  const remaining = Number(info.remaining_money) || 0;

  useEffect(() => setAmount(null), [payment]);

  const submit = async () => {
    if (!amount || Number(amount) <= 0) return message.warning("Enter the amount the student paid.");
    if (Number(amount) > remaining) return message.warning("The amount can't be more than what is left to pay.");
    try {
      const res = await pay.mutateAsync({ studentId: payment.student.student_id, amount: String(amount) });
      message.success(res?.message || "Payment recorded");
      onClose();
    } catch (err) {
      message.error(errorText(err));
    }
  };

  const Row = ({ label, value, tone }) => (
    <div className="flex items-center justify-between rounded-lg bg-surface px-3.5 py-2.5">
      <span className="text-sm text-muted">{label}</span>
      <span className={`text-[15px] font-bold tabular-nums ${tone || "text-ink"}`}>{money(value)}</span>
    </div>
  );

  return (
    <Modal
      open={!!payment}
      title={`Payment · ${payment?.student?.name || ""}`}
      onCancel={onClose}
      centered
      destroyOnClose
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Pay later</Button>
          <Button type="primary" loading={pay.isPending} onClick={submit}>
            Record payment
          </Button>
        </div>
      }
    >
      <div className="mt-4 flex flex-col gap-2">
        <Row label="Total" value={info.total_money} />
        <Row label="Paid" value={info.student_payed} tone="text-emerald-700" />
        <Row label="Left to pay" value={remaining} tone={remaining > 0 ? "text-red-600" : "text-emerald-700"} />
      </div>
      <label className="mt-5 block">
        <span className="mb-1.5 block text-sm font-medium text-ink">Amount paid now</span>
        <InputNumber
          size="large"
          min={0}
          max={remaining || undefined}
          className="!w-full"
          addonAfter="EGP"
          value={amount}
          onChange={setAmount}
          placeholder="e.g. 500"
        />
      </label>
      <p className="mt-2 text-xs text-muted">The payment is recorded straight away. Choose "Pay later" to skip it for now.</p>
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * Move the active subscription to another group
 * ------------------------------------------------------------------ */

export function UpdateGroupModal({ student, onClose }) {
  const { message } = App.useApp();
  const studentId = student?.student_id;
  const ageType = student?.age_type ? String(student.age_type).toLowerCase() : "";
  const { data: profile, isLoading: profileLoading } = useStudentProfile(studentId);
  const active = useMemo(
    () => (profile?.student_subscriptions || []).filter((s) => String(s.status).toLowerCase() === "active"),
    [profile]
  );
  const current = active[active.length - 1];
  const [levelId, setLevelId] = useState();
  const [groupId, setGroupId] = useState();
  const { data: levels = [], isLoading: levelsLoading } = useTrackLevels(student ? ageType : "");
  const { data: groups = [], isFetching: groupsLoading } = useGroupsForLevel(levelId, ageType);
  const update = useUpdateStudentGroup();

  useEffect(() => {
    setGroupId(undefined);
    setLevelId(undefined);
  }, [studentId]);

  // Start on the level the student is studying now.
  useEffect(() => {
    const lv = current?.level_id;
    if (lv && Number(lv) !== 0 && !levelId) setLevelId(String(lv));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.level_id]);

  const openGroups = groups.filter((g) => Number(g.finished) !== 1 && String(g.group_id) !== String(current?.group_id));

  const submit = async () => {
    if (!groupId) return message.warning("Choose the new group.");
    try {
      const res = await update.mutateAsync({ studentId, groupId });
      message.success(res?.message || "Group updated");
      onClose();
    } catch (err) {
      message.error(
        err?.payload?.status === "faild"
          ? "The group didn't change. The student may have no active subscription."
          : errorText(err)
      );
    }
  };

  return (
    <Modal
      open={!!student}
      title={`Change ${student?.name || "the student"}'s group`}
      okText="Move to group"
      onOk={submit}
      okButtonProps={{ disabled: !groupId }}
      confirmLoading={update.isPending}
      onCancel={onClose}
      destroyOnClose
    >
      <div className="mt-4 flex flex-col gap-4">
        {profileLoading ? (
          <Skeleton active paragraph={{ rows: 1 }} title={false} />
        ) : current ? (
          <p className="rounded-lg bg-surface px-3 py-2 text-sm">
            <span className="text-muted">Now in </span>
            <b className="text-ink">{current.group_data?.group_name || "no group"}</b>
            {current.level_data?.level_name && <span className="text-muted"> · {current.level_data.level_name}</span>}
          </p>
        ) : (
          <Alert type="warning" showIcon message="This student has no active subscription, so there is no group to change." />
        )}
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink">Level</span>
          <Select
            showSearch
            className="w-full"
            placeholder="Groups on which level"
            loading={levelsLoading}
            disabled={!ageType}
            value={levelId}
            onChange={(v) => {
              setLevelId(v);
              setGroupId(undefined);
            }}
            optionFilterProp="label"
            options={levels.map((l) => ({ value: String(l.level_id), label: l.level_name }))}
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink">New group</span>
          <Select
            showSearch
            className="w-full"
            placeholder={levelId ? "Choose a group" : "Pick a level first"}
            loading={groupsLoading}
            disabled={!levelId}
            value={groupId}
            onChange={setGroupId}
            optionFilterProp="label"
            notFoundContent={groupsLoading ? "Loading…" : "No other open groups on this level"}
            options={openGroups.map((g) => ({ value: g.group_id, label: g.group_name }))}
          />
        </label>
        <p className="text-xs text-muted">Only the group changes. To change the level too, use Study history on the profile.</p>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * Placement speaking test, as scored by Gemini
 * ------------------------------------------------------------------ */

const GEMINI_FIELDS = [
  ["overall_score", "Overall score"],
  ["CEFR_level", "CEFR level"],
  ["grammar", "Grammar"],
  ["vocabulary", "Vocabulary"],
  ["pronunciation", "Pronunciation"],
  ["energy_level", "Energy"],
];

export function PlacementResultModal({ student, onClose }) {
  const g = student?.student_gemini_data;
  return (
    <Modal
      open={!!student}
      title={`Placement speaking test · ${student?.name || ""}`}
      onCancel={onClose}
      footer={<Button onClick={onClose}>Close</Button>}
      width={620}
    >
      {g && (
        <div className="mt-4 flex flex-col gap-4">
          {g.audio_url && <audio src={g.audio_url} controls className="w-full" />}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {GEMINI_FIELDS.map(([key, label]) => (
              <div key={key} className="rounded-lg bg-surface px-3 py-2">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</p>
                <p className="mt-0.5 font-bold text-teal-900">{g[key] ?? "-"}</p>
              </div>
            ))}
          </div>
          {[
            ["content", "What the student said"],
            ["detailed_feedback", "Detailed feedback"],
            ["recommendation", "Recommendation"],
          ].map(([key, label]) =>
            g[key] ? (
              <div key={key}>
                <p className="mb-1 text-xs font-semibold text-muted">{label}</p>
                <p dir={textDir(g[key])} className="whitespace-pre-wrap text-sm leading-relaxed text-ink">
                  {g[key]}
                </p>
              </div>
            ) : null
          )}
        </div>
      )}
    </Modal>
  );
}
