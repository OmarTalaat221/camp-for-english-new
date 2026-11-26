import React, { useCallback, useEffect, useState } from "react";
import {
  Modal,
  Input,
  InputNumber,
  DatePicker,
  Spin,
  Alert,
} from "antd";
import axios from "axios";
import dayjs from "dayjs";
import { toast } from "@/lib/toast";
import { API_BASE_URL as BASE_URL } from "@/lib/http";

const { TextArea } = Input;

const CAPTION = {
  fontSize: 11,
  textTransform: "uppercase",
  letterSpacing: 0.5,
  opacity: 0.5,
};

// The evaluation a teacher writes after a session, which the parent reads in
// their app straight away.
//
// It is a modal rather than a page because it is opened from a row in a list
// of students and is meant to take seconds: the teacher marks the criteria,
// adds a line if there is anything to say, and saves.
//
// The criteria come from the Daily Report template rather than being written
// here, so the school can change what is graded without a release - the same
// arrangement as the other reports.

const DailyReportModal = ({
  open,
  student,
  groupId,
  levelId,
  adminId,
  onClose,
  onSaved,
}) => {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [template, setTemplate] = useState(null);
  const [values, setValues] = useState({});
  const [sessionDate, setSessionDate] = useState(dayjs());

  // The form as this report uses it. It starts as the template's and is only
  // stored with the report once the teacher changes something - a reworded
  // criterion, or a different total - so untouched reports keep following the
  // template.
  const [schema, setSchema] = useState(null);
  const [customised, setCustomised] = useState(false);

  const fetchTemplate = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get(
        `${BASE_URL}/admin/assessments/select_templates.php?age_type=kids`
      );
      const list = res?.data?.status === "success" ? res.data.data || [] : [];
      const daily = list.find((t) => t.schema?.kind === "daily");
      setTemplate(daily || null);
    } catch (err) {
      toast.error("Could not load the daily report form");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    // Start clean each time: this is one session's report, not a draft that
    // carries over from the student before.
    setValues({});
    setSessionDate(dayjs());
    setCustomised(false);
    setSchema(template ? JSON.parse(JSON.stringify(template.schema)) : null);
    if (!template) fetchTemplate();
  }, [open, template, fetchTemplate]);

  const fields = schema?.sections?.[0]?.fields || [];

  const setField = (key, value) =>
    setValues((prev) => ({ ...prev, [key]: value }));

  // Editing the form rather than the marks. Both go through a functional
  // update so a change that touches the form and the marks together - like
  // lowering a total below the mark already entered - keeps both.
  const setFieldProp = (index, prop, value) => {
    setSchema((prev) => {
      const next = JSON.parse(JSON.stringify(prev));
      next.sections[0].fields[index][prop] = value;
      return next;
    });
    setCustomised(true);
  };

  const setFieldMax = (index, value) => {
    const max = Number(value) || 1;
    const field = fields[index];

    setFieldProp(index, "max", max);

    // A mark already above the new total would read as more than full marks.
    const current = values[field.key];
    if (current !== undefined && current !== null && current > max) {
      setValues((prev) => ({ ...prev, [field.key]: max }));
    }
  };

  const handleSave = async () => {
    if (!template) return;

    // A report with nothing marked would reach the parent saying nothing, so
    // it is refused rather than sent.
    const anyMarked = fields.some((f) => {
      const v = values[f.key];
      return v !== undefined && v !== null && v !== "";
    });

    if (!anyMarked) {
      toast.error("Mark at least one criterion before saving");
      return;
    }

    setSaving(true);
    try {
      const res = await axios.post(
        `${BASE_URL}/admin/assessments/add_daily_report.php`,
        {
          student_id: student?.student_id,
          template_id: template.template_id,
          group_id: groupId || student?.group_id || 0,
          level_id: levelId || student?.level_id || 0,
          session_date: sessionDate.format("YYYY-MM-DD"),
          data: values,
          // Only a form the teacher actually changed is stored; the rest
          // follow the template.
          schema: customised ? schema : null,
          admin_id: adminId,
        }
      );

      if (res?.data?.status !== "success") {
        throw new Error(res?.data?.message || "Save failed");
      }

      // The push is reported separately from the save: the report is stored
      // either way and the parent sees it in their app regardless, so a push
      // that did not land is worth saying plainly rather than hiding behind a
      // success message - but it is not a failure.
      const note = res.data.notification;

      if (!note || note.status === "success") {
        toast.success("Report saved and sent to the parent");
      } else if (note.status === "warning") {
        toast.info(
          "Report saved. The parent will see it in the app - no phone of theirs is registered for notifications yet."
        );
      } else {
        toast.info(
          "Report saved. The parent will see it in the app, but the phone notification did not go through."
        );
      }

      onSaved && onSaved();
      onClose && onClose();
    } catch (err) {
      toast.error(err?.message || "Could not save the report");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={`Daily Report${student?.name ? ` - ${student.name}` : ""}`}
      open={open}
      onCancel={onClose}
      onOk={handleSave}
      okText="Save and send"
      confirmLoading={saving}
      okButtonProps={{ disabled: !template }}
      width={560}
    >
      <Spin spinning={loading}>
        {!loading && !template ? (
          <Alert
            type="warning"
            showIcon
            message="No Daily Report form is set up"
            description="The Daily Report template is missing from the database, so there is nothing to fill in yet."
          />
        ) : null}

        {template ? (
          <>
            <div
              style={{
                marginBottom: 16,
                padding: "8px 12px",
                background: "#f6f6f6",
                borderRadius: 6,
                fontSize: 12,
              }}
            >
              The parent sees this in their app as soon as you save it.
            </div>

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: "block", marginBottom: 4 }}>
                Session date
              </label>
              <DatePicker
                value={sessionDate}
                onChange={(d) => setSessionDate(d || dayjs())}
                allowClear={false}
                style={{ width: "100%" }}
              />
            </div>

            {/* A compact row per criterion - title, mark, total - rather
                than a stacked block each. Seven stacked blocks made a dialog
                the teacher had to scroll through after every session. The
                title and the total are inputs because the school wanted both
                adjustable; changing either marks this report as carrying its
                own form. */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 72px 12px 72px",
                gap: "8px 6px",
                alignItems: "center",
                marginBottom: 14,
              }}
            >
              <div style={CAPTION}>Criterion</div>
              <div style={{ ...CAPTION, textAlign: "center" }}>Mark</div>
              <div />
              <div style={{ ...CAPTION, textAlign: "center" }}>Out of</div>

              {fields
                .filter((f) => f.type === "score")
                .map((field) => {
                  const index = fields.indexOf(field);
                  return (
                    <React.Fragment key={field.key}>
                      <Input
                        value={field.label}
                        onChange={(e) =>
                          setFieldProp(index, "label", e.target.value)
                        }
                        placeholder="Criterion"
                      />
                      <InputNumber
                        min={0}
                        max={field.max || 10}
                        value={
                          values[field.key] === undefined
                            ? null
                            : values[field.key]
                        }
                        onChange={(v) => setField(field.key, v)}
                        style={{ width: "100%" }}
                      />
                      <div style={{ textAlign: "center", opacity: 0.4 }}>/</div>
                      <InputNumber
                        min={1}
                        value={field.max || 10}
                        onChange={(v) => setFieldMax(index, v)}
                        style={{ width: "100%" }}
                      />
                    </React.Fragment>
                  );
                })}
            </div>

            {fields
              .filter((f) => f.type !== "score")
              .map((field) => {
                const index = fields.indexOf(field);
                return (
                  <div key={field.key} style={{ marginBottom: 12 }}>
                    <Input
                      value={field.label}
                      onChange={(e) =>
                        setFieldProp(index, "label", e.target.value)
                      }
                      placeholder="Title"
                      style={{ fontWeight: 600, marginBottom: 6 }}
                    />
                    {field.type === "textarea" ? (
                      <TextArea
                        rows={3}
                        value={values[field.key] || ""}
                        onChange={(e) => setField(field.key, e.target.value)}
                        placeholder={field.hint || ""}
                      />
                    ) : (
                      <Input
                        value={values[field.key] || ""}
                        onChange={(e) => setField(field.key, e.target.value)}
                      />
                    )}
                  </div>
                );
              })}

          </>
        ) : null}
      </Spin>
    </Modal>
  );
};

export default DailyReportModal;
