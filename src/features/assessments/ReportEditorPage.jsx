import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Alert, App, Button, Result, Segmented, Spin, Tooltip } from "antd";
import dayjs from "dayjs";
import { Download, PencilRuler, Save } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill, resultTone } from "@/components/Badges";
import { useAuth } from "@/features/auth/AuthContext";
import { can } from "@/features/auth/roles";
import { errorText } from "@/lib/http";
import { cn } from "@/lib/cn";
import { useAssessmentContext, useLevelGroups, useSaveAssessment, useStudentAssessments, useTemplates } from "./api";
import { buildAutoValues, reportStatus } from "./schema";
import ReportFillForm from "./ReportFillForm";
import TemplateBuilderForm from "./TemplateBuilderForm";
import ReportPreview from "./ReportPreview";
import { exportAssessmentPdf } from "./exportAssessmentPdf";

/* ------------------------------------------------------------------ *
 * Drafts. "Save draft" keeps an unfinished report in this browser, so a
 * half-written report is never published to the student's app (every saved
 * report is visible there). "Save report" is the real save.
 * ------------------------------------------------------------------ */
const draftKey = (studentId, id) => `camp.report-draft.${studentId}.${id}`;
const readDraft = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key) || "null");
  } catch {
    return null;
  }
};
const writeDraft = (key, draft) => {
  try {
    localStorage.setItem(key, JSON.stringify({ ...draft, savedAt: Date.now() }));
    return true;
  } catch {
    return false;
  }
};
const dropDraft = (key) => {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
};

function useReportSource() {
  const { studentId, assessmentId } = useParams();
  const [q] = useSearchParams();
  const isNew = !assessmentId;
  const templateId = q.get("template_id");
  const levelId = q.get("level_id");
  const groupId = q.get("group_id");
  const copyFrom = q.get("copy_from");

  const ctx = useAssessmentContext(studentId);
  const list = useStudentAssessments(studentId);
  const templates = useTemplates(ctx.data ? ctx.data.age_type || "" : undefined, levelId, isNew && !copyFrom);
  const groups = useLevelGroups(isNew && !copyFrom ? levelId : null);

  const loading = ctx.isLoading || list.isLoading || (isNew && !copyFrom && (templates.isLoading || groups.isLoading));
  const error = ctx.error || list.error || templates.error;

  // The report as it starts, before any typing.
  const initial = useMemo(() => {
    if (loading || !ctx.data) return null;
    const context = ctx.data;
    const reports = list.data || [];

    if (!isNew) {
      const row = reports.find((r) => String(r.assessment_id) === String(assessmentId));
      if (!row) return { missing: true };
      return {
        id: String(row.assessment_id),
        assessmentId: row.assessment_id,
        templateId: row.template_id,
        templateName: row.template_name,
        schema: row.schema,
        values: row.data || {},
        levelId: row.level_id,
        groupId: row.group_id,
        levelName: row.level_name,
        groupName: row.group_name,
        customised: !!row.customised,
        status: row.status,
      };
    }

    if (copyFrom) {
      const src = reports.find((r) => String(r.assessment_id) === String(copyFrom));
      if (!src) return { missing: true };
      return {
        id: `copy-${src.assessment_id}`,
        assessmentId: null,
        copiedFromId: src.assessment_id,
        templateId: src.template_id,
        templateName: src.template_name,
        schema: src.schema,
        values: { ...(src.data || {}) },
        levelId: src.level_id,
        groupId: src.group_id,
        levelName: src.level_name,
        groupName: src.group_name,
        customised: !!src.customised,
      };
    }

    const template = (templates.data || []).find((t) => String(t.template_id) === String(templateId));
    if (!template) return { missing: true };
    const level = (context.levels || []).find((l) => String(l.level_id) === String(levelId));
    const group = (groups.data || []).find((g) => String(g.group_id) === String(groupId));
    // The student's own enrollment in that group. It still has the group and
    // teacher when the group is not linked to a level (level_id 0), where the
    // level's group list above has nothing to match.
    const enrolled = (context.enrollments || []).find((e) => String(e.group_id) === String(groupId));
    const enrollment = {
      level_name: level?.level_name || enrolled?.level_name || "",
      group_name: group?.group_name || enrolled?.group_name || "",
      teacher_name: group?.teacher_name || enrolled?.teacher_name || "",
    };
    return {
      id: `new-${templateId}-${levelId}-${groupId || 0}`,
      assessmentId: null,
      templateId: template.template_id,
      templateName: template.template_name,
      schema: template.schema,
      values: buildAutoValues(template.schema, { student_name: context.student_name || "", ...enrollment }),
      levelId,
      groupId,
      levelName: enrollment.level_name,
      groupName: enrollment.group_name,
      customised: false,
    };
  }, [loading, ctx.data, list.data, templates.data, groups.data, isNew, assessmentId, copyFrom, templateId, levelId, groupId]);

  return { studentId, isNew, loading, error, initial, context: ctx.data };
}

export default function ReportEditorPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { admin } = useAuth();
  const { message, modal } = App.useApp();
  const { studentId, isNew, loading, error, initial, context } = useReportSource();
  const save = useSaveAssessment(studentId);
  const documentRef = useRef(null);

  const [draft, setDraft] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [mode, setMode] = useState("fill"); // fill | structure
  const [pane, setPane] = useState("form"); // narrow screens: form | preview
  const [activeKey, setActiveKey] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [localDraft, setLocalDraft] = useState(null);

  const canEditStructure = can(admin, "report.editTemplate");
  const key = initial?.id ? draftKey(studentId, initial.id) : null;

  useEffect(() => {
    if (!initial || initial.missing || draft) return;
    setDraft(initial);
    const saved = key && readDraft(key);
    if (saved) setLocalDraft(saved);
  }, [initial, draft, key]);

  // Leaving with unsaved typing asks first.
  useEffect(() => {
    if (!dirty) return undefined;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const backTo = `/students/${studentId}#reports`;

  if (loading || (!draft && !error && !initial?.missing)) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Spin />
      </div>
    );
  }
  if (error || initial?.missing) {
    return (
      <Result
        status="warning"
        title={error ? "Couldn't open this report" : "This report isn't available"}
        subTitle={error ? errorText(error) : "It may have been deleted, or the link is incomplete."}
        extra={<Button onClick={() => navigate(backTo)}>Back to the student</Button>}
      />
    );
  }

  const setValues = (values) => {
    setDraft((d) => ({ ...d, values }));
    setDirty(true);
  };
  const setSchema = (schema) => {
    setDraft((d) => ({ ...d, schema, customised: true }));
    setDirty(true);
  };

  const pickFromPreview = (fieldKey) => {
    setActiveKey(fieldKey);
    setPane("form");
    requestAnimationFrame(() => {
      const target = document.querySelector(`[data-form-field-key="${fieldKey}"]`);
      if (!target) return;
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      const answer = target.querySelector('[data-answer="1"]') || target;
      answer.querySelector("textarea, input")?.focus?.({ preventScroll: true });
    });
  };

  const onSaveDraft = () => {
    if (writeDraft(key, { values: draft.values, schema: draft.schema, customised: draft.customised })) {
      message.success("Draft saved on this device");
    } else {
      message.error("This browser won't let us save a draft");
    }
  };

  const onSave = async () => {
    const status = reportStatus(draft.schema, draft.values);
    try {
      const res = await save.mutateAsync({
        assessmentId: draft.assessmentId,
        templateId: draft.templateId,
        copiedFromId: draft.copiedFromId,
        values: draft.values,
        // NULL keeps the report on its template; only a changed form is stored.
        schema: draft.customised ? draft.schema : null,
        status,
        levelId: draft.levelId,
        groupId: draft.groupId,
        teacherName: draft.values.teacher || "",
      });
      dropDraft(key);
      setDirty(false);
      message.success(draft.assessmentId ? "Report updated" : "Report saved");
      if (!draft.assessmentId && res?.assessment_id) {
        navigate(`/students/${studentId}/reports/${res.assessment_id}`, { replace: true, state });
        setDraft((d) => ({ ...d, assessmentId: res.assessment_id, id: String(res.assessment_id) }));
      }
    } catch (err) {
      message.error(errorText(err) || "Couldn't save the report");
    }
  };

  const onDownload = async () => {
    setExporting(true);
    try {
      // On a narrow screen the preview pane may be hidden, and a hidden page
      // rasterises as nothing. Show it first and let it lay out.
      if (!documentRef.current || documentRef.current.offsetParent === null) {
        setPane("preview");
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }
      // Same file name as the old drawer: "SS Profile <student> - <level>".
      const name = [context?.student_name || "student", draft.values?.student_level || ""]
        .filter(Boolean)
        .join(" - ");
      await exportAssessmentPdf(documentRef.current, `SS Profile ${name}`);
    } catch {
      message.error("Couldn't export the PDF");
    } finally {
      setExporting(false);
    }
  };

  const status = reportStatus(draft.schema, draft.values);
  const groupName = state?.group?.group_name || draft.groupName;

  const crumbs = [
    ...(groupName && draft.groupId
      ? [
          { label: "Groups", to: "/groups" },
          { label: groupName, to: `/groups/${draft.groupId}/students` },
        ]
      : [{ label: "Students" }]),
    { label: context?.student_name || `Student #${studentId}`, to: backTo },
    { label: draft.templateName || "Report" },
  ];

  return (
    <div className="flex flex-col">
      <PageHeader
        sticky
        crumbs={crumbs}
        back={backTo}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {draft.templateName}
            {draft.levelName && <span className="font-medium text-muted">— {draft.levelName}</span>}
          </span>
        }
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            {isNew ? "New report" : "Saved report"}
            {status && <Pill tone={resultTone(status)}>{status}</Pill>}
            {draft.customised && <Pill tone="amber">Form changed for this report</Pill>}
            {dirty && <Pill tone="orange">Unsaved changes</Pill>}
          </span>
        }
        actions={
          <>
            {canEditStructure && (
              <Tooltip title="Change this report's fields and headings. Only supervisors can do this.">
                <Button
                  icon={<PencilRuler size={15} />}
                  onClick={() => setMode((m) => (m === "fill" ? "structure" : "fill"))}
                  className={mode === "structure" ? "!border-brand-400 !text-brand-600" : ""}
                >
                  {mode === "structure" ? "Done editing form" : "Edit form"}
                </Button>
              </Tooltip>
            )}
            <Button onClick={onSaveDraft}>Save draft</Button>
            <Button type="primary" icon={<Save size={15} />} loading={save.isPending} onClick={onSave}>
              Save report
            </Button>
            <Button icon={<Download size={15} />} loading={exporting} onClick={onDownload}>
              Download PDF
            </Button>
          </>
        }
      />

      {localDraft && (
        <Alert
          className="mb-4"
          type="warning"
          showIcon
          message={`You have a draft of this report from ${dayjs(localDraft.savedAt).format("MMM D, h:mm A")}.`}
          action={
            <div className="flex gap-2">
              <Button
                size="small"
                type="primary"
                onClick={() => {
                  setDraft((d) => ({ ...d, values: localDraft.values, schema: localDraft.schema || d.schema, customised: !!localDraft.customised }));
                  setDirty(true);
                  setLocalDraft(null);
                }}
              >
                Restore draft
              </Button>
              <Button
                size="small"
                onClick={() =>
                  modal.confirm({
                    title: "Discard the draft?",
                    okText: "Discard",
                    okButtonProps: { danger: true },
                    onOk: () => {
                      dropDraft(key);
                      setLocalDraft(null);
                    },
                  })
                }
              >
                Discard
              </Button>
            </div>
          }
        />
      )}

      <div className="mb-3 lg:hidden">
        <Segmented
          block
          value={pane}
          onChange={setPane}
          options={[
            { value: "form", label: "Fill in" },
            { value: "preview", label: "PDF preview" },
          ]}
        />
      </div>

      {/* Split screen (brief 05.4): form 60%, live PDF 40%. */}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className={cn("min-w-0", pane !== "form" && "hidden lg:block")}>
          {mode === "structure" ? (
            <div className="card p-4">
              <Alert
                className="mb-4"
                type="info"
                showIcon
                message="Editing this report's form"
                description="Changes apply to this report only. The template and other students' reports stay as they are."
              />
              <TemplateBuilderForm
                schema={draft.schema}
                values={draft.values}
                onChange={setValues}
                onSchemaChange={setSchema}
                onFocusField={setActiveKey}
              />
            </div>
          ) : (
            <ReportFillForm schema={draft.schema} values={draft.values} onChange={setValues} onFocusField={setActiveKey} />
          )}
        </div>
        <div
          className={cn(
            "min-w-0 lg:sticky lg:top-[150px] lg:h-[calc(100vh-170px)]",
            pane !== "preview" ? "hidden lg:block" : "h-[75vh]"
          )}
        >
          <ReportPreview
            ref={documentRef}
            schema={draft.schema}
            values={draft.values}
            activeKey={activeKey}
            onPickField={pickFromPreview}
          />
        </div>
      </div>
    </div>
  );
}
