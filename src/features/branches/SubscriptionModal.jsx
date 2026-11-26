import { useEffect } from "react";
import { App, Form, Modal, Select } from "antd";
import { useLevels } from "@/features/common/lookups";
import { errorText } from "@/lib/http";
import { useAddSubscription, useAllGroups, useSubscriptionOffers } from "./api";

// A student without a package left (0 or "not subscription yet") is asked for
// a package as well, exactly as the old screen did. Everyone else only picks
// the level and the group.
export const needsPackage = (student) =>
  String(student?.remaining_sub_count) === "0" || student?.remaining_sub_count === "not subscription yet";

export default function SubscriptionModal({ student, branchId, onClose }) {
  const open = !!student;
  const withPackage = needsPackage(student);
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const { data: levels = [], isLoading: levelsLoading } = useLevels(open);
  const { data: groups = [], isLoading: groupsLoading } = useAllGroups(open);
  const { data: offers = [], isLoading: offersLoading } = useSubscriptionOffers(open && withPackage);
  const add = useAddSubscription(branchId);

  useEffect(() => {
    if (open) form.resetFields();
  }, [open, form]);

  // The branch's own groups first; the rest stay available, as before.
  const groupOptions = [...groups]
    .sort((a, b) => {
      const ia = String(a.branch_id) === String(branchId) ? 0 : 1;
      const ib = String(b.branch_id) === String(branchId) ? 0 : 1;
      return ia - ib || String(a.group_name).localeCompare(String(b.group_name));
    })
    .map((g) => ({
      value: g.group_id,
      label: g.branch_name && g.branch_name !== "not assign yet" ? `${g.group_name} - ${g.branch_name}` : g.group_name,
    }));

  const submit = async () => {
    const v = await form.validateFields();
    try {
      const res = await add.mutateAsync({
        studentId: student.student_id,
        levelId: v.level_id,
        groupId: v.group_id,
        // The old screen sent the student row's package_id when no package
        // was asked for.
        packageId: withPackage ? v.package_id : student.package_id,
      });
      message.success(res?.message || "Student subscription added");
      onClose();
    } catch (err) {
      message.error(errorText(err) || "Failed to add the student's subscription");
    }
  };

  return (
    <Modal
      open={open}
      title={
        <div>
          <div>Add subscription</div>
          <div className="text-xs font-normal text-muted">{student?.name}</div>
        </div>
      }
      okText="Add subscription"
      onOk={submit}
      confirmLoading={add.isPending}
      onCancel={onClose}
      width={480}
      destroyOnClose
    >
      <Form form={form} layout="vertical" requiredMark="optional" className="mt-4">
        {withPackage && (
          <Form.Item name="package_id" label="Package">
            <Select
              showSearch
              allowClear
              optionFilterProp="label"
              loading={offersLoading}
              placeholder="Select a package"
              options={offers.map((p) => ({
                value: p.package_id,
                label: `${p.num_of_levels} levels - ${p.price}`,
              }))}
            />
          </Form.Item>
        )}
        <Form.Item name="level_id" label="Level" rules={[{ required: true, message: "Please choose the level." }]}>
          <Select
            showSearch
            optionFilterProp="label"
            loading={levelsLoading}
            placeholder="Select a level"
            options={levels.map((l) => ({ value: l.level_id, label: l.level_name }))}
          />
        </Form.Item>
        <Form.Item name="group_id" label="Group" rules={[{ required: true, message: "Please choose the group." }]}>
          <Select
            showSearch
            optionFilterProp="label"
            loading={groupsLoading}
            placeholder="Select a group"
            options={groupOptions}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
