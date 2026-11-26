import { useMemo, useState } from "react";
import { App, Button, Input, Select } from "antd";
import { BellRing, Send } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { useGroupOptions, useSendGroupNotification } from "@/features/groups/api";
import { errorText } from "@/lib/http";

// Notifications in the sidebar (brief sections 01 and 05.2): an admin sends a
// phone notification to a group's students, e.g. "the batch starts on
// Saturday". It is the same send as "Send notification" in a group's Admin
// menu (send_notification.php), reachable without hunting for the group row.
export default function NotificationsPage() {
  const { message } = App.useApp();
  const { data: groups = [], isLoading } = useGroupOptions();
  const send = useSendGroupNotification();
  const [groupId, setGroupId] = useState();
  const [text, setText] = useState("");

  const options = useMemo(
    () =>
      [...groups]
        .sort((a, b) => Number(a.finished || 0) - Number(b.finished || 0))
        .map((g) => ({
          value: String(g.group_id),
          label: `${g.group_name}${g.branch_name && g.branch_name !== "not assign yet" ? ` · ${g.branch_name}` : ""}`,
          students: Number(g.total_students) || 0,
          finished: Number(g.finished) === 1,
        })),
    [groups]
  );
  const picked = options.find((o) => o.value === groupId);

  const submit = async () => {
    if (!groupId) return message.warning("Choose the group first");
    if (!text.trim()) return message.warning("Write the notification first");
    try {
      const res = await send.mutateAsync({ groupId, body: text.trim() });
      message.success(res?.message || "Notification sent");
      setText("");
    } catch (err) {
      message.error(errorText(err));
    }
  };

  return (
    <>
      <PageHeader title="Notifications" subtitle="Send a phone notification to every student in a group" />
      <div className="card mx-auto max-w-2xl p-5 sm:p-6">
        <div className="mb-5 flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600">
            <BellRing size={20} />
          </span>
          <div>
            <h2 className="text-[15px] font-bold text-teal-900">New notification</h2>
            <p className="text-xs text-muted">For example the start of a batch, a changed time or a reminder.</p>
          </div>
        </div>

        <label className="mb-1.5 block text-[13px] font-semibold text-ink">Group</label>
        <Select
          showSearch
          className="w-full"
          placeholder={isLoading ? "Loading groups…" : "Search for a group"}
          loading={isLoading}
          value={groupId}
          onChange={setGroupId}
          optionFilterProp="label"
          options={options}
          optionRender={(o) => (
            <div className="flex items-center justify-between gap-3">
              <span className="truncate">{o.data.label}</span>
              <span className="shrink-0 text-xs text-muted">
                {o.data.finished ? "Finished · " : ""}
                {o.data.students} students
              </span>
            </div>
          )}
        />
        {picked && (
          <p className="mt-1.5 text-xs text-muted">
            {picked.students} {picked.students === 1 ? "student" : "students"} will get this notification.
          </p>
        )}

        <label className="mb-1.5 mt-5 block text-[13px] font-semibold text-ink">Message</label>
        <Input.TextArea
          rows={5}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. The batch starts on Saturday at 2 PM."
          dir="auto"
          maxLength={1000}
          showCount
        />

        <div className="mt-5 flex justify-end">
          <Button type="primary" icon={<Send size={15} />} loading={send.isPending} onClick={submit}>
            Send to the group
          </Button>
        </div>
      </div>
    </>
  );
}
