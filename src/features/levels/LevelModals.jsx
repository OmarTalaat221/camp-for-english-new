import { useEffect } from "react";
import { Link } from "react-router-dom";
import { App, Button, Form, Input, Modal, Select, Table } from "antd";
import { Users } from "lucide-react";
import { useTracks } from "@/features/tracks/api";
import { dateShort } from "@/lib/format";
import { errorText } from "@/lib/http";
import { levelPaths, useAddLevel, useLevelForms } from "./api";
import { ErrorStrip } from "./shared";

/* ------------------------------------------------------------------ *
 * Add level
 * ------------------------------------------------------------------ */

export function AddLevelModal({ open, onClose }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const add = useAddLevel();
  const { data: tracks = [], isLoading: tracksLoading } = useTracks(open);

  useEffect(() => {
    if (open) form.resetFields();
  }, [open, form]);

  const submit = async () => {
    const v = await form.validateFields();
    try {
      const res = await add.mutateAsync({
        name: v.level_name.trim(),
        description: (v.level_description || "").trim(),
        trackId: v.track_id,
      });
      message.success(res?.message || "Level added");
      onClose();
    } catch (err) {
      message.error(errorText(err));
    }
  };

  return (
    <Modal
      open={open}
      title="Add level"
      okText="Add level"
      onOk={submit}
      confirmLoading={add.isPending}
      onCancel={onClose}
      destroyOnClose
    >
      <Form form={form} layout="vertical" requiredMark="optional" className="mt-4">
        <Form.Item name="track_id" label="Track" rules={[{ required: true, message: "Choose the track this level belongs to." }]}>
          <Select
            showSearch
            optionFilterProp="label"
            loading={tracksLoading}
            placeholder="Select a track"
            options={tracks.map((t) => ({ value: t.id, label: t.name }))}
          />
        </Form.Item>
        <Form.Item
          name="level_name"
          label="Level name"
          rules={[{ required: true, whitespace: true, message: "Enter the level's name." }]}
        >
          <Input placeholder="e.g. Level 1" />
        </Form.Item>
        <Form.Item name="level_description" label="Level target">
          <Input.TextArea rows={3} placeholder="What students reach by the end of this level" />
        </Form.Item>
      </Form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * Forms linked to a level
 * ------------------------------------------------------------------ */

export function LevelFormsModal({ level, onClose }) {
  const levelId = level?.level_id;
  const { data: forms = [], isLoading, error } = useLevelForms(levelId);

  const columns = [
    {
      title: "Form",
      key: "form",
      render: (_, f) => (
        <div>
          <div className="font-semibold text-ink">{f.form_name}</div>
          <div className="mt-0.5 text-xs text-muted">#{f.form_id}</div>
        </div>
      ),
    },
    { title: "Created", dataIndex: "created_at", render: (v) => <span className="whitespace-nowrap">{dateShort(v)}</span> },
    {
      title: "",
      key: "actions",
      align: "right",
      render: (_, f) => (
        <Link to={levelPaths.formResponses(f.form_id, levelId)}>
          <Button size="small" type="primary" icon={<Users size={14} />}>
            Responded students
          </Button>
        </Link>
      ),
    },
  ];

  return (
    <Modal open={!!level} title={`Forms for ${level?.level_name || "level"}`} footer={null} width={760} onCancel={onClose} destroyOnClose>
      <div className="card mt-3 overflow-hidden">
        <ErrorStrip error={error} />
        <Table
          className="camp-table"
          rowKey="form_id"
          size="small"
          columns={columns}
          dataSource={forms}
          loading={isLoading}
          pagination={forms.length > 10 ? { pageSize: 10, className: "!px-4" } : false}
          locale={{ emptyText: "No forms are linked to this level" }}
        />
      </div>
    </Modal>
  );
}
