import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { App, Button, DatePicker, Dropdown, Form, Input, Modal, Table } from "antd";
import dayjs from "dayjs";
import { ExternalLink, MoreVertical, Plus, UserCheck } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import GroupTabs from "@/features/groups/GroupTabs";
import { groupCrumbs, useGroupContext } from "@/features/groups/useGroupContext";
import { dateShort } from "@/lib/format";
import { errorText } from "@/lib/http";
import { useAddSession, useDeleteSession, useEditSession, useSessions } from "./api";

const ended = (d) => d && dayjs(d).isValid() && dayjs(d).isBefore(dayjs(), "day");

function SessionFormModal({ open, session, groupId, onClose }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const add = useAddSession(groupId);
  const edit = useEditSession(groupId);

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (session) {
      form.setFieldsValue({
        session_name: session.session_name,
        session_link: session.session_link,
        end_date: session.end_date && dayjs(session.end_date).isValid() ? dayjs(session.end_date) : null,
      });
    }
  }, [open, session, form]);

  const submit = async () => {
    const v = await form.validateFields();
    const payload = {
      session_name: v.session_name.trim(),
      session_link: v.session_link?.trim() || "",
      end_date: v.end_date ? v.end_date.format("YYYY-MM-DD") : "",
    };
    try {
      const res = session
        ? await edit.mutateAsync({ ...payload, session_id: session.session_id })
        : await add.mutateAsync(payload);
      message.success(res?.message || (session ? "Session updated" : "Session added"));
      onClose();
    } catch (err) {
      message.error(errorText(err));
    }
  };

  return (
    <Modal
      open={open}
      title={session ? "Edit session" : "Add a session"}
      okText={session ? "Save changes" : "Add session"}
      onOk={submit}
      confirmLoading={add.isPending || edit.isPending}
      onCancel={onClose}
      destroyOnClose
    >
      <Form form={form} layout="vertical" className="mt-4">
        <Form.Item
          name="session_name"
          label="Session name"
          rules={[{ required: true, whitespace: true, message: "Name the session" }]}
        >
          <Input placeholder="e.g. Session 3 - Past simple" />
        </Form.Item>
        <Form.Item name="session_link" label="Meeting link">
          <Input placeholder="https://…" />
        </Form.Item>
        <Form.Item name="end_date" label="End date">
          <DatePicker className="w-full" />
        </Form.Item>
      </Form>
    </Modal>
  );
}

export default function SessionsPage() {
  const { groupId } = useParams();
  const { group, name } = useGroupContext(groupId);
  const { message, modal } = App.useApp();
  const { data: sessions = [], isLoading, error } = useSessions(groupId);
  const remove = useDeleteSession(groupId);
  const [editing, setEditing] = useState({ open: false, session: null });

  const confirmDelete = (s) =>
    modal.confirm({
      title: `Delete ${s.session_name}?`,
      content: "Its attendance goes with it. This can't be undone.",
      okText: "Delete session",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await remove.mutateAsync(s.session_id);
          message.success(res?.message || "Session deleted");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  const columns = [
    {
      title: "Session",
      key: "name",
      render: (_, s) => (
        <div>
          <div className="font-semibold text-ink">{s.session_name || `Session #${s.session_id}`}</div>
          <div className="mt-0.5 text-xs text-muted">
            #{s.session_id} · Added {dateShort(s.day_created)}
          </div>
        </div>
      ),
    },
    {
      title: "Ends",
      dataIndex: "end_date",
      render: (v) => (
        <div className="flex items-center gap-2 whitespace-nowrap">
          <span>{dateShort(v)}</span>
          {ended(v) && <Pill tone="slate">Ended</Pill>}
        </div>
      ),
    },
    {
      title: "Meeting link",
      dataIndex: "session_link",
      render: (v) =>
        v ? (
          <a href={v} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium">
            Open <ExternalLink size={13} />
          </a>
        ) : (
          <span className="text-muted">-</span>
        ),
    },
    {
      title: "",
      key: "actions",
      align: "right",
      render: (_, s) => (
        <div className="flex items-center justify-end gap-1.5">
          <Link to={`/groups/${groupId}/sessions/${s.session_id}/attendance`} state={{ group, session: s }}>
            <Button type="primary" size="small" icon={<UserCheck size={14} />} className="!h-8">
              Take attendance
            </Button>
          </Link>
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [
                { key: "edit", label: "Edit session" },
                { key: "delete", label: "Delete session", danger: true },
              ],
              onClick: ({ key }) => (key === "edit" ? setEditing({ open: true, session: s }) : confirmDelete(s)),
            }}
          >
            <Button size="small" type="text" icon={<MoreVertical size={16} />} className="!h-8" aria-label="More" />
          </Dropdown>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        crumbs={groupCrumbs(name, { label: "Attendance" })}
        title={name}
        subtitle="Attendance"
        back="/groups"
        actions={
          <Button type="primary" icon={<Plus size={16} />} onClick={() => setEditing({ open: true, session: null })}>
            Add session
          </Button>
        }
      />
      <GroupTabs groupId={groupId} group={group} />

      <div className="card overflow-hidden">
        {error && <div className="bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>}
        <Table
          className="camp-table"
          rowKey="session_id"
          loading={isLoading}
          dataSource={sessions}
          columns={columns}
          rowClassName={(s) => (ended(s.end_date) ? "row-finished" : "")}
          scroll={{ x: 720 }}
          pagination={{ pageSize: 20, hideOnSinglePage: true, className: "!px-4" }}
          locale={{ emptyText: "No sessions yet. Add the first one." }}
        />
      </div>

      <SessionFormModal
        open={editing.open}
        session={editing.session}
        groupId={groupId}
        onClose={() => setEditing({ open: false, session: null })}
      />
    </>
  );
}
