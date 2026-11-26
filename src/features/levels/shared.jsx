import { useEffect, useState } from "react";
import { App, Button, Modal, Progress, Upload } from "antd";
import { FileText, MoreVertical, Paperclip, UploadCloud, X } from "lucide-react";
import { MEDIA } from "@/lib/media";
import { errorText } from "@/lib/http";

// Small pieces the level, section and section-content screens share.

export const ErrorStrip = ({ error }) =>
  error ? <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div> : null;

export const MenuButton = (props) => (
  <Button size="small" className="!h-8 !w-8 !rounded-lg" icon={<MoreVertical size={16} />} aria-label="More actions" {...props} />
);

// Pick one file without uploading it yet; the save button uploads it.
export function FilePicker({ accept, file, onChange, label = "Choose file", hint }) {
  return (
    <div>
      <Upload
        accept={accept}
        maxCount={1}
        showUploadList={false}
        beforeUpload={(f) => {
          onChange(f);
          return false;
        }}
      >
        <Button icon={<UploadCloud size={15} />}>{file ? "Choose another file" : label}</Button>
      </Upload>
      {file && (
        <div className="mt-2 flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm">
          <Paperclip size={14} className="shrink-0 text-muted" />
          <span className="min-w-0 flex-1 truncate text-ink">{file.name}</span>
          <Button type="text" size="small" icon={<X size={14} />} onClick={() => onChange(null)} aria-label="Remove file" />
        </div>
      )}
      {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export const UploadProgress = ({ percent }) =>
  percent == null ? null : (
    <div className="mt-3">
      <p className="mb-1 text-xs text-muted">{percent < 100 ? "Uploading…" : "Saving…"}</p>
      <Progress percent={percent} size="small" showInfo={false} />
    </div>
  );

// What a level or section exam attachment looks like in a table cell.
export function ExamAttachmentCell({ link, type }) {
  if (!link) return <span className="text-xs text-muted">None</span>;
  if (type === "voice") return <audio src={link} controls preload="none" className="h-8 w-56 max-w-full" />;
  return (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-brand-600 hover:text-brand-700"
    >
      <FileText size={15} /> Open PDF
    </a>
  );
}

// Upload (or replace) the exam attachment of a level or a section.
// `onSave({ file, onProgress })` uploads and saves it. The old section screen
// only offered PDFs (`accept=".pdf"`); the old level screen took any file the
// upload endpoint accepts (PDF or PowerPoint). `pdfOnly` keeps that split.
export function ExamAttachmentModal({ target, name, currentLink, onSave, onClose, pdfOnly = false }) {
  const { message } = App.useApp();
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(null);

  useEffect(() => {
    setFile(null);
    setProgress(null);
  }, [target]);

  const pick = (f) => {
    if (f && pdfOnly && !/\.pdf$/i.test(f.name)) {
      message.error("Choose a PDF file.");
      return;
    }
    setFile(f);
  };

  const submit = async () => {
    if (!file) return message.warning("Choose the PDF to attach first");
    setProgress(0);
    try {
      const res = await onSave({ file, onProgress: setProgress });
      message.success(res?.message || "Exam attachment saved");
      onClose();
    } catch (err) {
      message.error(errorText(err));
      setProgress(null);
    }
  };

  return (
    <Modal
      open={!!target}
      title={currentLink ? "Replace exam attachment" : "Add exam attachment"}
      okText="Save attachment"
      onOk={submit}
      confirmLoading={progress != null}
      onCancel={progress != null ? undefined : onClose}
      maskClosable={progress == null}
      destroyOnClose
    >
      <p className="mb-4 text-sm text-muted">
        For <span className="font-semibold text-ink">{name}</span>. Students see it with the exam.
      </p>
      {currentLink && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-line bg-surface px-3 py-2 text-sm">
          <span className="text-muted">Current attachment</span>
          <ExamAttachmentCell link={currentLink} />
        </div>
      )}
      <FilePicker
        accept={pdfOnly ? ".pdf,application/pdf" : MEDIA.file.accept}
        file={file}
        onChange={pick}
        label="Choose PDF"
        hint={pdfOnly ? "A PDF file, up to 50 MB." : "PDF or PowerPoint, up to 50 MB."}
      />
      <UploadProgress percent={progress} />
    </Modal>
  );
}
