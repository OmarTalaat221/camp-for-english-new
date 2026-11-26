import { useEffect, useState } from "react";
import { App, Form, Input, Modal, Upload } from "antd";
import { ImagePlus } from "lucide-react";
import { MEDIA } from "@/lib/media";
import { errorText } from "@/lib/http";
import { useAddPost, useAddPostImage, useEditPost } from "./api";

// Image picker: files stay in the browser until the form is saved.
function ImagePicker({ files, onChange, multiple = true }) {
  return (
    <Upload
      listType="picture-card"
      accept={MEDIA.image.accept}
      multiple={multiple}
      maxCount={multiple ? undefined : 1}
      fileList={files}
      beforeUpload={() => false}
      onChange={({ fileList }) => onChange(fileList)}
    >
      {(multiple || files.length === 0) && (
        <div className="flex flex-col items-center gap-1 text-muted">
          <ImagePlus size={20} />
          <span className="text-xs">Add image</span>
        </div>
      )}
    </Upload>
  );
}

const rawFiles = (list) => list.map((f) => f.originFileObj).filter(Boolean);

/* ------------------------------------------------------------------ *
 * Add a post: text and one or more images
 * ------------------------------------------------------------------ */

export function AddPostModal({ open, onClose }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [files, setFiles] = useState([]);
  const [filesError, setFilesError] = useState("");
  const add = useAddPost();

  useEffect(() => {
    if (!open) return;
    setFiles([]);
    setFilesError("");
  }, [open]);

  const submit = async () => {
    const v = await form.validateFields().catch(() => null);
    const picked = rawFiles(files);
    if (!picked.length) setFilesError("Add at least one image.");
    if (!v || !picked.length) return;
    try {
      const res = await add.mutateAsync({ text: v.post_text.trim(), files: picked });
      message.success(res?.message || "Post added");
      onClose();
    } catch (err) {
      message.error(errorText(err) || "The post wasn't added.");
    }
  };

  return (
    <Modal
      open={open}
      title="Add post"
      okText="Add post"
      onOk={submit}
      confirmLoading={add.isPending}
      onCancel={add.isPending ? undefined : onClose}
      width={560}
      destroyOnClose
    >
      <Form form={form} layout="vertical" className="mt-4">
        <Form.Item
          name="post_text"
          label="Post text"
          rules={[{ required: true, whitespace: true, message: "Write the post text." }]}
        >
          <Input.TextArea rows={3} dir="auto" placeholder="What is this post about?" />
        </Form.Item>
        <Form.Item
          label="Images"
          required
          validateStatus={filesError ? "error" : undefined}
          help={filesError || "Images upload when you add the post."}
        >
          <ImagePicker
            files={files}
            onChange={(list) => {
              setFiles(list);
              if (list.length) setFilesError("");
            }}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * Edit the post text
 * ------------------------------------------------------------------ */

export function EditPostModal({ post, onClose }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const edit = useEditPost();

  const submit = async () => {
    const v = await form.validateFields();
    const text = v.post_text.trim();
    if (text === String(post.post_text || "").trim()) {
      // The endpoint answers "error" when nothing changes.
      onClose();
      return;
    }
    try {
      const res = await edit.mutateAsync({ postId: post.post_id, text });
      message.success(res?.message || "Post updated");
      onClose();
    } catch (err) {
      message.error(errorText(err));
    }
  };

  return (
    <Modal
      open={!!post}
      title="Edit post text"
      okText="Save changes"
      onOk={submit}
      confirmLoading={edit.isPending}
      onCancel={onClose}
      destroyOnClose
    >
      <Form form={form} layout="vertical" className="mt-4" initialValues={{ post_text: post?.post_text || "" }}>
        <Form.Item
          name="post_text"
          label="Post text"
          rules={[{ required: true, whitespace: true, message: "Write the post text." }]}
        >
          <Input.TextArea rows={4} dir="auto" />
        </Form.Item>
      </Form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * Add one image to an existing post
 * ------------------------------------------------------------------ */

export function AddImageModal({ open, postId, onClose }) {
  const { message } = App.useApp();
  const [files, setFiles] = useState([]);
  const add = useAddPostImage();

  useEffect(() => {
    if (open) setFiles([]);
  }, [open]);

  const submit = async () => {
    const [file] = rawFiles(files);
    if (!file) {
      message.warning("Choose an image first.");
      return;
    }
    try {
      const res = await add.mutateAsync({ postId, file });
      message.success(res?.message || "Image added");
      onClose();
    } catch (err) {
      message.error(errorText(err) || "The image wasn't added.");
    }
  };

  return (
    <Modal
      open={open}
      title="Add image"
      okText="Add image"
      onOk={submit}
      confirmLoading={add.isPending}
      onCancel={add.isPending ? undefined : onClose}
      destroyOnClose
    >
      <p className="mb-3 mt-1 text-sm text-muted">The image is added to the end of this post.</p>
      <ImagePicker files={files} onChange={setFiles} multiple={false} />
    </Modal>
  );
}
