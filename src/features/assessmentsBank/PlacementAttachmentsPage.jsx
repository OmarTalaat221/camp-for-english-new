import { useState } from "react";
import { Alert, App, Button, Modal, Table, Upload } from "antd";
import { ExternalLink, FileText, UploadCloud } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { fileNameOf, uploadMedia } from "@/lib/media";
import { errorText } from "@/lib/http";
import { usePlacementAttachments, useSavePlacementAttachment } from "./api";

// Upload a PDF for the placement test. Saving replaces whatever is there: the
// PHP deletes every row before inserting the new one.
function UploadModal({ open, replacing, onClose }) {
  const { message } = App.useApp();
  const save = useSavePlacementAttachment();
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(null);

  const close = () => {
    if (progress !== null) return;
    setFile(null);
    onClose();
  };

  const submit = async () => {
    if (!file) return message.warning("Choose a PDF file first.");
    setProgress(0);
    try {
      const link = await uploadMedia("file", file, { onProgress: setProgress });
      const res = await save.mutateAsync({ type: "pdf", link });
      message.success(res?.message || "Placement attachment saved");
      setProgress(null);
      setFile(null);
      onClose();
    } catch (err) {
      setProgress(null);
      message.error(errorText(err) || "The file didn't upload.");
    }
  };

  const busy = progress !== null;

  return (
    <Modal
      open={open}
      onCancel={close}
      title={replacing ? "Replace placement attachment" : "Add placement attachment"}
      okText={busy ? (progress < 100 ? `Uploading ${progress}%` : "Saving…") : "Upload PDF"}
      onOk={submit}
      confirmLoading={busy}
      cancelButtonProps={{ disabled: busy }}
      maskClosable={!busy}
      destroyOnClose
    >
      {replacing && (
        <Alert
          className="!mb-3"
          type="warning"
          showIcon
          message="The placement test keeps one attachment. Uploading a new PDF replaces the current one."
        />
      )}
      <Upload.Dragger
        accept=".pdf,application/pdf"
        maxCount={1}
        showUploadList={false}
        disabled={busy}
        beforeUpload={(f) => {
          if (!/\.pdf$/i.test(f.name)) message.warning("Choose a PDF file.");
          else setFile(f);
          return false;
        }}
      >
        <div className="flex flex-col items-center gap-1.5 py-4">
          <UploadCloud size={28} className="text-brand-500" />
          <p className="text-sm font-medium text-ink">{file ? file.name : "Click or drop a PDF here"}</p>
          <p className="text-xs text-muted">{file ? "Click to choose a different file" : "PDF only, up to 50 MB"}</p>
        </div>
      </Upload.Dragger>
    </Modal>
  );
}

// Old /levels/placementAttachment.
export default function PlacementAttachmentsPage() {
  const { data = [], isFetching, error } = usePlacementAttachments();
  const [open, setOpen] = useState(false);

  const columns = [
    {
      title: "Attachment",
      key: "attachment",
      render: (_, row) => {
        const isPdf = row.exam_attach_type === "pdf";
        return (
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600">
              <FileText size={18} />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold text-ink">{fileNameOf(row.exam_attach_link)}</p>
              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                <span>#{row.attachment_id}</span>
                <Pill tone={isPdf ? "orange" : "blue"}>{String(row.exam_attach_type || "file").toUpperCase()}</Pill>
              </div>
            </div>
          </div>
        );
      },
    },
    {
      title: "Preview",
      key: "preview",
      render: (_, row) =>
        row.exam_attach_type === "pdf" ? (
          <Button icon={<ExternalLink size={15} />} href={row.exam_attach_link} target="_blank">
            Open PDF
          </Button>
        ) : (
          <audio controls src={row.exam_attach_link} className="max-w-72" />
        ),
    },
  ];

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Levels", to: "/levels" }, { label: "Placement attachments" }]}
        title="Placement attachments"
        subtitle="The file students get with the placement test"
        actions={
          <Button type="primary" icon={<UploadCloud size={16} />} onClick={() => setOpen(true)}>
            {data.length ? "Replace attachment" : "Add attachment"}
          </Button>
        }
      />

      <div className="card overflow-hidden">
        {error && <div className="bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>}
        <Table
          className="camp-table"
          rowKey="attachment_id"
          columns={columns}
          dataSource={data}
          loading={isFetching}
          pagination={false}
          locale={{ emptyText: "No placement attachment yet" }}
        />
      </div>

      <UploadModal open={open} replacing={data.length > 0} onClose={() => setOpen(false)} />
    </>
  );
}
