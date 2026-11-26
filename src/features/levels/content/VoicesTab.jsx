import { useEffect, useMemo, useState } from "react";
import { App, Button, Dropdown, Form, Input, Modal, Table } from "antd";
import { ExternalLink, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { MEDIA } from "@/lib/media";
import { errorText } from "@/lib/http";
import { useDeleteVoice, useSaveVoice } from "../api";
import { ErrorStrip, FilePicker, MenuButton, UploadProgress } from "../shared";

/* ------------------------------------------------------------------ *
 * Add / edit a voice
 * ------------------------------------------------------------------ */

function VoiceModal({ open, sectionId, voice, onClose }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const save = useSaveVoice(sectionId);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [progress, setProgress] = useState(null);

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    setFile(null);
    setProgress(null);
    if (voice) form.setFieldsValue({ audio_name: voice.audio_name });
  }, [open, voice, form]);

  useEffect(() => {
    if (!file) return setPreview("");
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const pick = (f) => {
    if (f && !(f.type || "").startsWith("audio/") && !/\.(mp3|m4a|mp4|wav|ogg|webm|aac)$/i.test(f.name)) {
      message.error("Choose an audio file.");
      return;
    }
    setFile(f);
  };

  const submit = async () => {
    const { audio_name } = await form.validateFields();
    const name = audio_name.trim();
    if (!voice && !file) return message.warning("Choose the audio file first.");
    // edit_voice.php answers "error" when nothing changed.
    if (voice && !file && name === voice.audio_name) return onClose();
    setProgress(file ? 0 : 100);
    try {
      const res = await save.mutateAsync({ voice, name, file, onProgress: setProgress });
      message.success(res?.message || (voice ? "Voice updated" : "Voice added"));
      onClose();
    } catch (err) {
      message.error(errorText(err));
      setProgress(null);
    }
  };

  const busy = progress != null;

  return (
    <Modal
      open={open}
      title={voice ? "Edit voice" : "Add voice"}
      okText={voice ? "Save changes" : "Add voice"}
      onOk={submit}
      confirmLoading={busy}
      onCancel={busy ? undefined : onClose}
      maskClosable={!busy}
      destroyOnClose
    >
      <Form form={form} layout="vertical" requiredMark="optional" className="mt-4">
        <Form.Item
          name="audio_name"
          label="Name"
          rules={[{ required: true, whitespace: true, message: "Enter a name for the voice." }]}
        >
          <Input placeholder="What students see" dir="auto" />
        </Form.Item>
        <Form.Item label={voice ? "Audio" : "Audio file"} required={!voice} className="!mb-0">
          {voice?.audio_link && !file && (
            <div className="mb-2 rounded-lg border border-line bg-surface p-3">
              <p className="mb-1.5 text-xs text-muted">Current audio</p>
              <audio src={voice.audio_link} controls preload="none" className="w-full" />
            </div>
          )}
          {file && preview && (
            <div className="mb-2 rounded-lg border border-brand-200 bg-brand-50 p-3">
              <p className="mb-1.5 text-xs text-brand-700">{voice ? "New audio" : "Selected audio"}</p>
              <audio src={preview} controls className="w-full" />
            </div>
          )}
          <FilePicker
            accept={MEDIA.voice.accept}
            file={file}
            onChange={pick}
            label={voice ? "Replace audio" : "Choose audio"}
            hint={
              voice
                ? "Leave empty to keep the current audio. MP3, M4A, WAV, OGG, WEBM or AAC, up to 30 MB."
                : "MP3, M4A, WAV, OGG, WEBM or AAC, up to 30 MB."
            }
          />
        </Form.Item>
      </Form>
      {file && <UploadProgress percent={progress} />}
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * Voices tab
 * ------------------------------------------------------------------ */

export default function VoicesTab({ sectionId, query }) {
  const { message, modal } = App.useApp();
  const { data: voices = [], isLoading, error } = query;
  const remove = useDeleteVoice(sectionId);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState({ open: false, voice: null });

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? voices.filter((v) => `${v.audio_name} ${v.audio_id}`.toLowerCase().includes(q)) : voices;
  }, [voices, search]);

  const confirmDelete = (voice) =>
    modal.confirm({
      title: `Delete "${voice.audio_name}"?`,
      content: "Students lose access to this voice. This can't be undone.",
      okText: "Delete voice",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await remove.mutateAsync(voice.audio_id);
          message.success(res?.message || "Voice deleted");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  const onMenu = (voice, key) =>
    ({
      open: () => window.open(voice.audio_link, "_blank", "noopener"),
      delete: () => confirmDelete(voice),
    })[key]?.();

  const columns = [
    {
      title: "Voice",
      key: "voice",
      render: (_, v) => (
        <div className="min-w-40">
          <div className="font-semibold text-ink" dir="auto">
            {v.audio_name}
          </div>
          <div className="mt-0.5 text-xs text-muted">#{v.audio_id}</div>
        </div>
      ),
    },
    {
      title: "Listen",
      key: "listen",
      render: (_, v) =>
        v.audio_link ? (
          <audio src={v.audio_link} controls preload="none" className="h-9 w-64 max-w-full" />
        ) : (
          <span className="text-xs text-muted">No audio</span>
        ),
    },
    {
      title: "",
      key: "actions",
      align: "right",
      width: 130,
      render: (_, v) => (
        <div className="flex items-center justify-end gap-1.5">
          <Button
            size="small"
            className="!h-8 !rounded-lg"
            icon={<Pencil size={14} />}
            onClick={() => setEditing({ open: true, voice: v })}
          >
            Edit
          </Button>
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [
                ...(v.audio_link
                  ? [{ key: "open", label: "Open in new tab", icon: <ExternalLink size={15} /> }, { type: "divider" }]
                  : []),
                { key: "delete", label: "Delete voice", icon: <Trash2 size={15} />, danger: true },
              ],
              onClick: ({ key }) => onMenu(v, key),
            }}
          >
            <MenuButton />
          </Dropdown>
        </div>
      ),
    },
  ];

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
        <Input
          allowClear
          className="w-full sm:!w-64"
          prefix={<Search size={15} className="text-muted" />}
          placeholder="Search voices"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="flex-1" />
        <Button type="primary" icon={<Plus size={16} />} onClick={() => setEditing({ open: true, voice: null })}>
          Add voice
        </Button>
      </div>

      <ErrorStrip error={error} />

      <Table
        className="camp-table"
        rowKey="audio_id"
        columns={columns}
        dataSource={visible}
        loading={isLoading}
        scroll={{ x: 640 }}
        pagination={{ defaultPageSize: 20, hideOnSinglePage: true, className: "!px-4" }}
        locale={{ emptyText: search ? "No voices match this search" : "No voices in this section yet" }}
      />

      <VoiceModal
        open={editing.open}
        sectionId={sectionId}
        voice={editing.voice}
        onClose={() => setEditing({ open: false, voice: null })}
      />
    </div>
  );
}
