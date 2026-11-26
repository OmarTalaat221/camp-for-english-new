import { useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Button, Image, Segmented, Table } from "antd";
import { CheckCircle2, Image as ImageIcon, UserRound, XCircle } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { errorText } from "@/lib/http";
import { textDir } from "@/lib/format";
import { useLevelExamResults, useStudentExamAnswers } from "./api";
import { levelCrumbs, useLevelContext } from "./useLevelContext";

const isCorrect = (r) => String(r.correct_or_not) === "1";

// Old /levels/:level_id/students/:student_id/answers.
export default function StudentAnswersPage() {
  const { levelId, studentId } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const { levelName } = useLevelContext(levelId);
  const { data: answers = [], isFetching, isLoading, error } = useStudentExamAnswers(levelId, studentId);
  // Same query as the students list, so it is usually already cached.
  const { data: results = [] } = useLevelExamResults(levelId);
  const [filter, setFilter] = useState("all");

  const result = results.find((r) => String(r.student_id) === String(studentId));
  const studentName = state?.studentName || result?.student_name || `Student #${studentId}`;
  const correctCount = answers.filter(isCorrect).length;

  const visible = useMemo(
    () =>
      filter === "all" ? answers : answers.filter((r) => (filter === "correct" ? isCorrect(r) : !isCorrect(r))),
    [answers, filter]
  );

  const columns = [
    {
      title: "Question",
      key: "question",
      render: (_, r) => (
        <div className="flex min-w-64 max-w-xl items-start gap-3">
          {r.question_image ? (
            <Image src={r.question_image} alt="" width={48} height={48} className="rounded-lg object-cover" rootClassName="shrink-0" />
          ) : (
            <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-surface text-slate-300">
              <ImageIcon size={18} />
            </span>
          )}
          <div className="min-w-0">
            <p className="whitespace-pre-wrap text-[13px] font-medium text-ink" dir={textDir(r.question_text)}>
              {r.question_text}
            </p>
            <p className="mt-0.5 text-xs text-muted">#{r.question_id}</p>
          </div>
        </div>
      ),
    },
    {
      title: "Correct answer",
      dataIndex: "question_valid_answer",
      render: (v) => (
        <span className="font-medium text-emerald-700" dir={textDir(v)}>
          {v}
        </span>
      ),
    },
    {
      title: "Student's answer",
      key: "choosed_answer",
      render: (_, r) => {
        const ok = isCorrect(r);
        return (
          <span
            className={`inline-flex items-center gap-1.5 font-medium ${ok ? "text-emerald-700" : "text-red-600"}`}
            dir={textDir(r.choosed_answer)}
          >
            {ok ? <CheckCircle2 size={15} className="shrink-0" /> : <XCircle size={15} className="shrink-0" />}
            {r.choosed_answer || <span className="text-muted">No answer</span>}
          </span>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        crumbs={levelCrumbs(
          levelId,
          levelName,
          { label: "Students", to: `/levels/${levelId}/students` },
          { label: studentName },
          { label: "Answers" }
        )}
        title={`${studentName}'s answers`}
        subtitle={`${levelName} exam`}
        back={`/levels/${levelId}/students`}
        actions={
          <Button icon={<UserRound size={16} />} onClick={() => navigate(`/students/${studentId}`)}>
            Student profile
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Questions answered", value: isLoading ? "…" : answers.length, tone: "text-teal-900" },
          { label: "Correct", value: isLoading ? "…" : correctCount, tone: "text-emerald-700" },
          { label: "Wrong", value: isLoading ? "…" : answers.length - correctCount, tone: "text-red-600" },
          { label: "Saved score", value: result?.score_value ?? "-", tone: "text-brand-600" },
        ].map((s) => (
          <div key={s.label} className="card px-4 py-3">
            <p className="text-xs font-medium text-muted">{s.label}</p>
            <p className={`mt-0.5 text-xl font-bold ${s.tone}`}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Segmented
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All" },
              { value: "correct", label: "Correct" },
              { value: "wrong", label: "Wrong" },
            ]}
          />
          {!isLoading && answers.length > 0 && (
            <Pill tone={correctCount * 2 >= answers.length ? "green" : "red"}>
              {Math.round((correctCount / answers.length) * 100)}% correct
            </Pill>
          )}
        </div>
        {error && <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>}
        <Table
          className="camp-table"
          rowKey={(r, i) => `${r.question_id}-${r.exam_or_quiz_id ?? ""}-${i}`}
          columns={columns}
          dataSource={visible}
          loading={isFetching}
          scroll={{ x: 760 }}
          locale={{ emptyText: filter === "all" ? "No saved answers for this student" : "No answers in this filter" }}
          pagination={{ pageSize: 20, hideOnSinglePage: true, className: "!px-4" }}
        />
      </div>
    </>
  );
}
