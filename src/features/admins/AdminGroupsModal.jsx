import { useEffect, useState } from "react";
import { App, Button, Empty, Modal, Popconfirm, Select, Spin } from "antd";
import { Plus, X } from "lucide-react";
import { errorText } from "@/lib/http";
import { useAddAdminToGroup, useAssignedGroups, useRemoveAdminFromGroup, useUnassignedGroups } from "./api";

// The old "Add admin for group" modal: pick an open group this admin isn't
// in yet and add them. The groups they already have are listed above it so
// a wrong one can be taken off again.
export default function AdminGroupsModal({ admin, onClose }) {
  const { message } = App.useApp();
  const adminId = admin?.admin_id;
  const [groupId, setGroupId] = useState(null);
  const { data: available = [], isFetching: availableLoading, error: availableError } = useUnassignedGroups(adminId);
  const { data: assigned = [], isLoading: assignedLoading } = useAssignedGroups(adminId);
  const add = useAddAdminToGroup();
  const remove = useRemoveAdminFromGroup();

  useEffect(() => setGroupId(null), [adminId]);

  const onAdd = async () => {
    if (!groupId) {
      message.error("Please select a group");
      return;
    }
    try {
      const res = await add.mutateAsync({ adminId, groupId });
      message.success(res?.message || "Added to the group");
      setGroupId(null);
    } catch (err) {
      message.error(errorText(err));
    }
  };

  const onRemove = async (gid) => {
    try {
      const res = await remove.mutateAsync({ adminId, groupId: gid });
      message.success(res?.message || "Removed from the group");
    } catch (err) {
      message.error(errorText(err));
    }
  };

  return (
    <Modal
      open={!!admin}
      onCancel={onClose}
      footer={<Button onClick={onClose}>Done</Button>}
      width={560}
      destroyOnClose
      title={
        <div>
          <div>Group assignments</div>
          <div className="text-xs font-normal text-muted">{admin?.name}</div>
        </div>
      }
    >
      <p className="mb-2 mt-3 text-[11px] font-bold uppercase tracking-wide text-muted">Add to a group</p>
      <div className="flex gap-2">
        <Select
          showSearch
          className="min-w-0 flex-1"
          value={groupId}
          placeholder="Select a group"
          optionFilterProp="label"
          loading={availableLoading}
          onChange={setGroupId}
          notFoundContent={availableLoading ? <Spin size="small" /> : "No open group left to add"}
          options={available.map((g) => ({ value: g.group_id, label: `${g.group_name} - ${g.branch_name}` }))}
        />
        <Button type="primary" icon={<Plus size={15} />} loading={add.isPending} onClick={onAdd}>
          Add
        </Button>
      </div>
      {availableError && <p className="mt-1 text-xs text-red-700">{errorText(availableError)}</p>}
      <p className="mt-1 text-xs text-muted">Only groups that haven't ended are offered.</p>

      <p className="mb-2 mt-5 text-[11px] font-bold uppercase tracking-wide text-muted">
        Assigned groups {assigned.length ? `(${assigned.length})` : ""}
      </p>
      {assignedLoading ? (
        <Spin />
      ) : assigned.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Not assigned to any group" />
      ) : (
        <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-xl border border-line">
          {assigned.map((g) => (
            <li key={`${g.group_id}-${g.id ?? ""}`} className="flex items-center justify-between gap-2 px-3 py-2">
              <span className="text-sm text-ink">{g.group_name}</span>
              <Popconfirm
                title={`Remove ${admin?.name} from ${g.group_name}?`}
                okText="Remove"
                okButtonProps={{ danger: true }}
                onConfirm={() => onRemove(g.group_id)}
              >
                <Button size="small" type="text" danger icon={<X size={14} />}>
                  Remove
                </Button>
              </Popconfirm>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
