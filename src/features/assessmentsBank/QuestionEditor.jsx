import { useEffect, useRef, useState } from "react";
import { Alert, App, Button, Drawer, Form, Input, Radio, Upload } from "antd";
import { CheckCircle2, ExternalLink, FileText, Image as ImageIcon, Music, Plus, Trash2, Undo2 } from "lucide-react";
import { MEDIA, fileNameOf, uploadMedia } from "@/lib/media";
import { errorText } from "@/lib/http";
import { textDir } from "@/lib/format";
import { cn } from "@/lib/cn";
import { ANSWER_SEP, splitAnswers, useSaveQuestion } from "./api";

export const letter = (i) => (i < 26 ? String.fromCharCode(65 + i) : String(i + 1));

const AUDIO_EXT = /\.(mp3|m4a|mp4|wav|ogg|webm|aac)$/i;

// The three files a question can carry, and the upload kind each one uses.
const KINDS = {
  image: {
    label: "Image",
    media: "image",
    accept: "image/*",
    icon: ImageIcon,
    check: (f) => (String(f.type).startsWith("image/") ? null : "Choose an image file."),
  },
  audio: {
    label: "Audio",
    media: "voice",
    accept: MEDIA.voice.accept,
    icon: Music,
    check: (f) => (String(f.type).startsWith("audio/") || AUDIO_EXT.test(f.name) ? null : "Choose an audio file."),
  },
  pdf: {
    label: "PDF",
    media: "file",
    accept: ".pdf,application/pdf",
    icon: FileText,
    check: (f) => (/\.pdf$/i.test(f.name) ? null : "Choose a PDF file."),
  },
};

const NO_FILES = { image: null, audio: null, pdf: null };

function MediaField({ kind, current, file, onPick, onClear, locked, note }) {
  const spec = KINDS[kind];
  const Icon = spec.icon;
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const shown = preview || current || "";
  const status = file ? `New: ${file.name}` : current ? fileNameOf(current) : "None";

  return (
    <div className="rounded-xl border border-line bg-white p-3">
      <div className="flex items-center gap-3">
        {kind === "image" && shown ? (
          <img src={shown} alt="" className="size-12 shrink-0 rounded-lg object-cover" />
        ) : (
          <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-surface text-muted">
            <Icon size={18} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-ink">
            {spec.label} <span className="font-normal text-muted">(optional)</span>
          </p>
          <p className={cn("truncate text-xs", file ? "text-brand-600" : "text-muted")}>{status}</p>
        </div>
        {kind === "pdf" && current && !file && (
          <Button size="small" type="text" icon={<ExternalLink size={14} />} href={current} target="_blank">
            Open
          </Button>
        )}
        {!locked && (
          <div className="flex shrink-0 items-center gap-1">
            {file && (
              <Button size="small" type="text" icon={<Undo2 size={14} />} onClick={onClear}>
                {current ? "Keep current" : "Remove"}
              </Button>
            )}
            <Upload
              accept={spec.accept}
              maxCount={1}
              showUploadList={false}
              beforeUpload={(f) => {
                onPick(f);
                return false;
              }}
            >
              <Button size="small">{shown ? "Replace" : "Choose file"}</Button>
            </Upload>
          </div>
        )}
      </div>
      {kind === "audio" && shown && <audio src={shown} controls className="mt-3 w-full" />}
      {note && <p className="mt-2 text-xs text-muted">{note}</p>}
    </div>
  );
}

function AnswersEditor({ answers, correct, onChange, onCorrect, onAdd, onRemove, error }) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-ink">
            Answers <span className="text-red-500">*</span>
          </p>
          <p className="text-xs text-muted">Pick the correct one with the circle on its left.</p>
        </div>
        <Button size="small" icon={<Plus size={14} />} onClick={onAdd}>
          Add answer
        </Button>
      </div>

      <Radio.Group value={correct} onChange={(e) => onCorrect(e.target.value)} className="!flex w-full flex-col gap-2">
        {answers.map((ans, i) => {
          const isCorrect = correct === i;
          return (
            <div
              key={i}
              className={cn(
                "flex items-center gap-2 rounded-xl border px-3 py-2 transition",
                isCorrect ? "border-emerald-400 bg-emerald-50" : "border-line bg-white"
              )}
            >
              <Radio value={i} aria-label={`Mark answer ${letter(i)} correct`} />
              <span
                className={cn(
                  "grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold",
                  isCorrect ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"
                )}
              >
                {letter(i)}
              </span>
              <Input
                variant="borderless"
                className="flex-1"
                placeholder={`Answer ${letter(i)}`}
                value={ans}
                dir={textDir(ans)}
                onChange={(e) => onChange(i, e.target.value)}
              />
              {answers.length > 2 && (
                <Button
                  type="text"
                  size="small"
                  danger
                  icon={<Trash2 size={15} />}
                  onClick={() => onRemove(i)}
                  aria-label={`Remove answer ${letter(i)}`}
                />
              )}
            </div>
          );
        })}
      </Radio.Group>

      {correct !== null && answers[correct]?.trim() && (
        <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 size={14} /> Correct answer: {answers[correct]}
        </p>
      )}
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  );
}

// Add or edit one multiple-choice question. Files are uploaded when the form
// is saved, then the question is saved with their links.
export default function QuestionEditor({ open, bank, scopeId, question, initialAnswers = 4, onClose }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const save = useSaveQuestion(bank, scopeId);
  const [answers, setAnswers] = useState([]);
  const [correct, setCorrect] = useState(null);
  const [answersError, setAnswersError] = useState("");
  const [files, setFiles] = useState(NO_FILES);
  const [stage, setStage] = useState("");
  const abort = useRef(null);
  const editing = !!question;

  useEffect(() => {
    if (!open) return;
    setFiles(NO_FILES);
    setAnswersError("");
    setStage("");
    if (question) {
      const list = splitAnswers(question);
      while (list.length < 2) list.push("");
      const idx = list.findIndex((a) => a === question.question_valid_answer);
      setAnswers(list);
      setCorrect(idx >= 0 ? idx : null);
      form.setFieldsValue({ question_text: question.question_text || "" });
    } else {
      setAnswers(Array.from({ length: initialAnswers }, () => ""));
      setCorrect(null);
      form.resetFields();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, question]);

  const close = () => {
    abort.current?.abort();
    abort.current = null;
    onClose();
  };

  const pick = (kind, file) => {
    const problem = KINDS[kind].check(file);
    if (problem) return message.warning(problem);
    setFiles((f) => ({ ...f, [kind]: file }));
  };

  const changeAnswer = (i, value) => {
    setAnswersError("");
    setAnswers((list) => list.map((a, j) => (j === i ? value : a)));
  };
  const addAnswer = () => setAnswers((list) => [...list, ""]);
  const removeAnswer = (i) => {
    if (answers.length <= 2) return;
    setAnswers((list) => list.filter((_, j) => j !== i));
    setCorrect((c) => (c === null ? null : c === i ? null : c > i ? c - 1 : c));
  };

  const checkAnswers = () => {
    const trimmed = answers.map((a) => a.trim());
    const filled = trimmed.filter(Boolean);
    if (filled.length < 2) return "Enter at least two answers.";
    if (correct === null) return "Choose the correct answer.";
    if (!trimmed[correct]) return "The correct answer can't be empty.";
    if (new Set(filled).size !== filled.length)
      return "Two answers are the same. Make each one different, because the correct answer is saved by its text.";
    if (filled.some((a) => a.includes(ANSWER_SEP))) return `An answer can't contain "${ANSWER_SEP}".`;
    return "";
  };

  const submit = async () => {
    let values;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    const problem = checkAnswers();
    if (problem) {
      setAnswersError(problem);
      return;
    }

    const trimmed = answers.map((a) => a.trim());
    const payload = {
      question_id: question?.question_id,
      question_text: values.question_text.trim(),
      question_answers: trimmed.filter(Boolean).join(ANSWER_SEP),
      question_valid_answer: trimmed[correct],
    };

    // The edit endpoints answer "error" when no row changed, so an untouched
    // form is not sent.
    if (
      editing &&
      !files.image &&
      !files.audio &&
      payload.question_text === String(question.question_text || "").trim() &&
      payload.question_answers === question.question_answers &&
      payload.question_valid_answer === question.question_valid_answer
    ) {
      message.info("Nothing changed.");
      close();
      return;
    }

    const ctrl = new AbortController();
    abort.current = ctrl;
    const up = async (kind) => {
      if (!files[kind]) return null;
      setStage(`Uploading ${KINDS[kind].label.toLowerCase()}…`);
      return uploadMedia(KINDS[kind].media, files[kind], { signal: ctrl.signal });
    };

    try {
      payload.question_image = (await up("image")) ?? (question?.question_image || "");
      payload.question_audio = (await up("audio")) ?? (question?.question_audio || "");
      if (!editing) payload.question_pdf = (await up("pdf")) ?? "";
    } catch (err) {
      setStage("");
      if (!ctrl.signal.aborted) message.error(errorText(err) || "A file didn't upload. The question wasn't saved.");
      return;
    }

    setStage("Saving…");
    try {
      const res = await save.mutateAsync(payload);
      message.success(res?.message || (editing ? "Question updated" : "Question added"));
      abort.current = null;
      onClose();
    } catch (err) {
      message.error(errorText(err));
    } finally {
      setStage("");
    }
  };

  const busy = !!stage;

  return (
    <Drawer
      open={open}
      onClose={busy ? undefined : close}
      maskClosable={!busy}
      width={640}
      forceRender
      title={<div className="text-base font-bold text-teal-900">{editing ? "Edit question" : "New question"}</div>}
      footer={
        <div className="flex items-center justify-end gap-2 py-1">
          <Button onClick={close} disabled={busy}>
            Cancel
          </Button>
          <Button type="primary" onClick={submit} loading={busy}>
            {stage || (editing ? "Save changes" : "Add question")}
          </Button>
        </div>
      }
    >
      <Form form={form} layout="vertical" requiredMark>
        <Form.Item
          label="Question"
          name="question_text"
          rules={[{ required: true, whitespace: true, message: "Write the question." }]}
        >
          <Input.TextArea autoSize={{ minRows: 3, maxRows: 8 }} placeholder="Type the question students will see" />
        </Form.Item>
      </Form>

      <AnswersEditor
        answers={answers}
        correct={correct}
        error={answersError}
        onChange={changeAnswer}
        onCorrect={(i) => {
          setAnswersError("");
          setCorrect(i);
        }}
        onAdd={addAnswer}
        onRemove={removeAnswer}
      />

      <div className="mt-6">
        <p className="mb-2 text-sm font-semibold text-ink">Attachments</p>
        <div className="flex flex-col gap-2">
          <MediaField
            kind="image"
            current={question?.question_image}
            file={files.image}
            onPick={(f) => pick("image", f)}
            onClear={() => setFiles((x) => ({ ...x, image: null }))}
          />
          <MediaField
            kind="audio"
            current={question?.question_audio}
            file={files.audio}
            onPick={(f) => pick("audio", f)}
            onClear={() => setFiles((x) => ({ ...x, audio: null }))}
          />
          <MediaField
            kind="pdf"
            current={question?.question_pdf}
            file={files.pdf}
            locked={editing}
            note={editing ? "A question's PDF is set when it is created and can't be changed here." : null}
            onPick={(f) => pick("pdf", f)}
            onClear={() => setFiles((x) => ({ ...x, pdf: null }))}
          />
        </div>
        {editing && (
          <Alert
            className="!mt-3"
            type="info"
            showIcon
            message="Choosing a new image or audio replaces the current one when you save."
          />
        )}
      </div>
    </Drawer>
  );
}
