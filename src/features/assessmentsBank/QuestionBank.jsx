import { useMemo, useState } from "react";
import { App, Button, Dropdown, Empty, Image, Input, Modal, Table, Tabs } from "antd";
import dayjs from "dayjs";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  MoreVertical,
  Music,
  Pencil,
  Plus,
  Search,
} from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { downloadSheet } from "@/lib/excel";
import { errorText } from "@/lib/http";
import { textDir } from "@/lib/format";
import { cn } from "@/lib/cn";
import { splitAnswers, useDeleteQuestion, useQuestions } from "./api";
import QuestionEditor, { letter } from "./QuestionEditor";

const attachmentsOf = (q) =>
  [
    q?.question_image && { key: "image", label: "Image", icon: ImageIcon, url: q.question_image },
    q?.question_audio && { key: "audio", label: "Audio", icon: Music, url: q.question_audio },
    q?.question_pdf && { key: "pdf", label: "PDF", icon: FileText, url: q.question_pdf },
  ].filter(Boolean);

function AttachmentsModal({ question, onClose }) {
  const items = attachmentsOf(question);
  return (
    <Modal
      open={!!question}
      onCancel={onClose}
      title={`Attachments (${items.length})`}
      width={600}
      footer={<Button onClick={onClose}>Close</Button>}
      destroyOnClose
    >
      {question && (
        <p className="mb-3 rounded-lg bg-surface px-3 py-2 text-sm text-ink" dir={textDir(question.question_text)}>
          {question.question_text}
        </p>
      )}
      {!items.length ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="This question has no attachments" />
      ) : (
        <Tabs
          centered
          items={items.map((a) => ({
            key: a.key,
            label: (
              <span className="inline-flex items-center gap-1.5">
                <a.icon size={14} /> {a.label}
              </span>
            ),
            children: (
              <div className="flex flex-col items-center gap-3 p-2">
                {a.key === "image" && (
                  <Image src={a.url} alt="Question image" className="max-h-96 rounded-lg object-contain" />
                )}
                {a.key === "audio" && <audio src={a.url} controls className="w-full" />}
                {a.key === "pdf" && (
                  <div className="flex w-full flex-col items-center gap-2 rounded-xl bg-surface p-6 text-muted">
                    <FileText size={32} />
                    <span className="text-sm">PDF document</span>
                  </div>
                )}
                <Button icon={<ExternalLink size={15} />} href={a.url} target="_blank">
                  {a.key === "image" ? "Open full image" : a.key === "audio" ? "Download audio" : "Open PDF"}
                </Button>
              </div>
            ),
          }))}
        />
      )}
    </Modal>
  );
}

function AnswerList({ question }) {
  const answers = splitAnswers(question);
  const valid = question.question_valid_answer;
  const matched = answers.includes(valid);
  return (
    <div className="flex min-w-48 flex-col gap-1">
      {answers.map((a, i) => {
        const ok = a === valid;
        return (
          <span
            key={i}
            dir={textDir(a)}
            className={cn("flex items-center gap-1.5 text-[13px]", ok ? "font-semibold text-emerald-700" : "text-ink")}
          >
            <span
              className={cn(
                "grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-bold",
                ok ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"
              )}
            >
              {letter(i)}
            </span>
            {a}
            {ok && <CheckCircle2 size={14} className="shrink-0" />}
          </span>
        );
      })}
      {!matched && (
        <span className="mt-1">
          <Pill tone="amber">{valid ? `Correct answer not in the list: ${valid}` : "No correct answer set"}</Pill>
        </span>
      )}
    </div>
  );
}

// One question bank screen: the list, search, add / edit / delete, the
// attachments viewer and (for the placement test) an Excel export.
export default function QuestionBank({
  bank,
  scopeId,
  title,
  subtitle,
  crumbs,
  back,
  initialAnswers,
  exportName,
}) {
  const { message, modal } = App.useApp();
  const { data: questions = [], isLoading, isFetching, error } = useQuestions(bank, scopeId);
  const remove = useDeleteQuestion(bank, scopeId);
  const [search, setSearch] = useState("");
  const [editor, setEditor] = useState({ open: false, question: null });
  const [viewing, setViewing] = useState(null);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return questions;
    return questions.filter((x) =>
      [x.question_id, x.question_text, x.question_answers, x.question_valid_answer]
        .map((v) => String(v ?? "").toLowerCase())
        .some((v) => v.includes(q))
    );
  }, [questions, search]);

  const confirmDelete = (q) =>
    modal.confirm({
      title: "Delete this question?",
      content: (
        <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800" dir={textDir(q.question_text)}>
          {q.question_text}
        </p>
      ),
      okText: "Delete question",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await remove.mutateAsync(q.question_id);
          message.success(res?.message || "Question deleted");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  const onExport = async () => {
    if (!visible.length) return message.warning("No questions to export.");
    await downloadSheet({
      fileName: `${exportName}_${dayjs().format("YYYY-MM-DD")}.xlsx`,
      sheetName: "Questions",
      columns: [
        { header: "Question ID", key: "id", width: 12 },
        { header: "Question", key: "text", width: 50 },
        { header: "Answers", key: "answers", width: 50 },
        { header: "Correct answer", key: "valid", width: 26 },
        { header: "Image", key: "image", width: 30 },
        { header: "Audio", key: "audio", width: 30 },
        { header: "PDF", key: "pdf", width: 30 },
      ],
      rows: visible.map((q) => ({
        id: q.question_id,
        text: q.question_text,
        answers: splitAnswers(q).join(" | "),
        valid: q.question_valid_answer,
        image: q.question_image || "",
        audio: q.question_audio || "",
        pdf: q.question_pdf || "",
      })),
    });
    message.success(`Excel downloaded with ${visible.length} questions`);
  };

  const columns = [
    {
      title: "Question",
      key: "question",
      render: (_, q) => {
        const files = attachmentsOf(q);
        return (
          <div className="flex min-w-64 max-w-xl items-start gap-3">
            {q.question_image ? (
              <Image
                src={q.question_image}
                alt=""
                width={56}
                height={56}
                className="shrink-0 rounded-lg object-cover"
                rootClassName="shrink-0"
              />
            ) : (
              <span className="grid size-14 shrink-0 place-items-center rounded-lg bg-surface text-slate-300">
                <ImageIcon size={20} />
              </span>
            )}
            <div className="min-w-0">
              <p className="whitespace-pre-wrap text-[13px] font-medium text-ink" dir={textDir(q.question_text)}>
                {q.question_text}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                <span>#{q.question_id}</span>
                {files.map((f) => (
                  <Pill key={f.key} tone={f.key === "pdf" ? "red" : f.key === "audio" ? "blue" : "green"}>
                    <f.icon size={11} /> {f.label}
                  </Pill>
                ))}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      title: "Answers",
      key: "answers",
      render: (_, q) => <AnswerList question={q} />,
    },
    {
      title: "Actions",
      key: "actions",
      width: 130,
      render: (_, q) => {
        const count = attachmentsOf(q).length;
        return (
          <div className="flex items-center gap-1">
            <Button size="small" icon={<Pencil size={14} />} onClick={() => setEditor({ open: true, question: q })}>
              Edit
            </Button>
            <Dropdown
              trigger={["click"]}
              menu={{
                items: [
                  { key: "attachments", label: `View attachments (${count})`, disabled: !count },
                  { type: "divider" },
                  { key: "delete", label: "Delete question", danger: true },
                ],
                onClick: ({ key }) => (key === "delete" ? confirmDelete(q) : setViewing(q)),
              }}
            >
              <Button type="text" size="small" className="!h-8" icon={<MoreVertical size={16} />} aria-label="More" />
            </Dropdown>
          </div>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        crumbs={crumbs}
        title={title}
        subtitle={subtitle ?? (isLoading ? " " : `${questions.length} ${questions.length === 1 ? "question" : "questions"}`)}
        back={back}
        actions={
          <>
            {exportName && (
              <Button icon={<Download size={16} />} onClick={onExport} disabled={!visible.length}>
                Export to Excel
              </Button>
            )}
            <Button type="primary" icon={<Plus size={16} />} onClick={() => setEditor({ open: true, question: null })}>
              Add question
            </Button>
          </>
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Input
            allowClear
            className="w-full sm:!w-72"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search questions and answers"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {error && (
          <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>
        )}

        <Table
          className="camp-table"
          rowKey="question_id"
          columns={columns}
          dataSource={visible}
          loading={isFetching}
          scroll={{ x: 900 }}
          locale={{ emptyText: search ? "No questions match this search" : "No questions yet" }}
          pagination={{
            pageSize: 10,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50, 100],
            showTotal: (total) => `${total} ${total === 1 ? "question" : "questions"}`,
            className: "!px-4",
          }}
        />
      </div>

      <QuestionEditor
        open={editor.open}
        bank={bank}
        scopeId={scopeId}
        question={editor.question}
        initialAnswers={initialAnswers}
        onClose={() => setEditor({ open: false, question: null })}
      />
      <AttachmentsModal question={viewing} onClose={() => setViewing(null)} />
    </>
  );
}
