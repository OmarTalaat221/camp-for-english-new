import React, { useState } from "react";
import { Button, InputNumber, Radio, Select, Tag, Tooltip } from "antd";
import { EditOutlined, UndoOutlined } from "@ant-design/icons";

// The block under the session grid, laid out the way the school's sheet lays
// it out: a row of headings - the two evaluations, their actions, the test -
// with the values underneath, then Final Decision and Teacher Decision as
// labelled rows.
//
// Only two things here are typed in: the test mark and the teacher's own
// decision. Everything else follows from the grid above, so it is shown read
// only rather than as an input a teacher might try to overwrite.

const CELL = {
  border: "1px solid #f0f0f0",
  padding: "8px",
  textAlign: "center",
  verticalAlign: "middle",
};

const HEAD = {
  ...CELL,
  background: "#fafafa",
  fontWeight: 600,
  fontSize: 12,
  whiteSpace: "nowrap",
};

const ACTION_COLORS = {
  "On Track": "green",
  Plan: "orange",
  Warning: "red",
};

const DECISION_COLORS = {
  Pass: "green",
  "Pass + Concerns": "orange",
  Fail: "red",
};

const num = (v) => {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
};

const HELP = {
  eval:
    "Worked out from the sessions above: attendance 50%, dictation 20%, and homework, participation and video 10% each. Behaviour is recorded but does not count.",
  action:
    "Follows the evaluation to its left - under 60% is a Warning, under 80% is a Plan, above that is On Track.",
  test: "The test mark as a percentage. This is typed in.",
  decision:
    "The 7th session evaluation and the test mark together. If the two fall in different bands it says Check Manually rather than guess.",
  teacher: "The teacher's own call, whatever the figures say.",
};

const SessionSummary = ({
  section,
  schema,
  session,
  values = {},
  onChange,
  onFocusField,
  disabled = false,
}) => {
  const columns = section.columns || [];
  const rows = section.rows || [];

  const setField = (key, value) => onChange({ ...values, [key]: value });

  // ---- overriding a worked-out figure ---------------------------------
  // Every figure here is calculated, but the teacher has the last word. A
  // calculated cell shows its value with a pencil; editing stores the
  // teacher's figure as `<key>_manual`, and the undo arrow drops it so the
  // calculation shows again. A manual figure is marked so nobody mistakes it
  // for the sheet's own arithmetic.
  const [editing, setEditing] = useState({});
  const manualKey = (key) => `${key}_manual`;
  const isManual = (key) => !!session?.overridden?.[key];
  const isOpen = (key) => isManual(key) || !!editing[key];

  const open = (key, initial) => {
    setEditing((prev) => ({ ...prev, [key]: true }));
    if (initial !== null && initial !== undefined) {
      setField(manualKey(key), initial);
    }
  };

  const reset = (key) => {
    setEditing((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    const next = { ...values };
    delete next[manualKey(key)];
    onChange(next);
  };

  const unique = (list) => list.filter((v, i) => v && list.indexOf(v) === i);
  const actionOptions = unique(
    (schema?.scoring?.actionBands || []).map((b) => b.result)
  );
  const decisionOptions = unique([
    ...(schema?.scoring?.decision || []).map((d) => d.result),
    schema?.scoring?.fallback,
  ]);

  const calculatedLabel = (key, suffix = "") => {
    const c = session?.calculated?.[key];
    return c === null || c === undefined ? "nothing yet" : `${c}${suffix}`;
  };

  const editButton = (k, initial) => (
    <Tooltip title="Change this figure by hand">
      <Button
        size="small"
        type="text"
        icon={<EditOutlined />}
        disabled={disabled}
        onClick={() => open(k, initial)}
      />
    </Tooltip>
  );

  const resetButton = (k, suffix) => (
    <Tooltip title={`Back to the calculated figure (${calculatedLabel(k, suffix)})`}>
      <Button
        size="small"
        type="text"
        icon={<UndoOutlined />}
        disabled={disabled}
        onClick={() => reset(k)}
      />
    </Tooltip>
  );

  const manualTag = (k) =>
    isManual(k) ? (
      <Tag color="gold" style={{ margin: 0, fontSize: 11 }}>
        Manual
      </Tag>
    ) : null;

  const CELL_ROW = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    flexWrap: "wrap",
  };

  const columnCell = (column) => {
    if (column.type === "eval") {
      const e = session?.evaluations?.[column.key];

      if (isOpen(column.key)) {
        return (
          <div data-answer="1" style={CELL_ROW}>
            <InputNumber
              min={0}
              max={100}
              step={0.1}
              value={num(values[manualKey(column.key)])}
              disabled={disabled}
              onChange={(v) => setField(manualKey(column.key), v)}
              addonAfter="%"
              style={{ width: 110 }}
            />
            {manualTag(column.key)}
            {resetButton(column.key, "%")}
          </div>
        );
      }

      return (
        <div data-answer="1" style={CELL_ROW}>
          {e ? (
            <Tag color="blue" style={{ fontSize: 14, margin: 0 }}>
              {e.percent}%
            </Tag>
          ) : (
            <span style={{ opacity: 0.4, fontSize: 12 }}>-</span>
          )}
          {editButton(column.key, e ? e.percent : null)}
        </div>
      );
    }

    if (column.type === "action") {
      const a = session?.actions?.[column.key];

      if (isOpen(column.key)) {
        return (
          <div data-answer="1" style={CELL_ROW}>
            <Select
              size="small"
              value={values[manualKey(column.key)] || undefined}
              disabled={disabled}
              placeholder="Choose"
              onChange={(v) => setField(manualKey(column.key), v)}
              options={actionOptions.map((o) => ({ value: o, label: o }))}
              style={{ minWidth: 110 }}
            />
            {manualTag(column.key)}
            {resetButton(column.key, "")}
          </div>
        );
      }

      return (
        <div data-answer="1" style={CELL_ROW}>
          {a ? (
            <Tag color={ACTION_COLORS[a] || "default"} style={{ margin: 0 }}>
              {a}
            </Tag>
          ) : (
            <span style={{ opacity: 0.4, fontSize: 12 }}>-</span>
          )}
          {editButton(column.key, a)}
        </div>
      );
    }

    // The test mark - typed in, always.
    return (
      <div data-answer="1">
        <InputNumber
          min={0}
          max={100}
          value={
            values[column.key] === undefined || values[column.key] === ""
              ? null
              : values[column.key]
          }
          disabled={disabled}
          onChange={(v) => setField(column.key, v)}
          addonAfter="%"
          style={{ width: 110 }}
        />
      </div>
    );
  };

  const rowCell = (row) => {
    if (row.type === "decision") {
      const d = session?.decision;
      const ROW = { ...CELL_ROW, justifyContent: "flex-start" };

      if (isOpen(row.key)) {
        return (
          <div data-answer="1" style={ROW}>
            <Select
              value={values[manualKey(row.key)] || undefined}
              disabled={disabled}
              placeholder="Choose the final decision"
              onChange={(v) => setField(manualKey(row.key), v)}
              options={decisionOptions.map((o) => ({ value: o, label: o }))}
              style={{ minWidth: 200 }}
            />
            {manualTag(row.key)}
            {resetButton(row.key, "")}
          </div>
        );
      }

      return (
        <div data-answer="1" style={ROW}>
          {d ? (
            <Tag
              color={DECISION_COLORS[d] || "default"}
              style={{ fontSize: 14, margin: 0 }}
            >
              {d}
            </Tag>
          ) : (
            <span style={{ opacity: 0.5, fontSize: 12 }}>
              Needs the sessions above and a test mark
            </span>
          )}
          {editButton(row.key, d)}
        </div>
      );
    }

    return (
      <div data-answer="1">
        <Radio.Group
          value={values[row.key]}
          disabled={disabled}
          onChange={(e) => setField(row.key, e.target.value)}
        >
          {(row.options || []).map((option) => (
            <Radio key={option} value={option}>
              {option}
            </Radio>
          ))}
        </Radio.Group>
      </div>
    );
  };

  return (
    <div style={{ overflowX: "auto" }}>
      <table
        style={{ borderCollapse: "collapse", width: "100%", minWidth: 680 }}
      >
        <tbody>
          <tr>
            {columns.map((column) => (
              <th key={column.key} style={HEAD}>
                <Tooltip title={HELP[column.type] || ""}>
                  <span style={{ cursor: "help" }}>{column.label}</span>
                </Tooltip>
              </th>
            ))}
          </tr>
          <tr>
            {columns.map((column) => (
              <td
                key={column.key}
                style={CELL}
                data-form-field-key={column.key}
                onFocus={() => onFocusField && onFocusField(column.key)}
              >
                {columnCell(column)}
              </td>
            ))}
          </tr>

          {rows.map((row) => (
            <tr key={row.key}>
              <td style={{ ...HEAD, textAlign: "left" }}>
                <Tooltip
                  title={
                    row.type === "decision" ? HELP.decision : HELP.teacher
                  }
                >
                  <span style={{ cursor: "help" }}>{row.label}</span>
                </Tooltip>
              </td>
              <td
                colSpan={Math.max(1, columns.length - 1)}
                style={{ ...CELL, textAlign: "left" }}
                data-form-field-key={row.key}
                onFocus={() => onFocusField && onFocusField(row.key)}
              >
                {rowCell(row)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default SessionSummary;
