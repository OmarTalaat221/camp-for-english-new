import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { App, Button, Dropdown, Form, Input, Modal, Switch, Table } from "antd";
import {
  FileText,
  ListChecks,
  Mic,
  Paperclip,
  Pencil,
  Plus,
  Presentation,
  Search,
  Trash2,
  Video,
} from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { errorText } from "@/lib/http";
import {
  isSectionExamShown,
  levelPaths,
  useAddSection,
  useDeleteSection,
  useEditSection,
  useLevel,
  useSections,
  useSetSectionExamAttachment,
  useToggleSectionExam,
} from "./api";
import { ErrorStrip, ExamAttachmentCell, ExamAttachmentModal, MenuButton } from "./shared";

/* ------------------------------------------------------------------ *
 * Add / rename a section
 * ------------------------------------------------------------------ */

function SectionFormModal({ open, levelId, section, onClose }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const add = useAddSection(levelId);
  const edit = useEditSection(levelId);

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (section) form.setFieldsValue({ section_name: section.section_name });
  }, [open, section, form]);

  const submit = async () => {
    const { section_name } = await form.validateFields();
    const name = section_name.trim();
    // edit_section.php answers "error" when nothing changed.
    if (section && name === section.section_name) return onClose();
    try {
      const res = section
        ? await edit.mutateAsync({ sectionId: section.section_id, name })
        : await add.mutateAsync(name);
      message.success(res?.message || (section ? "Section renamed" : "Section added"));
      onClose();
    } catch (err) {
      message.error(errorText(err));
    }
  };

  return (
    <Modal
      open={open}
      title={section ? "Rename section" : "Add section"}
      okText={section ? "Save" : "Add section"}
      onOk={submit}
      confirmLoading={add.isPending || edit.isPending}
      onCancel={onClose}
      destroyOnClose
    >
      <Form form={form} layout="vertical" className="mt-4" onFinish={submit}>
        <Form.Item
          name="section_name"
          label="Section name"
          rules={[{ required: true, whitespace: true, message: "Enter the section's name." }]}
        >
          <Input autoFocus placeholder="e.g. Unit 1" dir="auto" />
        </Form.Item>
      </Form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * Sections of a level
 * ------------------------------------------------------------------ */

const CONTENT = [
  { key: "videos", label: "Videos", icon: Video },
  { key: "pdfs", label: "PDFs", icon: FileText },
  { key: "voices", label: "Voices", icon: Mic },
  { key: "powerpoint", label: "PowerPoint", icon: Presentation },
];

export default function SectionsPage() {
  const { levelId } = useParams();
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  const { level } = useLevel(levelId);
  const { data: sections = [], isLoading, error } = useSections(levelId);
  const toggleExam = useToggleSectionExam(levelId);
  const remove = useDeleteSection(levelId);
  const attach = useSetSectionExamAttachment(levelId);
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [dialog, setDialog] = useState({ type: null, section: null });
  const open = (type, section = null) => setDialog({ type, section });
  const close = () => setDialog({ type: null, section: null });

  const levelName = level?.level_name || `Level #${levelId}`;

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? sections.filter((s) => `${s.section_name} ${s.section_id}`.toLowerCase().includes(q)) : sections;
  }, [sections, search]);

  const confirmExamSwitch = (section) => {
    const showing = !isSectionExamShown(section);
    modal.confirm({
      title: `${showing ? "Show" : "Hide"} the exam for ${section.section_name}?`,
      content: showing ? "Students will see this section's exam." : "Students won't see this section's exam until it is shown again.",
      okText: showing ? "Show exam" : "Hide exam",
      okButtonProps: { danger: !showing },
      onOk: async () => {
        setBusyId(section.section_id);
        try {
          const res = await toggleExam.mutateAsync(section.section_id);
          message.success(res?.message || "Exam updated");
        } catch (err) {
          message.error(errorText(err));
        } finally {
          setBusyId(null);
        }
      },
    });
  };

  const confirmDelete = (section) =>
    modal.confirm({
      title: `Delete ${section.section_name}?`,
      content: "The section is removed from this level. This can't be undone.",
      okText: "Delete section",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await remove.mutateAsync(section.section_id);
          message.success(res?.message || "Section deleted");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  const menuItems = (section) => [
    ...CONTENT.map((c) => ({ key: c.key, label: c.label, icon: <c.icon size={15} /> })),
    { key: "questions", label: "Exam questions", icon: <ListChecks size={15} /> },
    { type: "divider" },
    { key: "rename", label: "Rename section", icon: <Pencil size={15} /> },
    {
      key: "attach",
      label: section.exam_attach_link ? "Replace exam attachment" : "Add exam attachment",
      icon: <Paperclip size={15} />,
    },
    { type: "divider" },
    { key: "delete", label: "Delete section", icon: <Trash2 size={15} />, danger: true },
  ];

  const onMenu = (section, key) => {
    if (CONTENT.some((c) => c.key === key)) return navigate(levelPaths.section(levelId, section.section_id, key));
    ({
      questions: () => navigate(levelPaths.sectionQuestions(levelId, section.section_id)),
      rename: () => open("edit", section),
      attach: () => open("attach", section),
      delete: () => confirmDelete(section),
    })[key]?.();
  };

  const columns = [
    {
      title: "Section",
      key: "section",
      render: (_, s) => (
        <div className="min-w-40">
          <Link
            to={levelPaths.section(levelId, s.section_id)}
            className="font-semibold text-ink hover:text-teal-900"
            dir="auto"
          >
            {s.section_name}
          </Link>
          <div className="mt-0.5 text-xs text-muted">#{s.section_id}</div>
        </div>
      ),
    },
    {
      title: "Section exam",
      key: "exam",
      width: 150,
      render: (_, s) => {
        const shown = isSectionExamShown(s);
        return (
          <div className="flex items-center gap-2 whitespace-nowrap">
            <Switch
              size="small"
              checked={shown}
              loading={busyId === s.section_id}
              onChange={() => confirmExamSwitch(s)}
            />
            <span className={shown ? "text-xs text-ink" : "text-xs text-muted"}>{shown ? "Shown" : "Hidden"}</span>
          </div>
        );
      },
    },
    {
      title: "Exam attachment",
      key: "attachment",
      render: (_, s) => <ExamAttachmentCell link={s.exam_attach_link} type={s.exam_attach_type} />,
    },
    {
      title: "",
      key: "actions",
      align: "right",
      render: (_, s) => (
        <div className="flex items-center justify-end gap-1.5">
          <Link to={levelPaths.section(levelId, s.section_id)}>
            <Button size="small" className="!h-8 !rounded-lg">
              Open content
            </Button>
          </Link>
          <Dropdown trigger={["click"]} menu={{ items: menuItems(s), onClick: ({ key }) => onMenu(s, key) }}>
            <MenuButton />
          </Dropdown>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Levels", to: levelPaths.list }, { label: levelName }, { label: "Sections" }]}
        title={`${levelName} sections`}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            {sections.length} {sections.length === 1 ? "section" : "sections"}
            {level?.track_name && <Pill tone="teal">{level.track_name}</Pill>}
          </span>
        }
        back={levelPaths.list}
        actions={
          <>
            <Link to={levelPaths.questions(levelId)}>
              <Button icon={<ListChecks size={16} />}>Level exam questions</Button>
            </Link>
            <Button type="primary" icon={<Plus size={16} />} onClick={() => open("add")}>
              Add section
            </Button>
          </>
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Input
            allowClear
            className="w-full sm:!w-64"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search sections"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <ErrorStrip error={error} />

        <Table
          className="camp-table"
          rowKey="section_id"
          columns={columns}
          dataSource={visible}
          loading={isLoading}
          scroll={{ x: 760 }}
          pagination={{ defaultPageSize: 20, hideOnSinglePage: true, className: "!px-4" }}
          locale={{ emptyText: search ? "No sections match this search" : "No sections in this level yet" }}
        />
      </div>

      <SectionFormModal
        open={dialog.type === "add" || dialog.type === "edit"}
        levelId={levelId}
        section={dialog.type === "edit" ? dialog.section : null}
        onClose={close}
      />
      <ExamAttachmentModal
        target={dialog.type === "attach" ? dialog.section : null}
        name={dialog.section?.section_name}
        currentLink={dialog.section?.exam_attach_link}
        pdfOnly
        onSave={({ file, onProgress }) => attach.mutateAsync({ sectionId: dialog.section.section_id, file, onProgress })}
        onClose={close}
      />
    </>
  );
}
