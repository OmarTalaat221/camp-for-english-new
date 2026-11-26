import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { App, Button, Checkbox, Input, Radio, Rate, Select, Switch, Tooltip } from "antd";
import { ArrowDown, ArrowUp, Copy, Plus, PlusCircle, Trash2, X } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { cn } from "@/lib/cn";
import { errorText } from "@/lib/http";
import { QUESTION_TYPES, isChoiceType, useCreateForm } from "./api";
import { TYPE_ICONS } from "./FormModals";

let uid = 0;
const nextId = () => `q${Date.now()}_${uid++}`;

const newChoice = (text = "") => ({ id: nextId(), text });
const newQuestion = () => ({
  id: nextId(),
  question_text: "",
  question_type: "text",
  is_required: false,
  choices: [],
});

// What's wrong with one question, as a sentence, or "".
const problemOf = (q) => {
  if (!q.question_text.trim()) return "Write the question.";
  if (isChoiceType(q.question_type)) {
    if (q.choices.length < 2) return "Add at least two options.";
    if (q.choices.some((c) => !c.text.trim())) return "Fill in every option or remove the empty ones.";
  }
  return "";
};

function AnswerPreview({ q, onChoices }) {
  if (q.question_type === "text") {
    return <Input disabled placeholder="Short answer text" className="max-w-md" />;
  }

  if (q.question_type === "rate") {
    return (
      <div className="flex items-center gap-3">
        <Rate disabled value={0} />
        <span className="text-xs text-muted">Students answer with a rating.</span>
      </div>
    );
  }

  const Mark = q.question_type === "multiple_choice" ? Checkbox : Radio;
  const setText = (id, text) => onChoices(q.choices.map((c) => (c.id === id ? { ...c, text } : c)));
  return (
    <div className="flex flex-col gap-2">
      {q.choices.map((c, i) => (
        <div key={c.id} className="flex items-center gap-2">
          <Mark disabled />
          <Input
            value={c.text}
            dir="auto"
            placeholder={`Option ${i + 1}`}
            status={!c.text.trim() && q.touched ? "error" : undefined}
            onChange={(e) => setText(c.id, e.target.value)}
            onPressEnter={() => onChoices([...q.choices, newChoice()])}
          />
          <Button
            type="text"
            danger
            icon={<X size={15} />}
            aria-label="Remove option"
            onClick={() => onChoices(q.choices.filter((x) => x.id !== c.id))}
          />
        </div>
      ))}
      <Button
        type="dashed"
        className="self-start"
        icon={<PlusCircle size={15} />}
        onClick={() => onChoices([...q.choices, newChoice()])}
      >
        Add option
      </Button>
    </div>
  );
}

function QuestionCard({ q, index, count, active, onActivate, onChange, onMove, onDuplicate, onDelete }) {
  const problem = q.touched ? problemOf(q) : "";
  return (
    <div
      onClick={onActivate}
      className={cn(
        "rounded-xl border bg-white p-4 transition sm:p-5",
        active ? "border-brand-400 shadow-sm ring-2 ring-brand-100" : "border-line",
        problem && "border-red-300"
      )}
    >
      <div className="flex flex-wrap items-start gap-3">
        <span className="mt-1 grid size-7 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-600">
          {index + 1}
        </span>
        <Input
          className="min-w-0 flex-1"
          size="large"
          dir="auto"
          placeholder="Question"
          value={q.question_text}
          status={q.touched && !q.question_text.trim() ? "error" : undefined}
          onChange={(e) => onChange({ question_text: e.target.value })}
        />
        <Select
          className="w-full sm:!w-48"
          size="large"
          value={q.question_type}
          onChange={(type) =>
            onChange({
              question_type: type,
              // As before: only choice questions keep options. Moving to a
              // choice type starts with two empty ones.
              choices: isChoiceType(type) ? (q.choices.length ? q.choices : [newChoice(), newChoice()]) : [],
            })
          }
          options={QUESTION_TYPES.map((t) => {
            const Icon = TYPE_ICONS[t.value];
            return {
              value: t.value,
              label: (
                <span className="inline-flex items-center gap-2">
                  <Icon size={14} className="text-muted" /> {t.label}
                </span>
              ),
            };
          })}
        />
      </div>

      <div className="mt-4 sm:pl-10">
        <AnswerPreview q={q} onChoices={(choices) => onChange({ choices })} />
      </div>

      {problem && <p className="mt-3 text-sm text-red-600 sm:pl-10">{problem}</p>}

      <div className="mt-4 flex flex-wrap items-center justify-end gap-1 border-t border-line pt-3">
        <label className="mr-auto inline-flex cursor-pointer items-center gap-2 text-sm text-ink sm:ml-10">
          <Switch size="small" checked={q.is_required} onChange={(v) => onChange({ is_required: v })} />
          Required
        </label>
        <Tooltip title="Move up">
          <Button type="text" icon={<ArrowUp size={15} />} disabled={index === 0} onClick={() => onMove(-1)} aria-label="Move up" />
        </Tooltip>
        <Tooltip title="Move down">
          <Button
            type="text"
            icon={<ArrowDown size={15} />}
            disabled={index === count - 1}
            onClick={() => onMove(1)}
            aria-label="Move down"
          />
        </Tooltip>
        <Tooltip title="Duplicate">
          <Button type="text" icon={<Copy size={15} />} onClick={onDuplicate} aria-label="Duplicate question" />
        </Tooltip>
        <Tooltip title="Delete question">
          <Button type="text" danger icon={<Trash2 size={15} />} onClick={onDelete} aria-label="Delete question" />
        </Tooltip>
      </div>
    </div>
  );
}

export default function FormBuilderPage() {
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  const create = useCreateForm();
  const [name, setName] = useState("Untitled form");
  const [nameTouched, setNameTouched] = useState(false);
  const [questions, setQuestions] = useState([]);
  const [activeId, setActiveId] = useState(null);

  const patch = (id, change) => setQuestions((list) => list.map((q) => (q.id === id ? { ...q, ...change } : q)));

  const addQuestion = () => {
    const q = newQuestion();
    setQuestions((list) => [...list, q]);
    setActiveId(q.id);
  };

  const move = (index, dir) =>
    setQuestions((list) => {
      const next = [...list];
      const [q] = next.splice(index, 1);
      next.splice(index + dir, 0, q);
      return next;
    });

  const duplicate = (index) => {
    const src = questions[index];
    const copy = { ...src, id: nextId(), choices: src.choices.map((c) => newChoice(c.text)) };
    setQuestions((list) => [...list.slice(0, index + 1), copy, ...list.slice(index + 1)]);
    setActiveId(copy.id);
  };

  const remove = (q) => {
    const drop = () => {
      setQuestions((list) => list.filter((x) => x.id !== q.id));
      if (activeId === q.id) setActiveId(null);
    };
    if (!q.question_text.trim() && !q.choices.some((c) => c.text.trim())) return drop();
    modal.confirm({
      title: "Delete this question?",
      content: q.question_text || undefined,
      okText: "Delete question",
      okButtonProps: { danger: true },
      onOk: drop,
    });
  };

  const submit = async () => {
    setNameTouched(true);
    const checked = questions.map((q) => ({ ...q, touched: true }));
    setQuestions(checked);
    if (!name.trim()) return message.warning("Give the form a name.");
    if (!checked.length) return message.warning("Add at least one question.");
    const bad = checked.findIndex((q) => problemOf(q));
    if (bad >= 0) {
      setActiveId(checked[bad].id);
      return message.warning(`Question ${bad + 1}: ${problemOf(checked[bad])}`);
    }
    try {
      const res = await create.mutateAsync({
        name: name.trim(),
        questions: checked.map((q) => ({
          question_text: q.question_text.trim(),
          question_type: q.question_type,
          is_required: q.is_required,
          choices: q.choices.map((c) => c.text.trim()),
        })),
      });
      message.success(res?.message || "Form created");
      navigate("/forms");
    } catch (err) {
      message.error(errorText(err) || "The form wasn't created.");
    }
  };

  return (
    <>
      <PageHeader
        title="Create form"
        subtitle={`${questions.length} ${questions.length === 1 ? "question" : "questions"}`}
        crumbs={[{ label: "Forms", to: "/forms" }, { label: "Create form" }]}
        back="/forms"
        sticky
        actions={
          <>
            <Button onClick={() => navigate("/forms")}>Cancel</Button>
            <Button type="primary" loading={create.isPending} onClick={submit}>
              Save form
            </Button>
          </>
        }
      />

      <div className="mx-auto flex max-w-3xl flex-col gap-4">
        <div className="card border-t-4 border-t-brand-500 p-4 sm:p-5">
          <label className="mb-1.5 block text-[13px] font-semibold text-ink">Form name</label>
          <Input
            size="large"
            dir="auto"
            value={name}
            placeholder="e.g. End of level feedback"
            status={nameTouched && !name.trim() ? "error" : undefined}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => setNameTouched(true)}
            maxLength={255}
          />
          {nameTouched && !name.trim() ? (
            <p className="mt-1.5 text-sm text-red-600">Give the form a name.</p>
          ) : (
            <p className="mt-1.5 text-xs text-muted">Names must be unique. Link the form to a level from the forms list.</p>
          )}
        </div>

        {questions.map((q, i) => (
          <QuestionCard
            key={q.id}
            q={q}
            index={i}
            count={questions.length}
            active={activeId === q.id}
            onActivate={() => setActiveId(q.id)}
            onChange={(change) => patch(q.id, change)}
            onMove={(dir) => move(i, dir)}
            onDuplicate={() => duplicate(i)}
            onDelete={() => remove(q)}
          />
        ))}

        <button
          type="button"
          onClick={addQuestion}
          className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line bg-white py-5 text-sm font-semibold text-muted transition hover:border-brand-300 hover:text-brand-600"
        >
          <Plus size={18} /> Add question
        </button>
      </div>
    </>
  );
}
