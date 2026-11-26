import { useEffect, useMemo, useState } from "react";
import { useHref, useLocation, useParams } from "react-router-dom";
import { App, Button, Dropdown, Modal, Select, Table, Upload } from "antd";
import { Award, ExternalLink, FilePlus2, FileText, MoreVertical, Upload as UploadIcon } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { useStudentProfile } from "@/features/students/api";
import { errorText } from "@/lib/http";
import { MEDIA, fileNameOf } from "@/lib/media";
import { useAddCertificate, useCertificates, useDeleteCertificate } from "./api";

// Levels the student has been on, from the profile, so an uploaded
// certificate can say which level it is for.
const levelsOf = (profile) => {
  const map = new Map();
  (profile?.student_subscriptions || []).forEach((s) => {
    const id = s.level_data?.level_id ?? s.level_id;
    if (id && Number(id) !== 0) map.set(String(id), s.level_data?.level_name || `Level #${id}`);
  });
  (profile?.student_levels || []).forEach((l) => {
    if (l.level_id && !map.has(String(l.level_id))) map.set(String(l.level_id), l.level_name || `Level #${l.level_id}`);
  });
  return map;
};

function UploadCertificateModal({ open, studentId, levels, onClose }) {
  const { message } = App.useApp();
  const [file, setFile] = useState(null);
  const [levelId, setLevelId] = useState();
  const [progress, setProgress] = useState(0);
  const add = useAddCertificate(studentId);

  useEffect(() => {
    if (open) {
      setFile(null);
      setLevelId(undefined);
      setProgress(0);
    }
  }, [open]);

  const submit = async () => {
    if (!file) return message.warning("Choose the certificate file first.");
    try {
      const res = await add.mutateAsync({ file, levelId, onProgress: setProgress });
      message.success(res?.message || "Certificate added");
      onClose();
    } catch (err) {
      message.error(errorText(err));
    }
  };

  return (
    <Modal
      open={open}
      title="Upload a certificate"
      okText="Upload"
      onOk={submit}
      okButtonProps={{ disabled: !file }}
      confirmLoading={add.isPending}
      onCancel={add.isPending ? undefined : onClose}
      destroyOnClose
    >
      <div className="mt-4 flex flex-col gap-4">
        <Upload.Dragger
          accept={MEDIA.file.accept}
          multiple={false}
          maxCount={1}
          beforeUpload={(f) => {
            setFile(f);
            return false;
          }}
          onRemove={() => setFile(null)}
          fileList={file ? [{ uid: "-1", name: file.name, status: add.isPending ? "uploading" : "done", percent: progress }] : []}
        >
          <div className="flex flex-col items-center gap-2 py-2">
            <UploadIcon size={32} className="text-teal-600" />
            <p className="text-sm font-semibold text-ink">Click or drop the certificate here</p>
            <p className="text-xs text-muted">PDF or PowerPoint, up to 50 MB</p>
          </div>
        </Upload.Dragger>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink">For level (optional)</span>
          <Select
            allowClear
            className="w-full"
            placeholder="Which level this certificate is for"
            value={levelId}
            onChange={setLevelId}
            options={[...levels].map(([value, label]) => ({ value, label }))}
            notFoundContent="This student hasn't been on a level yet"
          />
        </label>
      </div>
    </Modal>
  );
}

export default function StudentCertificatesPage() {
  const { studentId } = useParams();
  const { state } = useLocation();
  const { message, modal } = App.useApp();
  const { data: profile } = useStudentProfile(studentId);
  const { data: certificates = [], isLoading, error } = useCertificates(studentId);
  const remove = useDeleteCertificate(studentId);
  const [uploading, setUploading] = useState(false);
  const createHref = useHref(`/certificate/${studentId}`);

  // The old screen read the name from navigation state only and crashed on a
  // refresh; the profile is the fallback.
  const name = profile?.name || state?.student?.name || "Student";
  const levels = useMemo(() => levelsOf(profile), [profile]);

  const confirmDelete = (c) =>
    modal.confirm({
      title: "Delete this certificate?",
      content: "The student will no longer see it in the app. This can't be undone.",
      okText: "Delete certificate",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await remove.mutateAsync(c.certificate_id);
          message.success(res?.message || "Certificate deleted");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  const columns = [
    {
      title: "Certificate",
      key: "file",
      render: (_, c) => (
        <a
          href={c.certificate_link}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2.5 text-ink hover:text-teal-900"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600">
            <FileText size={18} />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-semibold">{fileNameOf(c.certificate_link)}</span>
            <span className="text-xs text-muted">#{c.certificate_id}</span>
          </span>
        </a>
      ),
    },
    {
      title: "Level",
      dataIndex: "level_id",
      render: (v) =>
        v && Number(v) !== 0 ? (
          <Pill tone="teal">{levels.get(String(v)) || `Level #${v}`}</Pill>
        ) : (
          <span className="text-muted">-</span>
        ),
    },
    {
      title: "",
      key: "actions",
      align: "right",
      render: (_, c) => (
        <div className="flex items-center justify-end gap-1.5">
          <Button size="small" className="!h-8" icon={<ExternalLink size={15} />} href={c.certificate_link} target="_blank">
            Open
          </Button>
          <Dropdown
            trigger={["click"]}
            menu={{ items: [{ key: "delete", label: "Delete certificate", danger: true }], onClick: () => confirmDelete(c) }}
          >
            <Button type="text" size="small" className="!h-8" icon={<MoreVertical size={16} />} aria-label="More actions" />
          </Dropdown>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        back
        crumbs={[
          { label: "Students", to: "/students" },
          { label: name, to: `/students/${studentId}` },
          { label: "Certificates" },
        ]}
        title="Certificates"
        subtitle={name}
        actions={
          <>
            <Button icon={<Award size={16} />} href={createHref} target="_blank">
              Create certificate
            </Button>
            <Button type="primary" icon={<FilePlus2 size={16} />} onClick={() => setUploading(true)}>
              Upload certificate
            </Button>
          </>
        }
      />

      <div className="card overflow-hidden">
        {error && (
          <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>
        )}
        <Table
          className="camp-table"
          rowKey="certificate_id"
          columns={columns}
          dataSource={certificates}
          loading={isLoading}
          scroll={{ x: 560 }}
          locale={{ emptyText: "No certificates uploaded for this student yet" }}
          pagination={{ pageSize: 10, hideOnSinglePage: true, className: "!px-4" }}
        />
      </div>

      <UploadCertificateModal open={uploading} studentId={studentId} levels={levels} onClose={() => setUploading(false)} />
    </>
  );
}
