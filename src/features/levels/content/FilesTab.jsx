import { useEffect, useMemo, useState } from "react";
import { App, Button, Dropdown, Form, Input, Modal, Table } from "antd";
import { ExternalLink, FileText, Pencil, Plus, Presentation, Search, Trash2 } from "lucide-react";
import { fileNameOf } from "@/lib/media";
import { errorText } from "@/lib/http";
import { useDeletePdf, useSavePdf } from "../api";
import { ErrorStrip, FilePicker, MenuButton, UploadProgress } from "../shared";

// PDFs and PowerPoints live in the same `pdfs` table and go through the same
// upload endpoint. The old "Files" screen listed both together, and the old
// PowerPoint screen was a mock-up with sample rows and no requests at all.
// Here each tab shows the files of its own kind, told apart by extension.
const KINDS = {
  pdf: {
    noun: "PDF",
    icon: FileText,
    accept: ".pdf,application/pdf",
    extensions: ["pdf"],
    hint: "A PDF file, up to 50 MB.",
  },
  powerpoint: {
    noun: "PowerPoint",
    icon: Presentation,
    accept:
      ".ppt,.pptx,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation",
    extensions: ["ppt", "pptx"],
    hint: "A PPT or PPTX file, up to 50 MB.",
  },
};

const extOf = (name = "") => String(name).split(".").pop().toLowerCase();

/* ------------------------------------------------------------------ *
 * Add / edit a file
 * ------------------------------------------------------------------ */

function FileModal({ open, sectionId, kind, pdf, onClose }) {
  const spec = KINDS[kind];
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const save = useSavePdf(sectionId);
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(null);

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    setFile(null);
    setProgress(null);
    if (pdf) form.setFieldsValue({ pdf_name: pdf.pdf_name });
  }, [open, pdf, form]);

  const pick = (f) => {
    if (f && !spec.extensions.includes(extOf(f.name))) {
      message.error(`Choose a ${spec.extensions.map((e) => e.toUpperCase()).join(" or ")} file.`);
      return;
    }
    setFile(f);
  };

  const submit = async () => {
    const { pdf_name } = await form.validateFields();
    const name = pdf_name.trim();
    if (!pdf && !file) return message.warning(`Choose the ${spec.noun} file first.`);
    // edit_pdf.php answers "error" when nothing changed.
    if (pdf && !file && name === pdf.pdf_name) return onClose();
    setProgress(file ? 0 : 100);
    try {
      const res = await save.mutateAsync({ pdf, name, file, onProgress: setProgress });
      message.success(res?.message || (pdf ? "File updated" : "File added"));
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
      title={pdf ? `Edit ${spec.noun}` : `Add ${spec.noun}`}
      okText={pdf ? "Save changes" : `Add ${spec.noun}`}
      onOk={submit}
      confirmLoading={busy}
      onCancel={busy ? undefined : onClose}
      maskClosable={!busy}
      destroyOnClose
    >
      <Form form={form} layout="vertical" requiredMark="optional" className="mt-4">
        <Form.Item
          name="pdf_name"
          label="Name"
          rules={[
            { required: true, whitespace: true, message: "Enter a name for the file." },
            { min: 2, message: "The name needs at least 2 characters." },
            { max: 100, message: "Keep the name under 100 characters." },
          ]}
        >
          <Input placeholder="What students see" dir="auto" />
        </Form.Item>
        <Form.Item label="File" required={!pdf} className="!mb-0">
          {pdf?.pdf_link && !file && (
            <div className="mb-2 flex items-center justify-between gap-3 rounded-lg border border-line bg-surface px-3 py-2 text-sm">
              <span className="min-w-0 truncate text-muted">{fileNameOf(pdf.pdf_link)}</span>
              <a
                href={pdf.pdf_link}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 text-[13px] font-medium text-brand-600 hover:text-brand-700"
              >
                Open current
              </a>
            </div>
          )}
          <FilePicker
            accept={spec.accept}
            file={file}
            onChange={pick}
            label={pdf ? "Replace file" : "Choose file"}
            hint={pdf ? `Leave empty to keep the current file. ${spec.hint}` : spec.hint}
          />
        </Form.Item>
      </Form>
      {file && <UploadProgress percent={progress} />}
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * PDFs / PowerPoint tab
 * ------------------------------------------------------------------ */

export default function FilesTab({ sectionId, kind, files, query }) {
  const spec = KINDS[kind];
  const Icon = spec.icon;
  const { message, modal } = App.useApp();
  const { isLoading, error } = query;
  const remove = useDeletePdf(sectionId);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState({ open: false, pdf: null });

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? files.filter((f) => `${f.pdf_name} ${f.pdf_id}`.toLowerCase().includes(q)) : files;
  }, [files, search]);

  const confirmDelete = (pdf) =>
    modal.confirm({
      title: `Delete "${pdf.pdf_name}"?`,
      content: "Students lose access to this file. This can't be undone.",
      okText: "Delete file",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await remove.mutateAsync(pdf.pdf_id);
          message.success(res?.message || "File deleted");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  const columns = [
    {
      title: spec.noun,
      key: "file",
      render: (_, f) => (
        <div className="flex min-w-56 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600">
            <Icon size={18} />
          </span>
          <div className="min-w-0">
            <div className="font-semibold text-ink" dir="auto">
              {f.pdf_name}
            </div>
            <div className="mt-0.5 truncate text-xs text-muted">
              #{f.pdf_id}
              {f.pdf_link ? ` · ${fileNameOf(f.pdf_link)}` : " · No file"}
            </div>
          </div>
        </div>
      ),
    },
    {
      title: "",
      key: "actions",
      align: "right",
      width: 150,
      render: (_, f) => (
        <div className="flex items-center justify-end gap-1.5">
          {f.pdf_link && (
            <Button
              size="small"
              className="!h-8 !rounded-lg"
              icon={<ExternalLink size={14} />}
              href={f.pdf_link}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open
            </Button>
          )}
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [
                { key: "edit", label: `Edit ${spec.noun}`, icon: <Pencil size={15} /> },
                { type: "divider" },
                { key: "delete", label: "Delete", icon: <Trash2 size={15} />, danger: true },
              ],
              onClick: ({ key }) => (key === "edit" ? setEditing({ open: true, pdf: f }) : confirmDelete(f)),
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
          placeholder={`Search ${kind === "pdf" ? "PDFs" : "PowerPoints"}`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="flex-1" />
        <Button type="primary" icon={<Plus size={16} />} onClick={() => setEditing({ open: true, pdf: null })}>
          Add {spec.noun}
        </Button>
      </div>

      <ErrorStrip error={error} />

      <Table
        className="camp-table"
        rowKey="pdf_id"
        columns={columns}
        dataSource={visible}
        loading={isLoading}
        pagination={{ defaultPageSize: 20, hideOnSinglePage: true, className: "!px-4" }}
        locale={{
          emptyText: search
            ? "No files match this search"
            : `No ${kind === "pdf" ? "PDFs" : "PowerPoints"} in this section yet`,
        }}
      />

      <FileModal
        open={editing.open}
        sectionId={sectionId}
        kind={kind}
        pdf={editing.pdf}
        onClose={() => setEditing({ open: false, pdf: null })}
      />
    </div>
  );
}
