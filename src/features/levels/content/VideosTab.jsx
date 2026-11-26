import { useEffect, useMemo, useState } from "react";
import { App, Button, Dropdown, Form, Input, Modal, Table, TimePicker, Upload } from "antd";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import { Eye, EyeOff, ImagePlus, Plus, Search, Video } from "lucide-react";
import { Pill } from "@/components/Badges";
import { MEDIA } from "@/lib/media";
import { errorText } from "@/lib/http";
import { isVideoHidden, useSaveVideo, useToggleVideo } from "../api";
import { ErrorStrip, MenuButton, UploadProgress } from "../shared";

// dayjs(value, "HH:mm") needs this plugin. antd's pickers happen to add it,
// but the edit form must not depend on import order to read the duration.
dayjs.extend(customParseFormat);

// "01:30" -> "1 hour 30 minutes". Stored as HH:mm (older rows may carry seconds).
const durationLabel = (value) => {
  if (!value) return "-";
  const [h = 0, m = 0, s = 0] = String(value).split(":").map(Number);
  const part = (n, unit) => (n > 0 ? `${n} ${unit}${n > 1 ? "s" : ""}` : "");
  return [part(h, "hour"), part(m, "minute"), part(s, "second")].filter(Boolean).join(" ") || "0 minutes";
};

const toTime = (v) => (v && dayjs(v, "HH:mm").isValid() ? dayjs(v, "HH:mm") : null);

function Thumb({ src, className = "h-12 w-20" }) {
  return src ? (
    <img src={src} alt="" className={`${className} shrink-0 rounded-lg object-cover`} />
  ) : (
    <span className={`${className} grid shrink-0 place-items-center rounded-lg bg-surface text-muted`}>
      <Video size={18} />
    </span>
  );
}

/* ------------------------------------------------------------------ *
 * Add / edit a video
 * ------------------------------------------------------------------ */

function VideoModal({ open, sectionId, video, onClose }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const save = useSaveVideo(sectionId);
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState("");
  const [progress, setProgress] = useState(null);

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    setImage(null);
    setProgress(null);
    if (video) {
      form.setFieldsValue({
        video_title: video.video_title,
        video_description: video.video_description,
        video_player_id: video.video_player_id,
        duration: toTime(video.duration),
      });
    }
  }, [open, video, form]);

  useEffect(() => {
    if (!image) return setPreview("");
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  const submit = async () => {
    const v = await form.validateFields();
    if (!video && !image) return message.warning("Choose a thumbnail image for the video.");
    const values = {
      video_title: v.video_title.trim(),
      video_description: (v.video_description || "").trim(),
      video_player_id: (v.video_player_id || "").trim(),
      duration: v.duration.format("HH:mm"),
    };
    // edit_video.php answers "error" when nothing changed.
    if (
      video &&
      !image &&
      values.video_title === (video.video_title || "") &&
      values.video_description === (video.video_description || "") &&
      values.video_player_id === (video.video_player_id || "") &&
      values.duration === toTime(video.duration)?.format("HH:mm")
    ) {
      return onClose();
    }
    setProgress(image ? 0 : 100);
    try {
      const res = await save.mutateAsync({ video, values, image, onProgress: setProgress });
      message.success(res?.message || (video ? "Video updated" : "Video added"));
      onClose();
    } catch (err) {
      message.error(errorText(err));
      setProgress(null);
    }
  };

  const busy = progress != null;
  const shown = preview || video?.video_image_link;

  return (
    <Modal
      open={open}
      title={video ? "Edit video" : "Add video"}
      okText={video ? "Save changes" : "Add video"}
      onOk={submit}
      confirmLoading={busy}
      onCancel={busy ? undefined : onClose}
      maskClosable={!busy}
      width={560}
      destroyOnClose
    >
      <Form form={form} layout="vertical" requiredMark="optional" className="mt-4">
        <Form.Item
          name="video_title"
          label="Title"
          rules={[{ required: true, whitespace: true, message: "Enter the video's title." }]}
        >
          <Input placeholder="e.g. Present simple" dir="auto" />
        </Form.Item>
        <Form.Item name="video_description" label="Description">
          <Input.TextArea rows={3} placeholder="What the video covers" dir="auto" />
        </Form.Item>
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Form.Item
            name="duration"
            label="Duration (hours : minutes)"
            rules={[{ required: true, message: "Enter how long the video is." }]}
          >
            <TimePicker format="HH:mm" showNow={false} className="w-full" placeholder="00:00" />
          </Form.Item>
          <Form.Item
            name="video_player_id"
            label="Video player ID"
            rules={video ? [] : [{ required: true, whitespace: true, message: "Enter the player ID of the video." }]}
          >
            <Input placeholder="ID from the video host" />
          </Form.Item>
        </div>
        <Form.Item label="Thumbnail" required={!video} className="!mb-0">
          <div className="flex items-center gap-4">
            <Thumb src={shown} className="h-20 w-32" />
            <div className="flex flex-col items-start gap-1.5">
              <Upload
                accept={MEDIA.image.accept}
                maxCount={1}
                showUploadList={false}
                beforeUpload={(f) => {
                  setImage(f);
                  return false;
                }}
              >
                <Button icon={<ImagePlus size={15} />}>{shown ? "Choose another image" : "Choose image"}</Button>
              </Upload>
              {image ? (
                <Button type="link" size="small" danger className="!px-0" onClick={() => setImage(null)}>
                  {video ? "Keep the current image" : "Remove image"}
                </Button>
              ) : (
                video?.video_image_link && <span className="text-xs text-muted">Current thumbnail</span>
              )}
            </div>
          </div>
        </Form.Item>
      </Form>
      {image && <UploadProgress percent={progress} />}
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * Videos tab
 * ------------------------------------------------------------------ */

export default function VideosTab({ sectionId, query }) {
  const { message, modal } = App.useApp();
  const { data: videos = [], isLoading, error } = query;
  const toggle = useToggleVideo(sectionId);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState({ open: false, video: null });

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q
      ? videos.filter((v) => `${v.video_title} ${v.video_description} ${v.video_id}`.toLowerCase().includes(q))
      : videos;
  }, [videos, search]);

  const confirmToggle = (video) => {
    const hidden = isVideoHidden(video);
    modal.confirm({
      title: `${hidden ? "Show" : "Hide"} "${video.video_title}"?`,
      content: hidden ? "Students will see this video again." : "Students won't see this video until it is shown again.",
      okText: hidden ? "Show video" : "Hide video",
      okButtonProps: { danger: !hidden },
      onOk: async () => {
        try {
          const res = await toggle.mutateAsync(video.video_id);
          message.success(res?.message || "Video updated");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });
  };

  const columns = [
    {
      title: "Video",
      key: "video",
      render: (_, v) => (
        <div className="flex min-w-64 max-w-xl items-start gap-3">
          <Thumb src={v.video_image_link} />
          <div className="min-w-0">
            <div className="font-semibold text-ink" dir="auto">
              {v.video_title}
            </div>
            {v.video_description && (
              <p className="mt-0.5 line-clamp-2 text-xs text-muted" title={v.video_description} dir="auto">
                {v.video_description}
              </p>
            )}
            <p className="mt-1 text-[11px] text-muted">
              #{v.video_id}
              {v.video_player_id ? ` · Player ID ${v.video_player_id}` : ""}
              {v.video_pass ? ` · Video pass ${v.video_pass}` : ""}
            </p>
          </div>
        </div>
      ),
    },
    {
      title: "Duration",
      dataIndex: "duration",
      width: 170,
      render: (d) => <span className="whitespace-nowrap text-ink">{durationLabel(d)}</span>,
    },
    {
      title: "Status",
      key: "status",
      width: 110,
      render: (_, v) => (isVideoHidden(v) ? <Pill tone="slate">Hidden</Pill> : <Pill tone="green">Shown</Pill>),
    },
    {
      title: "",
      key: "actions",
      align: "right",
      width: 130,
      render: (_, v) => (
        <div className="flex items-center justify-end gap-1.5">
          <Button size="small" className="!h-8 !rounded-lg" onClick={() => setEditing({ open: true, video: v })}>
            Edit
          </Button>
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [
                isVideoHidden(v)
                  ? { key: "toggle", label: "Show video", icon: <Eye size={15} /> }
                  : { key: "toggle", label: "Hide video", icon: <EyeOff size={15} /> },
              ],
              onClick: () => confirmToggle(v),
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
          placeholder="Search videos"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="flex-1" />
        <Button type="primary" icon={<Plus size={16} />} onClick={() => setEditing({ open: true, video: null })}>
          Add video
        </Button>
      </div>

      <ErrorStrip error={error} />

      <Table
        className="camp-table"
        rowKey="video_id"
        columns={columns}
        dataSource={visible}
        loading={isLoading}
        scroll={{ x: 760 }}
        pagination={{ defaultPageSize: 20, hideOnSinglePage: true, className: "!px-4" }}
        locale={{ emptyText: search ? "No videos match this search" : "No videos in this section yet" }}
      />

      <VideoModal
        open={editing.open}
        sectionId={sectionId}
        video={editing.video}
        onClose={() => setEditing({ open: false, video: null })}
      />
    </div>
  );
}
