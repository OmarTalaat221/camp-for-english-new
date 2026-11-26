import React from "react";
import { Input, InputNumber, Tooltip, Button, Popconfirm } from "antd";
import { cellKey, columnTotals } from "./scoring";

// The Session Evaluation's grid: sessions down the side, criteria across.
//
// It is a real table rather than a list of fields because that is what the
// school's sheet is, and a teacher filling in seven sessions needs to see the
// run of marks down a column. On a phone it scrolls sideways instead of
// reflowing, for the same reason the page does: a reflowed grid stops being
// the thing they are used to reading.
//
// The totals under it are the sheet's own three rows - Mark, Per % and AVG.

const CELL = {
  border: "1px solid #f0f0f0",
  padding: "6px 8px",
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

const SessionGrid = ({
  section,
  schema,
  values = {},
  onChange,
  onFocusField,
  disabled = false,
}) => {
  const rows = section.rows || [];
  const columns = section.columns || [];
  const totals = section.totals || [];

  const setCell = (key, value) => onChange({ ...values, [key]: value });

  // Filling seven sessions by hand just to see what the report looks like is
  // a chore, so this drops a plausible set of marks in - varied rather than
  // all the same, so the totals and the evaluations actually differ.
  const fillSample = () => {
    const next = { ...values };
    rows.forEach((row, rowIndex) => {
      columns.forEach((column) => {
        const key = cellKey(row.key, column.key);
        if (column.type === "score") {
          const max = column.max || 10;
          // A repeating but uneven pattern, offset per column so no two
          // criteria score the same down the sheet.
          const spread = [0, -1, 1, -2, 0, 1, -1][rowIndex % 7];
          const base = max - (columns.indexOf(column) % 3);
          next[key] = Math.max(0, Math.min(max, base + spread));
        } else if (column.key === "date") {
          next[key] = `S${rowIndex + 1}`;
        }
      });
    });
    onChange(next);
  };

  const clearGrid = () => {
    const next = { ...values };
    rows.forEach((row) =>
      columns.forEach((column) => delete next[cellKey(row.key, column.key)])
    );
    onChange(next);
  };

  return (
    <div>
      {disabled ? null : (
        <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
          <Tooltip title="Fills the grid with example marks so you can see how the report reads. Change anything you like afterwards.">
            <Button size="small" onClick={fillSample}>
              Fill with sample marks
            </Button>
          </Tooltip>
          <Popconfirm
            title="Clear every mark in the grid?"
            okText="Clear"
            okButtonProps={{ danger: true }}
            onConfirm={clearGrid}
          >
            <Button size="small" type="text" danger>
              Clear grid
            </Button>
          </Popconfirm>
        </div>
      )}

    <div style={{ overflowX: "auto" }}>
      <table
        style={{
          borderCollapse: "collapse",
          width: "100%",
          minWidth: 760,
        }}
      >
        <thead>
          <tr>
            <th style={{ ...HEAD, textAlign: "left" }}>Criteria</th>
            {columns.map((column) => (
              <th key={column.key} style={HEAD}>
                {column.weight > 0 ? (
                  <Tooltip
                    title={`Out of ${column.max || 10} each session. Worth ${
                      column.weight
                    }% of the evaluation.`}
                  >
                    <span style={{ cursor: "help" }}>
                      {column.label}
                      <span style={{ opacity: 0.5, fontWeight: 400 }}>
                        {" "}
                        /{column.max || 10}
                      </span>
                    </span>
                  </Tooltip>
                ) : column.type === "score" ? (
                  // Behavior is marked but carries no weight in the school's
                  // own formula, which is worth saying rather than leaving the
                  // teacher to wonder why it changes nothing.
                  <Tooltip
                    title={`Out of ${
                      column.max || 10
                    } each session. Recorded, but it does not count towards the evaluation.`}
                  >
                    <span style={{ cursor: "help" }}>
                      {column.label}
                      <span style={{ opacity: 0.5, fontWeight: 400 }}>
                        {" "}
                        /{column.max || 10}
                      </span>
                    </span>
                  </Tooltip>
                ) : (
                  column.label
                )}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <td style={{ ...HEAD, textAlign: "left" }}>{row.label}</td>
              {columns.map((column) => {
                const key = cellKey(row.key, column.key);
                return (
                  <td
                    key={column.key}
                    style={CELL}
                    data-form-field-key={key}
                    onFocus={() => onFocusField && onFocusField(key)}
                  >
                    <div data-answer="1">
                      {column.type === "score" ? (
                        <InputNumber
                          min={0}
                          max={column.max || 10}
                          value={
                            values[key] === undefined || values[key] === ""
                              ? null
                              : values[key]
                          }
                          disabled={disabled}
                          onChange={(v) => setCell(key, v)}
                          style={{ width: 64 }}
                        />
                      ) : (
                        <Input
                          value={values[key] || ""}
                          disabled={disabled}
                          onChange={(e) => setCell(key, e.target.value)}
                          style={{
                            minWidth: column.key === "comments" ? 160 : 90,
                          }}
                        />
                      )}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>

        <tfoot>
          {totals.map((total) => (
            <tr key={total.key}>
              <td style={{ ...HEAD, textAlign: "left" }}>{total.label}</td>
              {columns.map((column) => {
                if (column.type !== "score") {
                  return <td key={column.key} style={CELL} />;
                }

                const t = columnTotals(section, column, values);
                const shown =
                  total.key === "mark"
                    ? t.sum
                    : total.key === "percent"
                    ? `${Math.round(t.percent)}%`
                    : Math.round(t.average * 10) / 10;

                return (
                  <td
                    key={column.key}
                    style={{ ...CELL, background: "#fafafa", fontWeight: 600 }}
                  >
                    {shown}
                  </td>
                );
              })}
            </tr>
          ))}
        </tfoot>
      </table>
    </div>
    </div>
  );
};

export default SessionGrid;
