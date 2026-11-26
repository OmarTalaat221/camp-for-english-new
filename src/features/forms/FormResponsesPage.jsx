import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button, Drawer, Empty, Input, Rate, Segmented, Skeleton, Table } from "antd";
import { Search } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { StudentAvatar } from "@/components/StudentAvatar";
import { useLevels } from "@/features/common/lookups";
import { textDir } from "@/lib/format";
import { errorText } from "@/lib/http";
import { isChoiceType, typeLabel, useForm, useFormResponses, useStudentResponses } from "./api";
import { TYPE_ICONS, dateTime } from "./FormModals";

const filled = (v) => v != null && String(v).trim() !== "";

function AnswerText({ text }) {
  return (
    <span className="whitespace-pre-wrap" dir={textDir(text)}>
      {text}
    </span>
  );
}

function Stars({ raw }) {
  const value = Number(raw);
  if (Number.isNaN(value)) return <span className="font-semibold text-ink">{raw}</span>;
  return (
    <span className="inline-flex items-center gap-2">
      <Rate disabled value={value} count={Math.max(5, value)} className="!text-base" />
      <span className="text-sm font-semibold text-ink">{value}</span>
    </span>
  );
}

// The old screen printed both answer_text and answer_rate for every answer.
// Each type shows its main value first; whatever else the row carries is
// still shown under it, so no stored answer is hidden.
function Answer({ a }) {
  const hasText = filled(a.answer_text);
  const hasRate = filled(a.answer_rate);

  if (a.question_type === "rate") {
    if (!hasRate && !hasText) return <span className="text-muted">No rating</span>;
    return (
      <div className="flex flex-col gap-1">
        {hasRate && <Stars raw={a.answer_rate} />}
        {hasText && <AnswerText text={a.answer_text} />}
      </div>
    );
  }

  if (isChoiceType(a.question_type)) {
    const picked = Array.isArray(a.selected_choices) ? a.selected_choices : [];
    const pickedText = picked.map((c) => String(c.choice_text ?? "").trim()).join(", ");
    const showText = hasText && (!picked.length || String(a.answer_text).trim() !== pickedText);
    if (!picked.length && !hasText && !hasRate) return <span className="text-muted">Nothing chosen</span>;
    return (
      <div className="flex flex-col gap-1">
        {picked.length > 0 && (
          <span className="flex flex-wrap gap-1.5">
            {picked.map((c) => (
              <Pill key={c.choice_id} tone="orange">
                <span dir="auto">{c.choice_text}</span>
              </Pill>
            ))}
          </span>
        )}
        {showText && <AnswerText text={a.answer_text} />}
        {hasRate && <Stars raw={a.answer_rate} />}
      </div>
    );
  }

  if (!hasText && !hasRate) return <span className="text-muted">No answer</span>;
  return (
    <div className="flex flex-col gap-1">
      {hasText && <AnswerText text={a.answer_text} />}
      {hasRate && <Stars raw={a.answer_rate} />}
    </div>
  );
}

// Everything one student answered. The endpoint returns the student's answers
// to every form, so the drawer starts on this form and can show the rest.
function StudentAnswersDrawer({ student, formId, onClose }) {
  const { data = [], isLoading, error } = useStudentResponses(student?.student_id);
  const [scope, setScope] = useState("this");
  useEffect(() => setScope("this"), [student]);

  const thisForm = data.filter((r) => String(r.form_id) === String(formId));
  const shown = scope === "this" ? thisForm : data;

  return (
    <Drawer
      open={!!student}
      onClose={onClose}
      width={680}
      title={
        student && (
          <div className="flex items-center gap-3">
            <StudentAvatar name={student.name} id={student.student_id} size={36} />
            <div className="min-w-0">
              <Link to={`/students/${student.student_id}`} className="text-base font-bold text-teal-900 hover:underline">
                {student.name}
              </Link>
              <div className="text-xs font-normal text-muted">#{student.student_id}</div>
            </div>
          </div>
        )
      }
      footer={
        <div className="flex justify-end py-1">
          <Button onClick={onClose}>Close</Button>
        </div>
      }
    >
      <Segmented
        className="!mb-4"
        value={scope}
        onChange={setScope}
        options={[
          { value: "this", label: `This form (${thisForm.length})` },
          { value: "all", label: `All forms (${data.length})` },
        ]}
      />

      {isLoading ? (
        <Skeleton active paragraph={{ rows: 6 }} />
      ) : error ? (
        <p className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</p>
      ) : shown.length === 0 ? (
        <Empty description={scope === "this" ? "No answers to this form." : "No form answers yet."} />
      ) : (
        <div className="flex flex-col gap-4">
          {shown.map((r) => (
            <section key={r.response_id} className="overflow-hidden rounded-xl border border-line bg-white">
              <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-surface px-4 py-2.5">
                <span className="font-semibold text-teal-900" dir="auto">
                  {r.form_name}
                </span>
                <span className="text-xs text-muted">
                  Sent {dateTime(r.response_date)} · response #{r.response_id}
                </span>
              </header>
              {(r.answers || []).length === 0 ? (
                <p className="px-4 py-3 text-sm text-muted">No answers in this response.</p>
              ) : (
                <ol className="divide-y divide-line">
                  {r.answers.map((a, i) => {
                    const Icon = TYPE_ICONS[a.question_type];
                    return (
                      <li key={a.answer_id} className="px-4 py-3">
                        <div className="flex items-start gap-2">
                          <span className="mt-0.5 text-xs font-bold text-muted">{i + 1}.</span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-ink" dir={textDir(a.question_text)}>
                              {a.question_text}
                            </p>
                            <p className="mb-1.5 mt-0.5 inline-flex items-center gap-1 text-[11px] text-muted">
                              {Icon && <Icon size={11} />} {typeLabel(a.question_type)}
                            </p>
                            <div className="text-sm text-ink">
                              <Answer a={a} />
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          ))}
        </div>
      )}
    </Drawer>
  );
}

export default function FormResponsesPage() {
  const { formId, levelId } = useParams();
  const [search, setSearch] = useState("");
  const [student, setStudent] = useState(null);
  const { data: students = [], isLoading, error } = useFormResponses(formId, levelId);
  const { data: form } = useForm(formId);
  const { data: levels = [] } = useLevels();

  const formName = form?.form_name || `Form #${formId}`;
  const levelName = levels.find((l) => String(l.level_id) === String(levelId))?.level_name || `Level #${levelId}`;

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? students.filter((s) => `${s.name} ${s.student_id}`.toLowerCase().includes(q)) : students;
  }, [students, search]);

  const columns = [
    {
      title: "Student",
      key: "student",
      render: (_, s) => (
        <div className="flex items-center gap-2.5">
          <StudentAvatar name={s.name} id={s.student_id} size={32} />
          <div className="min-w-0">
            <Link to={`/students/${s.student_id}`} className="truncate font-semibold text-ink hover:text-teal-900">
              {s.name}
            </Link>
            <div className="text-xs text-muted">#{s.student_id}</div>
          </div>
        </div>
      ),
    },
    {
      title: "",
      key: "actions",
      width: 160,
      align: "right",
      render: (_, s) => (
        <Button size="small" type="primary" onClick={() => setStudent(s)}>
          View answers
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={formName}
        subtitle={`Responses on ${levelName}${students.length ? ` · ${students.length} ${students.length === 1 ? "student" : "students"}` : ""}`}
        crumbs={[{ label: "Forms", to: "/forms" }, { label: formName }, { label: levelName }]}
        back="/forms"
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Input
            allowClear
            className="w-full sm:!w-72"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search students"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {error && (
          <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>
        )}

        <Table
          className="camp-table"
          rowKey="student_id"
          columns={columns}
          dataSource={visible}
          loading={isLoading}
          scroll={{ x: 480 }}
          locale={{
            emptyText: search ? "No students match this search" : "No student has answered this form on this level yet",
          }}
          pagination={{
            defaultPageSize: 20,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50, 100],
            showTotal: (total) => `${total} ${total === 1 ? "student" : "students"}`,
            className: "!px-4",
          }}
        />
      </div>

      <StudentAnswersDrawer student={student} formId={formId} onClose={() => setStudent(null)} />
    </>
  );
}
