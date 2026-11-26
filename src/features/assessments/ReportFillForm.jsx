import { Checkbox, Input, InputNumber, Radio } from "antd";
import { CheckCircle2, Circle } from "lucide-react";
import { Pill, resultTone } from "@/components/Badges";
import { cn } from "@/lib/cn";
import { textDir } from "@/lib/format";
import { computeResult, computeSessionReport, scoredSections } from "./scoring";
import { STATUS_HELP, resultField } from "./schema";
import SessionGrid from "./SessionGrid";
import SessionSummary from "./SessionSummary";

// The report as a teacher fills it in (brief section 05.4). Nothing here can
// change the form itself: no titles to retype, no Remove, no Add section.
// Changing the form is a separate mode for supervisors (TemplateBuilderForm).
//
// Every answer is wrapped in data-form-field-key / data-answer so the live
// preview can light up the matching part of the page, and a click on the page
// can jump back here.

const Label = ({ children, hint }) => (
  <div className="mb-1.5">
    <div className="text-[13px] font-semibold text-ink">{children}</div>
    {hint && <div className="mt-0.5 text-xs italic text-muted">{hint}</div>}
  </div>
);

function Answer({ field, values, setField, session, result, disabled }) {
  const v = values[field.key];
  switch (field.type) {
    case "textarea":
      return (
        <Input.TextArea
          autoSize={{ minRows: 3, maxRows: 12 }}
          value={v || ""}
          dir={textDir(v)}
          placeholder={field.hint || "Write here"}
          disabled={disabled}
          onChange={(e) => setField(field.key, e.target.value)}
        />
      );
    case "check":
      return (
        <Checkbox checked={!!v} disabled={disabled} onChange={(e) => setField(field.key, e.target.checked)}>
          Achieved
        </Checkbox>
      );
    case "radio":
      return (
        <Radio.Group value={v} disabled={disabled} onChange={(e) => setField(field.key, e.target.value)}>
          {(field.options || []).map((o) => (
            <Radio key={o} value={o}>
              {o}
            </Radio>
          ))}
        </Radio.Group>
      );
    case "percent":
      return (
        <InputNumber
          min={0}
          max={100}
          addonAfter="%"
          className="!w-36"
          value={v === undefined || v === "" ? null : v}
          disabled={disabled}
          onChange={(n) => setField(field.key, n)}
        />
      );
    case "computed":
      return result ? (
        <div className="flex items-center gap-2">
          <Pill tone={resultTone(result.result)} className="!text-[13px]">
            {result.result}
          </Pill>
          <span className="text-xs text-muted">
            {result.earned} / {result.available} · {result.percent}%
          </span>
        </div>
      ) : (
        <span className="text-xs text-muted">Score the categories above to work this out</span>
      );
    case "eval": {
      const e = session?.evaluations?.[field.key];
      return e ? <Pill tone="blue">{e.percent}%</Pill> : <span className="text-xs text-muted">Mark the sessions above</span>;
    }
    case "action":
    case "decision": {
      const d = field.type === "action" ? session?.actions?.[field.key] : session?.decision;
      return d ? <Pill tone={resultTone(d)}>{d}</Pill> : <span className="text-xs text-muted">-</span>;
    }
    default:
      return (
        <Input
          value={v || ""}
          dir={textDir(v)}
          disabled={disabled}
          onChange={(e) => setField(field.key, e.target.value)}
        />
      );
  }
}

function StatusCards({ field, value, onPick, disabled }) {
  return (
    <div className="grid gap-2 sm:grid-cols-3" data-answer="1">
      {(field.options || []).map((option) => {
        const on = value === option;
        const tone = resultTone(option);
        return (
          <button
            key={option}
            type="button"
            disabled={disabled}
            onClick={() => onPick(on ? undefined : option)}
            className={cn(
              "flex items-start gap-2.5 rounded-xl border p-3 text-left transition",
              on
                ? tone === "green"
                  ? "border-emerald-400 bg-emerald-50"
                  : tone === "red"
                  ? "border-red-300 bg-red-50"
                  : "border-brand-300 bg-brand-50"
                : "border-line bg-white hover:border-slate-300"
            )}
          >
            {on ? (
              <CheckCircle2
                size={18}
                className={cn(
                  "mt-0.5 shrink-0",
                  tone === "green" ? "text-emerald-600" : tone === "red" ? "text-red-600" : "text-brand-600"
                )}
              />
            ) : (
              <Circle size={18} className="mt-0.5 shrink-0 text-slate-300" />
            )}
            <span>
              <span className="block text-sm font-semibold text-ink">{option}</span>
              {STATUS_HELP[option] && <span className="block text-xs text-muted">{STATUS_HELP[option]}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function EvaluationChart({ schema, values, result }) {
  const sections = scoredSections(schema);
  if (!sections.length) return null;
  const max = schema?.scoring?.max || 10;
  return (
    <div className="card p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h3 className="text-[15px] font-bold text-teal-900">Evaluation chart</h3>
        {result && (
          <Pill tone={resultTone(result.result)}>
            {result.result} · {result.percent}%
          </Pill>
        )}
      </div>
      <div className="flex flex-col gap-3">
        {sections.map((s) => {
          const out = s.score.max || max;
          const raw = values[s.score.key];
          const got = raw === undefined || raw === null || raw === "" ? null : Number(raw);
          const pct = got === null ? 0 : Math.max(0, Math.min(100, (got / out) * 100));
          return (
            <div key={s.key} className="grid grid-cols-[minmax(90px,140px)_1fr_auto] items-center gap-3">
              <span className="truncate text-[13px] text-ink">{s.title || s.score.label}</span>
              <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className={cn("h-full rounded-full transition-all", pct >= 70 ? "bg-teal-700" : pct >= 50 ? "bg-brand-400" : "bg-red-400")}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="w-12 text-right text-xs font-semibold tabular-nums text-muted">
                {got === null ? "–" : got}/{out}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function ReportFillForm({ schema, values = {}, onChange, onFocusField, disabled = false }) {
  if (!schema) return null;

  const setField = (key, value) => {
    const next = { ...values };
    if (value === undefined) delete next[key];
    else next[key] = value;
    onChange(next);
  };
  const focus = (key) => onFocusField?.(key);

  const result = computeResult(schema, values);
  const session = computeSessionReport(schema, values);
  const status = resultField(schema);
  const autoFields = (schema.sections || []).flatMap((s) => (s.fields || []).filter((f) => f.auto));

  return (
    <div className="flex flex-col gap-4">
      {/* Who the report is about, filled in from the enrollment (brief 05.4). */}
      {autoFields.length > 0 && (
        <div className="rounded-[14px] border border-teal-200 bg-teal-50/70 p-4">
          <div className="mb-3 flex items-center gap-2">
            <h3 className="text-sm font-bold text-teal-900">Student information</h3>
            <Pill tone="teal">Auto-filled</Pill>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {autoFields.map((f) => (
              <div key={f.key} data-form-field-key={f.key} onFocus={() => focus(f.key)}>
                <div className="text-[11px] font-medium uppercase tracking-wide text-teal-700/70">{f.label}</div>
                {/* Pre-filled, but still editable as in the old form: a copy of
                    an earlier report carries the old level, and an enrollment
                    may have no group or teacher yet. */}
                {/* A filled value reads as plain text, like the brief's
                    read-only card; an empty one shows a box to type in. */}
                <div data-answer="1">
                  <Input
                    size="small"
                    variant={values[f.key] ? "borderless" : "outlined"}
                    className={values[f.key] ? "!mt-1 !px-0 !font-semibold !text-ink" : "!mt-1 !font-semibold"}
                    value={values[f.key] || ""}
                    dir={textDir(values[f.key])}
                    placeholder={`Add ${String(f.label || "").toLowerCase()}`}
                    disabled={disabled}
                    onChange={(e) => setField(f.key, e.target.value)}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {status && (
        <div className="card p-5" data-form-field-key={status.key} onFocus={() => focus(status.key)}>
          <h3 className="mb-3 text-[15px] font-bold text-teal-900">{status.label || "Final status"}</h3>
          <StatusCards
            field={status}
            value={values[status.key]}
            disabled={disabled}
            onPick={(v) => {
              focus(status.key);
              setField(status.key, v);
            }}
          />
        </div>
      )}

      {(schema.sections || []).map((section, si) => {
        const fields = (section.fields || []).filter((f) => !f.auto && f !== status);
        const isGrid = section.type === "grid";
        const isSummary = section.type === "summary";
        if (!fields.length && !section.score && !isGrid && !isSummary) return null;
        const max = section.score?.max || schema.scoring?.max || 10;

        return (
          <div key={section.key || si} className="card p-5">
            {(section.title || section.score) && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-[15px] font-bold text-teal-900">{section.title || section.score?.label}</h3>
                {section.score && (
                  <div
                    className="flex items-center gap-2"
                    data-form-field-key={section.score.key}
                    onFocus={() => focus(section.score.key)}
                  >
                    <span className="text-xs font-medium text-muted">{section.score.label || "Score"}</span>
                    <span data-answer="1">
                      <InputNumber
                        min={0}
                        max={max}
                        className="!w-20"
                        value={values[section.score.key] ?? null}
                        disabled={disabled}
                        // A cleared mark is stored as null, as the old form did.
                        onChange={(v) => setField(section.score.key, v)}
                      />
                    </span>
                    <span className="text-sm text-muted">/ {max}</span>
                  </div>
                )}
              </div>
            )}
            {section.note && <p className="-mt-2 mb-4 text-xs italic text-muted">{section.note}</p>}

            {isGrid && (
              <SessionGrid
                section={section}
                schema={schema}
                values={values}
                onChange={onChange}
                onFocusField={onFocusField}
                disabled={disabled}
              />
            )}
            {isSummary && (
              <SessionSummary
                section={section}
                schema={schema}
                session={session}
                values={values}
                onChange={onChange}
                onFocusField={onFocusField}
                disabled={disabled}
              />
            )}

            {!isGrid && (
              <div
                className={cn(
                  "grid gap-x-5 gap-y-4",
                  fields.every((f) => f.type === "check") && "sm:grid-cols-2",
                  fields.every((f) => f.type === "text") && "sm:grid-cols-2"
                )}
              >
                {fields.map((field) => (
                  <div key={field.key} data-form-field-key={field.key} onFocus={() => focus(field.key)}>
                    {field.type === "check" ? (
                      <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line px-3 py-2.5 hover:bg-surface">
                        <span data-answer="1">
                          <Checkbox
                            checked={!!values[field.key]}
                            disabled={disabled}
                            onChange={(e) => {
                              focus(field.key);
                              setField(field.key, e.target.checked);
                            }}
                          />
                        </span>
                        <span className="text-[13px] leading-snug text-ink">{field.label}</span>
                      </label>
                    ) : (
                      <>
                        <Label hint={field.type === "textarea" ? null : field.hint}>{field.label}</Label>
                        <div data-answer="1">
                          <Answer
                            field={field}
                            values={values}
                            setField={setField}
                            session={session}
                            result={result}
                            disabled={disabled}
                          />
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}

      <EvaluationChart schema={schema} values={values} result={result} />
    </div>
  );
}
