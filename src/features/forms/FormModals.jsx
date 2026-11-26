import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { App, Button, Drawer, Empty, Modal, Select, Skeleton, Table } from "antd";
import { Check, CheckSquare, CircleDot, ExternalLink, Star, Type, Users, X } from "lucide-react";
import { Pill } from "@/components/Badges";
import { useLevels } from "@/features/common/lookups";
import { dateShort, textDir, time12 } from "@/lib/format";
import { errorText } from "@/lib/http";
import { isChoiceType, isRequired, typeLabel, useAssignFormLevel, useForm } from "./api";

export const TYPE_ICONS = { text: Type, single_choice: CircleDot, multiple_choice: CheckSquare, rate: Star };

export const dateTime = (v) => {
  if (!v) return "-";
  const [d, t] = String(v).split(" ");
  const day = dateShort(d);
  return t && day !== "-" ? `${day}, ${time12(t)}` : day;
};

export const responsesPath = (formId, levelId) => `/forms/${formId}/responses/${levelId}`;

/* ------------------------------------------------------------------ *
 * Form details: the form and its questions (old "Form Details" modal
 * and its "Questions" modal, in one drawer)
 * ------------------------------------------------------------------ */

export function FormDetailsDrawer({ form: row, onClose }) {
  const { data: form, isLoading, error } = useForm(row?.form_id);
  const questions = form?.questions || [];

  return (
    <Drawer
      open={!!row}
      onClose={onClose}
      width={640}
      title={
        <div>
          <div className="text-base font-bold text-teal-900" dir="auto">
            {form?.form_name || row?.form_name || "Form"}
          </div>
          <div className="text-xs font-normal text-muted">
            Form #{row?.form_id}
            {form?.created_at ? ` · created ${dateTime(form.created_at)}` : ""}
            {form?.updated_at && form.updated_at !== form.created_at ? ` · updated ${dateTime(form.updated_at)}` : ""}
          </div>
        </div>
      }
      footer={
        <div className="flex justify-end py-1">
          <Button onClick={onClose}>Close</Button>
        </div>
      }
    >
      {isLoading ? (
        <Skeleton active paragraph={{ rows: 6 }} />
      ) : error ? (
        <p className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</p>
      ) : questions.length === 0 ? (
        <Empty description="This form has no questions." />
      ) : (
        <>
          <p className="mb-3 text-sm text-muted">
            {questions.length} {questions.length === 1 ? "question" : "questions"}
          </p>
          <ol className="flex flex-col gap-3">
            {questions.map((q, i) => {
              const Icon = TYPE_ICONS[q.question_type] || Type;
              const choices = Array.isArray(q.choices) ? q.choices : [];
              return (
                <li key={q.question_id} className="rounded-xl border border-line bg-white p-4">
                  <div className="flex items-start gap-3">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-600">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-ink" dir={textDir(q.question_text)}>
                        {q.question_text || <span className="text-muted">No question text</span>}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <Pill tone="teal">
                          <Icon size={11} /> {typeLabel(q.question_type)}
                        </Pill>
                        {isRequired(q) ? (
                          <Pill tone="orange">
                            <Check size={11} /> Required
                          </Pill>
                        ) : (
                          <Pill tone="slate">
                            <X size={11} /> Optional
                          </Pill>
                        )}
                        <span className="text-[11px] text-muted">#{q.question_id}</span>
                      </div>
                      {isChoiceType(q.question_type) && (
                        <ul className="mt-2.5 flex flex-col gap-1">
                          {choices.length === 0 && <li className="text-xs text-muted">No options</li>}
                          {choices.map((c) => (
                            <li key={c.choice_id} className="flex items-center gap-2 text-sm text-ink" dir="auto">
                              {q.question_type === "multiple_choice" ? (
                                <CheckSquare size={14} className="shrink-0 text-muted" />
                              ) : (
                                <CircleDot size={14} className="shrink-0 text-muted" />
                              )}
                              {c.choice_text}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </Drawer>
  );
}

/* ------------------------------------------------------------------ *
 * Levels a form is linked to, each with a way into its responses
 * (old "Levels Form" modal)
 * ------------------------------------------------------------------ */

export function FormLevelsModal({ form, onClose, onAssign }) {
  const { data: allLevels = [] } = useLevels(!!form);
  const trackOf = useMemo(
    () => Object.fromEntries(allLevels.map((l) => [String(l.level_id), l.track_name])),
    [allLevels]
  );
  const levels = form?.levels || [];

  return (
    <Modal
      open={!!form}
      title={`Levels linked to ${form?.form_name || "this form"}`}
      onCancel={onClose}
      width={820}
      footer={
        <div className="flex justify-between gap-2">
          <Button onClick={() => onAssign(form)}>Link to another level</Button>
          <Button onClick={onClose}>Close</Button>
        </div>
      }
    >
      <Table
        className="camp-table mt-3"
        size="small"
        rowKey="level_id"
        dataSource={levels}
        pagination={false}
        scroll={{ x: 680 }}
        locale={{ emptyText: "This form isn't linked to any level yet" }}
        columns={[
          {
            title: "Level",
            key: "level",
            render: (_, l) => (
              <div>
                <div className="font-semibold text-ink">{l.level_name}</div>
                <div className="text-xs text-muted">
                  #{l.level_id} · {trackOf[String(l.level_id)] || `Track #${l.track_id}`}
                </div>
              </div>
            ),
          },
          {
            title: "Description",
            dataIndex: "level_description",
            render: (v) => (v ? <span className="line-clamp-2 text-sm" dir="auto">{v}</span> : <span className="text-muted">-</span>),
          },
          {
            title: "Exam attachment",
            key: "exam",
            render: (_, l) =>
              l.exam_attach_link ? (
                <a
                  href={l.exam_attach_link}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-sm text-brand-600 hover:underline"
                >
                  <ExternalLink size={13} /> {l.exam_attach_type || "Open"}
                </a>
              ) : (
                <span className="text-muted">{l.exam_attach_type || "-"}</span>
              ),
          },
          {
            title: "",
            key: "actions",
            align: "right",
            render: (_, l) => (
              <Link
                to={responsesPath(form.form_id, l.level_id)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-line px-2.5 py-1 text-xs font-semibold text-teal-900 hover:border-brand-400 hover:text-brand-600"
              >
                <Users size={13} /> Responded students
              </Link>
            ),
          },
        ]}
      />
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * Link a form to a level (old "All Levels" modal)
 * ------------------------------------------------------------------ */

export function AssignLevelModal({ form, onClose }) {
  const { message } = App.useApp();
  const [levelId, setLevelId] = useState();
  const { data: levels = [], isLoading, error } = useLevels(!!form);
  const assign = useAssignFormLevel();

  useEffect(() => setLevelId(undefined), [form]);

  const linked = useMemo(() => new Set((form?.levels || []).map((l) => String(l.level_id))), [form]);
  const options = useMemo(
    () =>
      levels.map((l) => ({
        value: l.level_id,
        disabled: linked.has(String(l.level_id)),
        search: `${l.level_name} ${l.level_id} ${l.track_name || ""}`.toLowerCase(),
        label: (
          <div className="py-0.5">
            <div className="flex items-center gap-1.5">
              <span className="font-medium">{l.level_name}</span>
              <span className="text-xs text-muted">#{l.level_id}</span>
              {linked.has(String(l.level_id)) && <Pill tone="teal">Linked</Pill>}
            </div>
            {(l.track_name || l.level_description) && (
              <div className="truncate text-xs text-muted">
                {[l.track_name, l.level_description].filter(Boolean).join(" · ")}
              </div>
            )}
          </div>
        ),
      })),
    [levels, linked]
  );

  const submit = async () => {
    if (!levelId) {
      message.warning("Choose a level first.");
      return;
    }
    try {
      const res = await assign.mutateAsync({ formId: form.form_id, levelId });
      message.success(res?.message || "Form linked to the level");
      onClose();
    } catch (err) {
      message.error(errorText(err));
    }
  };

  return (
    <Modal
      open={!!form}
      title={`Link ${form?.form_name || "form"} to a level`}
      okText="Link to level"
      onOk={submit}
      confirmLoading={assign.isPending}
      onCancel={onClose}
      destroyOnClose
    >
      <p className="mb-3 mt-1 text-sm text-muted">Students on this level see the form in the app.</p>
      <Select
        showSearch
        className="w-full"
        size="large"
        loading={isLoading}
        value={levelId}
        onChange={setLevelId}
        placeholder="Search levels"
        options={options}
        labelRender={({ value }) => levels.find((l) => String(l.level_id) === String(value))?.level_name}
        filterOption={(input, option) => option.search.includes(input.toLowerCase())}
      />
      {error && <p className="mt-2 text-sm text-red-600">{errorText(error)}</p>}
    </Modal>
  );
}
