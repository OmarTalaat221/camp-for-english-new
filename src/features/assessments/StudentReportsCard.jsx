import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { App, Button, Form, Modal, Popconfirm, Radio, Select, Table } from "antd";
import { FileText, Plus } from "lucide-react";
import { Pill, resultTone } from "@/components/Badges";
import { dateOnly } from "@/lib/format";
import { errorText } from "@/lib/http";
import { useAssessmentContext, useDeleteAssessment, useLevelGroups, useStudentAssessments, useTemplates } from "./api";

// Adult student's reports: SS Profile, the level Targets checklists and the
// Session Evaluation. Opening one goes to the split-screen editor.

function NewReportModal({ open, onClose, studentId, context, reports, preferGroupId }) {
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const source = Form.useWatch("source", form) || "template";
  const levelId = Form.useWatch("level_id", form);
  const { data: groups = [], isFetching: groupsLoading } = useLevelGroups(open && source === "template" ? levelId : null);
  const { data: templates = [], isFetching: templatesLoading } = useTemplates(
    context ? context.age_type || "" : undefined,
    levelId,
    open && source === "template" && !!levelId
  );

  // Opened from a group: start on that group's level and group.
  const preferred = useMemo(
    () => (context?.enrollments || []).find((e) => String(e.group_id) === String(preferGroupId)),
    [context, preferGroupId]
  );

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    form.setFieldsValue({
      source: "template",
      level_id: preferred?.level_id ?? context?.levels?.[0]?.level_id,
      group_id: preferred?.group_id,
    });
  }, [open, preferred, context, form]);

  // One group on the level: it's the one.
  useEffect(() => {
    if (!open || source !== "template") return;
    const current = form.getFieldValue("group_id");
    if (groups.length === 1 && !current) form.setFieldValue("group_id", groups[0].group_id);
    if (current && groups.length && !groups.some((g) => String(g.group_id) === String(current))) {
      form.setFieldValue("group_id", undefined);
    }
  }, [groups, open, source, form]);

  useEffect(() => {
    if (open && templates.length && !form.getFieldValue("template_id")) {
      form.setFieldValue("template_id", templates[0].template_id);
    }
  }, [templates, open, form]);

  const submit = async () => {
    const v = await form.validateFields();
    const qs = new URLSearchParams();
    if (v.source === "copy") {
      qs.set("copy_from", v.copy_from);
    } else {
      qs.set("template_id", v.template_id);
      qs.set("level_id", v.level_id);
      if (v.group_id) qs.set("group_id", v.group_id);
    }
    onClose();
    navigate(`/students/${studentId}/reports/new?${qs}`);
  };

  return (
    <Modal open={open} title="New report" okText="Continue" onOk={submit} onCancel={onClose} destroyOnClose>
      <Form form={form} layout="vertical" className="mt-4" requiredMark={false}>
        <Form.Item name="source">
          <Radio.Group className="flex flex-col gap-2">
            <Radio value="template">
              <span className="font-semibold">Start from a blank form</span>
              <span className="block text-xs text-muted">A fresh report with nothing filled in.</span>
            </Radio>
            <Radio value="copy" disabled={!reports.length}>
              <span className="font-semibold">Copy an earlier report</span>
              <span className="block text-xs text-muted">
                {reports.length ? "Starts with everything the earlier report said." : "No earlier reports yet."}
              </span>
            </Radio>
          </Radio.Group>
        </Form.Item>

        {source === "copy" ? (
          <Form.Item name="copy_from" label="Report to copy" rules={[{ required: true, message: "Pick a report to copy" }]}>
            <Select
              placeholder="Pick a report"
              options={reports.map((r) => ({
                value: r.assessment_id,
                label: `${r.template_name} · ${r.level_name || "-"} · ${dateOnly(r.created_at)}`,
              }))}
            />
          </Form.Item>
        ) : (
          <>
            <Form.Item name="level_id" label="Level" rules={[{ required: true, message: "Select the level" }]}>
              <Select
                placeholder="Which level is this report for"
                onChange={() => form.setFieldsValue({ group_id: undefined, template_id: undefined })}
                options={(context?.levels || []).map((l) => ({ value: l.level_id, label: l.level_name }))}
              />
            </Form.Item>
            <Form.Item name="group_id" label="Group" extra="The group and its teacher are printed on the report.">
              <Select
                allowClear
                loading={groupsLoading}
                disabled={!levelId}
                placeholder={levelId ? "Select a group" : "Pick a level first"}
                options={groups.map((g) => ({
                  value: g.group_id,
                  label: g.teacher_name ? `${g.group_name} · ${g.teacher_name}` : g.group_name,
                }))}
              />
            </Form.Item>
            <Form.Item name="template_id" label="Report" rules={[{ required: true, message: "Select a report" }]}>
              <Select
                loading={templatesLoading}
                disabled={!levelId}
                placeholder="Select a report"
                options={templates.map((t) => ({ value: t.template_id, label: t.template_name }))}
              />
            </Form.Item>
          </>
        )}
      </Form>
    </Modal>
  );
}

export default function StudentReportsCard({ studentId, preferGroupId }) {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const { data: context, error: contextError } = useAssessmentContext(studentId);
  const { data: reports = [], isLoading, error: listError } = useStudentAssessments(studentId);
  const error = listError || contextError;
  const remove = useDeleteAssessment(studentId);
  const [creating, setCreating] = useState(false);
  const hasLevels = (context?.levels || []).length > 0;

  const startNew = () => {
    if (!hasLevels) {
      message.warning("This student isn't on any level yet");
      return;
    }
    setCreating(true);
  };

  // Coming from a group's SS Profile button with no reports yet: open the
  // new-report form straight away, already on that group.
  useEffect(() => {
    if (preferGroupId && hasLevels && !isLoading && window.location.hash === "#reports" && !reports.length) {
      setCreating(true);
    }
  }, [preferGroupId, hasLevels, isLoading, reports.length]);

  const columns = [
    {
      title: "Report",
      key: "report",
      render: (_, r) => (
        <div>
          <div className="flex flex-wrap items-center gap-1.5 font-semibold text-ink">
            <FileText size={15} className="text-muted" />
            {r.template_name}
          </div>
          <div className="mt-1 flex flex-wrap gap-1">
            {r.copied_from_id ? <Pill tone="blue">Copy</Pill> : null}
            {r.customised ? <Pill tone="amber">Edited form</Pill> : null}
          </div>
        </div>
      ),
    },
    { title: "Level", dataIndex: "level_name", render: (v) => v || "-" },
    { title: "Group", dataIndex: "group_name", render: (v) => v || "-" },
    { title: "Teacher", dataIndex: "teacher_name", render: (v) => v || "-" },
    {
      title: "Final result",
      dataIndex: "status",
      render: (v) => (v ? <Pill tone={resultTone(v)}>{v}</Pill> : <span className="text-muted">-</span>),
    },
    { title: "Created", dataIndex: "created_at", render: dateOnly },
    {
      title: "",
      key: "actions",
      align: "right",
      render: (_, r) => (
        <div className="flex justify-end gap-1">
          <Button size="small" type="primary" ghost onClick={() => navigate(`/students/${studentId}/reports/${r.assessment_id}`)}>
            Open
          </Button>
          <Popconfirm
            title="Delete this report?"
            okText="Delete"
            okButtonProps={{ danger: true }}
            onConfirm={async () => {
              try {
                await remove.mutateAsync(r.assessment_id);
                message.success("Report deleted");
              } catch (err) {
                message.error(errorText(err));
              }
            }}
          >
            <Button size="small" type="text" danger>
              Delete
            </Button>
          </Popconfirm>
        </div>
      ),
    },
  ];

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <h3 className="text-[15px] font-bold text-teal-900">SS Profile & level reports</h3>
          <p className="text-xs text-muted">The student sees saved reports in their app.</p>
        </div>
        <Button type="primary" icon={<Plus size={16} />} onClick={startNew} disabled={!context}>
          New report
        </Button>
      </div>
      {error && <div className="bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>}
      <Table
        className="camp-table"
        rowKey="assessment_id"
        loading={isLoading}
        dataSource={reports}
        columns={columns}
        scroll={{ x: 820 }}
        pagination={{ pageSize: 5, hideOnSinglePage: true, className: "!px-4" }}
        locale={{ emptyText: "No reports for this student yet" }}
      />
      <NewReportModal
        open={creating}
        onClose={() => setCreating(false)}
        studentId={studentId}
        context={context}
        reports={reports}
        preferGroupId={preferGroupId}
      />
    </div>
  );
}
