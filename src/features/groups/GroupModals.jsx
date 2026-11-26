import { useEffect, useMemo, useState } from "react";
import { App, Button, DatePicker, Form, Input, InputNumber, Modal, Select, Table, TimePicker } from "antd";
import dayjs from "dayjs";
import {
  useAddGroup,
  useAssignLevel,
  useAssignStudent,
  useAssignableLevels,
  useEditGroup,
  useGroupAdmins,
  useGroupLevels,
  useRemoveGroupAdmin,
  useSendGroupNotification,
  useStudentsWithRemaining,
} from "./api";
import { useActiveTracks, useBranches, useRounds } from "@/features/common/lookups";
import { DAYS_OPTIONS } from "@/lib/format";
import { errorText } from "@/lib/http";

const toDate = (v) => (v && !String(v).startsWith("0000") && dayjs(v).isValid() ? dayjs(v) : null);

/* ------------------------------------------------------------------ *
 * Create / edit group
 * ------------------------------------------------------------------ */

export function GroupFormModal({ open, group, onClose }) {
  const isEdit = !!group;
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const add = useAddGroup();
  const edit = useEditGroup();
  const branchId = Form.useWatch("branch_id", form);
  const { data: tracks = [] } = useActiveTracks(open && !isEdit);
  const { data: branches = [] } = useBranches(open && !isEdit);
  const { data: rounds = [], isFetching: roundsLoading } = useRounds(open && !isEdit ? branchId : null);

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (group) {
      form.setFieldsValue({
        group_name: group.group_name,
        start_time: toDate(group.start_time),
        end_time: toDate(group.end_time),
      });
    }
  }, [open, group, form]);

  const submit = async () => {
    const v = await form.validateFields();
    const dates = {
      start_time: v.start_time ? v.start_time.format("YYYY-MM-DD") : "",
      end_time: v.end_time ? v.end_time.format("YYYY-MM-DD") : "",
    };
    try {
      if (isEdit) {
        const res = await edit.mutateAsync({ group_id: group.group_id, group_name: v.group_name.trim(), ...dates });
        message.success(res?.message || "Group updated");
      } else {
        const res = await add.mutateAsync({
          group_name: v.group_name.trim(),
          track_id: v.track_id,
          branch_id: v.branch_id,
          round_id: v.round_id,
          gender: v.gender || "",
          time: v.time || "",
          group_time: v.group_time ? v.group_time.format("HH:mm") : "",
          ...dates,
        });
        message.success(res?.message || "Group created");
      }
      onClose();
    } catch (err) {
      message.error(errorText(err));
    }
  };

  return (
    <Modal
      open={open}
      title={isEdit ? `Edit ${group?.group_name}` : "Create group"}
      okText={isEdit ? "Save changes" : "Create group"}
      onOk={submit}
      confirmLoading={add.isPending || edit.isPending}
      onCancel={onClose}
      width={isEdit ? 480 : 640}
      destroyOnClose
    >
      <Form form={form} layout="vertical" requiredMark="optional" className="mt-4">
        {!isEdit && (
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Form.Item name="track_id" label="Track" rules={[{ required: true, message: "Select a track" }]}>
              <Select
                showSearch
                optionFilterProp="label"
                placeholder="Select a track"
                options={tracks.map((t) => ({ value: t.id, label: t.name }))}
              />
            </Form.Item>
            <Form.Item name="gender" label="Gender">
              <Select
                allowClear
                placeholder="Mixed, male or female"
                options={[
                  { value: "male", label: "Male" },
                  { value: "female", label: "Female" },
                  { value: "mix", label: "Mixed" },
                ]}
              />
            </Form.Item>
            <Form.Item name="branch_id" label="Branch" rules={[{ required: true, message: "Select a branch" }]}>
              <Select
                showSearch
                optionFilterProp="label"
                placeholder="Select a branch"
                onChange={() => form.setFieldValue("round_id", undefined)}
                options={branches.map((b) => ({ value: b.branch_id, label: b.branch_name }))}
              />
            </Form.Item>
            <Form.Item name="round_id" label="Round" rules={[{ required: true, message: "Select a round" }]}>
              <Select
                showSearch
                optionFilterProp="label"
                disabled={!branchId}
                loading={roundsLoading}
                placeholder={branchId ? "Select a round" : "Pick a branch first"}
                options={rounds.map((r) => ({ value: r.round_id, label: r.round_name }))}
              />
            </Form.Item>
          </div>
        )}

        <Form.Item
          name="group_name"
          label="Group name"
          rules={[{ required: true, whitespace: true, message: "Enter the group name" }]}
        >
          <Input placeholder="e.g. L1 Sat at 2" />
        </Form.Item>

        {!isEdit && (
          <div className="grid gap-x-4 sm:grid-cols-2">
            {/* add_group.php refuses a group without days (it builds the 8
                sessions from them) and only says "Something went wrong". */}
            <Form.Item name="time" label="Days" rules={[{ required: true, message: "Pick the group's days" }]}>
              <Select placeholder="Which days" options={DAYS_OPTIONS} />
            </Form.Item>
            <Form.Item name="group_time" label="Time">
              <TimePicker format="h:mm A" use12Hours minuteStep={5} className="w-full" />
            </Form.Item>
          </div>
        )}

        <div className="grid gap-x-4 sm:grid-cols-2">
          <Form.Item name="start_time" label="Start date">
            <DatePicker className="w-full" />
          </Form.Item>
          {/* A new group with no end date counts as finished straight away,
              so its instructor never sees it. Editing an older group without
              one still saves. */}
          <Form.Item
            name="end_time"
            label="End date"
            rules={isEdit ? [] : [{ required: true, message: "Without an end date the group shows as finished" }]}
          >
            <DatePicker className="w-full" />
          </Form.Item>
        </div>
      </Form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * Notification to the whole group
 * ------------------------------------------------------------------ */

export function NotificationModal({ group, onClose }) {
  const { message } = App.useApp();
  const [text, setText] = useState("");
  const send = useSendGroupNotification();

  useEffect(() => setText(""), [group]);

  const submit = async () => {
    if (!text.trim()) {
      message.warning("Write the notification first");
      return;
    }
    try {
      const res = await send.mutateAsync({ groupId: group.group_id, body: text.trim() });
      message.success(res?.message || "Notification sent");
      onClose();
    } catch (err) {
      message.error(errorText(err));
    }
  };

  return (
    <Modal
      open={!!group}
      title={`Notify ${group?.group_name || "group"}`}
      okText="Send to the group"
      onOk={submit}
      confirmLoading={send.isPending}
      onCancel={onClose}
      destroyOnClose
    >
      <p className="mb-3 text-sm text-muted">Every student in this group gets it as a phone notification.</p>
      <Input.TextArea
        rows={5}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="e.g. The batch starts on Saturday at 2 PM."
        dir="auto"
        maxLength={1000}
        showCount
      />
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * Levels
 * ------------------------------------------------------------------ */

export function GroupLevelsModal({ group, onClose }) {
  const { data = [], isLoading } = useGroupLevels(group?.group_id);
  return (
    <Modal
      open={!!group}
      title={`Levels of ${group?.group_name || ""}`}
      footer={<Button onClick={onClose}>Close</Button>}
      onCancel={onClose}
    >
      <Table
        className="camp-table mt-3"
        size="small"
        rowKey="level_id"
        loading={isLoading}
        dataSource={data}
        pagination={false}
        locale={{ emptyText: "This group isn't on any level yet" }}
        columns={[
          { title: "ID", dataIndex: "level_id", width: 70 },
          { title: "Level", dataIndex: "level_name" },
          { title: "Max students", dataIndex: "max_student", width: 120 },
        ]}
      />
    </Modal>
  );
}

export function AssignLevelModal({ group, onClose }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const { data: levels = [], isLoading, error } = useAssignableLevels(group?.group_id);
  const assign = useAssignLevel();

  useEffect(() => {
    if (group) form.resetFields();
  }, [group, form]);

  const submit = async () => {
    const v = await form.validateFields();
    try {
      const res = await assign.mutateAsync({ groupId: group.group_id, levelId: v.level_id, maxStudents: v.max });
      message.success(res?.message || "Group assigned to the level");
      onClose();
    } catch (err) {
      message.error(errorText(err));
    }
  };

  return (
    <Modal
      open={!!group}
      title={`Assign ${group?.group_name || ""} to a level`}
      okText="Assign"
      onOk={submit}
      confirmLoading={assign.isPending}
      onCancel={onClose}
      destroyOnClose
    >
      <Form form={form} layout="vertical" className="mt-4">
        <Form.Item
          name="level_id"
          label="Level"
          rules={[{ required: true, message: "Select a level" }]}
          help={error ? errorText(error) : undefined}
          validateStatus={error ? "error" : undefined}
        >
          <Select
            showSearch
            optionFilterProp="label"
            loading={isLoading}
            placeholder="Select a level"
            options={levels.map((l) => ({ value: l.level_id, label: l.level_name }))}
          />
        </Form.Item>
        <Form.Item
          name="max"
          label="Maximum students"
          rules={[{ required: true, message: "Enter the maximum number of students" }]}
        >
          <InputNumber min={1} precision={0} className="w-full" placeholder="e.g. 12" />
        </Form.Item>
      </Form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * Students
 * ------------------------------------------------------------------ */

export function AssignStudentModal({ group, onClose }) {
  const { message } = App.useApp();
  const [studentId, setStudentId] = useState();
  const { data: students = [], isLoading } = useStudentsWithRemaining(group?.branch_id);
  const assign = useAssignStudent();

  useEffect(() => setStudentId(undefined), [group]);

  const options = useMemo(
    () =>
      students.map((s) => ({
        value: s.student_id,
        label: `${s.name} · ${s.phone || "no phone"} · ${s.email || "no email"}`,
      })),
    [students]
  );

  const levelName = group?.group_levels?.level_name;
  const noLevel = !group?.group_levels?.level_id || Number(group?.group_levels?.level_id) === 0;

  const submit = async () => {
    const student = students.find((s) => s.student_id === studentId);
    if (!student) {
      message.warning("Choose a student");
      return;
    }
    try {
      const res = await assign.mutateAsync({ group, student });
      message.success(res?.message || "Student added to the group");
      setStudentId(undefined);
    } catch (err) {
      message.error(errorText(err));
    }
  };

  return (
    <Modal
      open={!!group}
      title={`Add a student to ${group?.group_name || ""}`}
      okText="Add to group"
      onOk={submit}
      okButtonProps={{ disabled: noLevel }}
      confirmLoading={assign.isPending}
      onCancel={onClose}
      destroyOnClose
    >
      {noLevel ? (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          This group isn't on a level yet. Assign it to a level first.
        </p>
      ) : (
        <p className="mb-3 mt-1 text-sm text-muted">
          Level <b className="text-ink">{levelName}</b>. Only students with levels left on their subscription are listed.
        </p>
      )}
      <Select
        showSearch
        className="w-full"
        size="large"
        disabled={noLevel}
        loading={isLoading}
        value={studentId}
        onChange={setStudentId}
        placeholder="Search by name, phone or email"
        options={options}
        filterOption={(input, option) => option.label.toLowerCase().includes(input.toLowerCase())}
      />
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * Group admins (the instructor and admins attached to the group)
 * ------------------------------------------------------------------ */

export function GroupAdminsModal({ group, onClose }) {
  const { message, modal } = App.useApp();
  const { data = [], isLoading } = useGroupAdmins(group?.group_id);
  const remove = useRemoveGroupAdmin();

  const confirmRemove = (row) =>
    modal.confirm({
      title: `Remove ${row.admin_name} from ${group.group_name}?`,
      content: "They will no longer see this group.",
      okText: "Remove",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await remove.mutateAsync({ adminId: row.admin_id, groupId: row.group_id });
          message.success(res?.message || "Removed");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  return (
    <Modal
      open={!!group}
      title={`Staff on ${group?.group_name || ""}`}
      footer={<Button onClick={onClose}>Close</Button>}
      onCancel={onClose}
      width={640}
    >
      <Table
        className="camp-table mt-3"
        size="small"
        loading={isLoading}
        dataSource={data}
        rowKey={(r) => `${r.admin_id}_${r.group_id}`}
        pagination={{ pageSize: 10, hideOnSinglePage: true }}
        locale={{ emptyText: "Nobody is attached to this group yet" }}
        columns={[
          { title: "ID", dataIndex: "admin_id", width: 70 },
          { title: "Name", dataIndex: "admin_name" },
          {
            title: "",
            width: 90,
            align: "right",
            render: (_, row) => (
              <Button size="small" danger type="text" onClick={() => confirmRemove(row)}>
                Remove
              </Button>
            ),
          },
        ]}
      />
    </Modal>
  );
}
