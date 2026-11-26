import React, { forwardRef } from "react";
import {
  computeResult,
  computeSessionReport,
  columnTotals,
  cellKey,
} from "./scoring";

// The printable face of a report.
//
// This is the only place that knows what the paper looks like, and it is driven
// entirely by the template schema - the same component renders the SS Profile
// today and whatever template is added next without being touched.
//
// It is deliberately styled with inline styles in absolute units (pt/px) rather
// than the dashboard's classes: html2canvas rasterises this node directly, so
// anything inherited from the app theme (dark mode, rem sizing, CSS variables)
// would leak into the PDF. Keeping it self-contained means what the teacher
// sees here is exactly what lands in the file.

const PAGE = {
  width: "794px", // A4 at 96dpi, so the canvas maps 1:1 onto the PDF page
  minHeight: "1123px",
  background: "#ffffff",
  color: "#000000",
  padding: "72px 64px",
  boxSizing: "border-box",
  fontFamily: "'Helvetica Neue', Helvetica, Arial, sans-serif",
  fontSize: "11pt",
  lineHeight: 1.55,
};

const RULE = {
  border: "none",
  borderTop: "1px solid #bdbdbd",
  margin: "26px 0",
};

// A value the teacher hasn't filled yet prints as the blank underline from the
// original form, so a half-filled report still reads as the school's document
// instead of showing gaps.
const Blank = () => (
  <span
    style={{
      display: "inline-block",
      minWidth: "190px",
      borderBottom: "1px solid #000",
      verticalAlign: "bottom",
      height: "1em",
    }}
  />
);

// Every rendered field is tagged with its key and lit up when that field has
// focus in the form, so the teacher can see which part of the page they are
// filling in. The highlight is stripped from the clone html2canvas rasterises,
// so it never reaches the exported PDF - see exportAssessmentPdf.
const highlightStyle = (isActive) =>
  isActive
    ? {
        background: "#fff3bf",
        boxShadow: "0 0 0 6px #fff3bf",
        borderRadius: "2px",
        cursor: "pointer",
        transition: "background 180ms ease, box-shadow 180ms ease",
      }
    : {
        cursor: "pointer",
        transition: "background 180ms ease, box-shadow 180ms ease",
      };

const HeaderField = ({ field, value, isActive }) => (
  <li
    data-field-key={field.key}
    data-preview-highlight={isActive ? "1" : undefined}
    style={{ marginBottom: "4px", ...highlightStyle(isActive) }}
  >
    <strong>{field.label}:</strong>{" "}
    {value ? <span>{value}</span> : <Blank />}
  </li>
);

// Status prints as the original checkbox row with the chosen option ticked,
// rather than as plain text, because the school reads these side by side with
// the paper copies they already have on file.
const ChoiceField = ({ field, value, isActive }) => (
  <li
    data-field-key={field.key}
    data-preview-highlight={isActive ? "1" : undefined}
    style={{ marginBottom: "4px", ...highlightStyle(isActive) }}
  >
    <strong>{field.label}:</strong>{" "}
    {(field.options || []).map((option) => (
      <span key={option} style={{ marginRight: "10px", whiteSpace: "nowrap" }}>
        <span
          style={{
            fontWeight: 700,
            marginRight: "0.3em",
            color: value === option ? "#111" : "#9e9e9e",
          }}
        >
          {value === option ? "✓" : "☐"}
        </span>
        {option}
      </span>
    ))}
  </li>
);

const CheckField = ({ field, value, isActive }) => (
  <li
    data-field-key={field.key}
    data-preview-highlight={isActive ? "1" : undefined}
    style={{ marginBottom: "4px", ...highlightStyle(isActive) }}
  >
    {/* A real tick rather than [x]: this prints as a checklist the school
        reads alongside their paper copies. The box is drawn with characters
        rather than a border so html2canvas rasterises it identically to the
        rest of the text. */}
    <span
      style={{
        display: "inline-block",
        width: "1.15em",
        fontWeight: 700,
        color: value ? "#111" : "#9e9e9e",
      }}
    >
      {value ? "✓" : "☐"}
    </span>
    {field.label}
  </li>
);

// The Final Result is worked out from the category scores, never typed, so it
// prints what the scores add up to rather than an answer.
const ComputedField = ({ field, result, isActive }) => (
  <li
    data-field-key={field.key}
    data-preview-highlight={isActive ? "1" : undefined}
    style={{ marginBottom: "4px", ...highlightStyle(isActive) }}
  >
    <strong>{field.label}:</strong>{" "}
    {result && result.result ? (
      <span>
        {result.result}{" "}
        <span style={{ fontSize: "9pt" }}>
          ({result.earned}/{result.available} - {result.percent}%)
        </span>
      </span>
    ) : (
      <Blank />
    )}
  </li>
);

// The Session Evaluation's grid, printed as the table the school's sheet is.
const DOC_CELL = {
  border: "1px solid #333",
  padding: "3px 5px",
  textAlign: "center",
  fontSize: "8.5pt",
};

const DOC_HEAD = { ...DOC_CELL, fontWeight: 700, background: "#f0f0f0" };

const GridSection = ({ section, values, activeKey }) => {
  const rows = section.rows || [];
  const columns = section.columns || [];
  const totals = section.totals || [];

  return (
    <table
      style={{
        borderCollapse: "collapse",
        width: "100%",
        marginBottom: "14px",
      }}
    >
      <thead>
        <tr>
          <th style={{ ...DOC_HEAD, textAlign: "left" }}>Criteria</th>
          {columns.map((c) => (
            <th key={c.key} style={DOC_HEAD}>
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <td style={{ ...DOC_HEAD, textAlign: "left" }}>{row.label}</td>
            {columns.map((c) => {
              const key = cellKey(row.key, c.key);
              const v = values[key];
              return (
                <td
                  key={c.key}
                  data-field-key={key}
                  data-preview-highlight={activeKey === key ? "1" : undefined}
                  style={{
                    ...DOC_CELL,
                    ...highlightStyle(activeKey === key),
                  }}
                >
                  {v === undefined || v === null || v === "" ? "" : v}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
      <tfoot>
        {totals.map((total) => (
          <tr key={total.key}>
            <td style={{ ...DOC_HEAD, textAlign: "left" }}>{total.label}</td>
            {columns.map((c) => {
              if (c.type !== "score") {
                return <td key={c.key} style={DOC_CELL} />;
              }
              const t = columnTotals(section, c, values);
              return (
                <td key={c.key} style={DOC_HEAD}>
                  {total.key === "mark"
                    ? t.sum
                    : total.key === "percent"
                    ? `${Math.round(t.percent)}%`
                    : Math.round(t.average * 10) / 10}
                </td>
              );
            })}
          </tr>
        ))}
      </tfoot>
    </table>
  );
};

// The evaluations, actions and decision the grid works out. Blank until there
// is something to work them out from, so an empty report prints an empty form
// rather than a row of zeros.
const SessionField = ({ field, session, values, isActive }) => {
  let shown = "";

  if (field.type === "eval") {
    const e = session?.evaluations?.[field.key];
    shown = e ? `${e.percent}%` : "";
  } else if (field.type === "action") {
    shown = session?.actions?.[field.key] || "";
  } else if (field.type === "decision") {
    shown = session?.decision || "";
  } else if (field.type === "percent") {
    const v = values[field.key];
    shown = v === undefined || v === null || v === "" ? "" : `${v}%`;
  }

  return (
    <li
      data-field-key={field.key}
      data-preview-highlight={isActive ? "1" : undefined}
      style={{ marginBottom: "4px", ...highlightStyle(isActive) }}
    >
      <strong>{field.label}:</strong>{" "}
      {shown ? <span>{shown}</span> : <Blank />}
    </li>
  );
};

// The value one of the summary columns shows.
const summaryValue = (col, session, values) => {
  if (col.type === "eval") {
    const e = session?.evaluations?.[col.key];
    return e ? `${e.percent}%` : "";
  }
  if (col.type === "action") return session?.actions?.[col.key] || "";
  if (col.type === "decision") return session?.decision || "";
  if (col.type === "percent") {
    const v = values[col.key];
    return v === undefined || v === null || v === "" ? "" : `${v}%`;
  }
  const v = values[col.key];
  return v === undefined || v === null ? "" : String(v);
};

// The block under the grid, drawn the way the sheet draws it: a row of
// headings with the values beneath, then the two decisions as labelled rows.
const SummarySection = ({ section, session, values, activeKey }) => {
  const columns = section.columns || [];
  const rows = section.rows || [];

  const cell = (key) => ({
    ...DOC_CELL,
    ...highlightStyle(activeKey === key),
  });

  return (
    <table
      style={{
        borderCollapse: "collapse",
        width: "100%",
        marginBottom: "14px",
      }}
    >
      <tbody>
        <tr>
          {columns.map((c) => (
            <th key={c.key} style={DOC_HEAD}>
              {c.label}
            </th>
          ))}
        </tr>
        <tr>
          {columns.map((c) => {
            const shown = summaryValue(c, session, values);
            return (
              <td
                key={c.key}
                data-field-key={c.key}
                data-preview-highlight={activeKey === c.key ? "1" : undefined}
                style={cell(c.key)}
              >
                {shown || " "}
              </td>
            );
          })}
        </tr>

        {rows.map((row) => (
          <tr key={row.key}>
            <td style={{ ...DOC_HEAD, textAlign: "left" }}>{row.label}</td>
            <td
              colSpan={Math.max(1, columns.length - 1)}
              data-field-key={row.key}
              data-preview-highlight={activeKey === row.key ? "1" : undefined}
              style={{ ...cell(row.key), textAlign: "left" }}
            >
              {row.type === "radio"
                ? (row.options || []).map((option) => (
                    <span
                      key={option}
                      style={{ marginRight: "12px", whiteSpace: "nowrap" }}
                    >
                      <span
                        style={{
                          fontWeight: 700,
                          marginRight: "0.3em",
                          color:
                            values[row.key] === option ? "#111" : "#9e9e9e",
                        }}
                      >
                        {values[row.key] === option ? "✓" : "☐"}
                      </span>
                      {option}
                    </span>
                  ))
                : summaryValue(row, session, values) || " "}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

const LongField = ({ field, value, index, isActive }) => (
  <div
    key={field.key}
    data-field-key={field.key}
    data-preview-highlight={isActive ? "1" : undefined}
    style={{ marginBottom: "30px", ...highlightStyle(isActive) }}
  >
    <div style={{ fontSize: "13pt", marginBottom: "6px" }}>
      {/* A field the teacher has just added has no title yet. It still gets
          its number, so the printed page keeps its shape while they type. */}
      {index}. {field.label || " "}
    </div>
    <ul style={{ margin: 0, paddingLeft: "22px" }}>
      <li>
        {field.hint ? (
          <div style={{ fontStyle: "italic", marginBottom: "6px" }}>
            {field.hint}
          </div>
        ) : null}
        {/* whiteSpace keeps the teacher's own line breaks in the PDF */}
        <div style={{ whiteSpace: "pre-wrap", minHeight: "2.6em" }}>
          {value || ""}
        </div>
      </li>
    </ul>
  </div>
);

const AssessmentDocument = forwardRef(
  ({ schema, values = {}, activeKey = null }, ref) => {
  if (!schema) return null;

  const sections = schema.sections || [];
  const result = computeResult(schema, values);
  const session = computeSessionReport(schema, values);

  // The numbering in the printed form runs across the long-answer fields
  // (1. Concerns, 2. Action, 3. Progress), not per section, so it is counted
  // here rather than reset inside each section.
  let longFieldIndex = 0;

  return (
    <div ref={ref} style={PAGE}>
      <div
        style={{
          fontSize: "19pt",
          fontWeight: 400,
          marginBottom: "14px",
        }}
      >
        {schema.title}
      </div>

      {sections.map((section, sectionIndex) => {
        const fields = section.fields || [];

        // Layout follows each FIELD's own type, not the section's: short
        // fields print as the bulleted header list, long ones as numbered
        // blocks. Deciding this per section meant one long field added to the
        // header turned Student Name, Teacher and Status into numbered
        // paragraphs, which is not the school's form.
        //
        // Runs of consecutive short fields are collected into one <ul> so the
        // bullets stay a single list rather than one list per bullet.
        const blocks = [];
        if (section.type === "summary") {
          return (
            <React.Fragment key={section.key || sectionIndex}>
              {section.title ? (
                <div style={{ fontSize: "15pt", margin: "0 0 10px" }}>
                  {section.title}
                </div>
              ) : null}
              <SummarySection
                section={section}
                session={session}
                values={values}
                activeKey={activeKey}
              />
              {sectionIndex < sections.length - 1 ? <hr style={RULE} /> : null}
            </React.Fragment>
          );
        }

        if (section.type === "grid") {
          return (
            <React.Fragment key={section.key || sectionIndex}>
              {section.title ? (
                <div style={{ fontSize: "15pt", margin: "0 0 10px" }}>
                  {section.title}
                </div>
              ) : null}
              <GridSection
                section={section}
                values={values}
                activeKey={activeKey}
              />
              {sectionIndex < sections.length - 1 ? <hr style={RULE} /> : null}
            </React.Fragment>
          );
        }

        fields.forEach((field) => {
          const isShort =
            field.type === "text" ||
            field.type === "radio" ||
            field.type === "check" ||
            field.type === "computed" ||
            field.type === "eval" ||
            field.type === "action" ||
            field.type === "decision" ||
            field.type === "percent";
          const last = blocks[blocks.length - 1];

          if (isShort) {
            if (last && last.kind === "list") {
              last.fields.push(field);
            } else {
              blocks.push({ kind: "list", fields: [field] });
            }
          } else {
            longFieldIndex += 1;
            blocks.push({ kind: "long", field, index: longFieldIndex });
          }
        });

        return (
          <React.Fragment key={section.key || sectionIndex}>
            {/* Shown as soon as the section has a title OR a mark, so a
                category added mid-edit does not look empty on the page while
                it is still being named. */}
            {section.title || section.score ? (
              <div style={{ fontSize: "15pt", margin: "0 0 6px" }}>
                {section.title}
                {section.score ? (
                  <span
                    data-field-key={section.score.key}
                    style={{
                      fontSize: "11pt",
                      fontWeight: 400,
                      ...highlightStyle(activeKey === section.score.key),
                    }}
                  >
                    {"  -  "}
                    {values[section.score.key] === undefined ||
                    values[section.score.key] === null ||
                    values[section.score.key] === ""
                      ? "__"
                      : values[section.score.key]}
                    {" / "}
                    {section.score.max || schema.scoring?.max || 10}
                  </span>
                ) : null}
              </div>
            ) : null}

            {section.note ? (
              <div
                style={{ fontStyle: "italic", fontSize: "10pt", marginBottom: 8 }}
              >
                {section.note}
              </div>
            ) : null}

            {blocks.map((block, blockIndex) =>
              block.kind === "list" ? (
                <ul
                  key={`list-${blockIndex}`}
                  style={{ margin: "0 0 10px", paddingLeft: "22px" }}
                >
                  {block.fields.map((field) =>
                    field.type === "radio" ? (
                      <ChoiceField
                        key={field.key}
                        field={field}
                        value={values[field.key]}
                        isActive={activeKey === field.key}
                      />
                    ) : field.type === "check" ? (
                      <CheckField
                        key={field.key}
                        field={field}
                        value={values[field.key]}
                        isActive={activeKey === field.key}
                      />
                    ) : field.type === "computed" ? (
                      <ComputedField
                        key={field.key}
                        field={field}
                        result={result}
                        isActive={activeKey === field.key}
                      />
                    ) : field.type === "eval" ||
                      field.type === "action" ||
                      field.type === "decision" ||
                      field.type === "percent" ? (
                      <SessionField
                        key={field.key}
                        field={field}
                        session={session}
                        values={values}
                        isActive={activeKey === field.key}
                      />
                    ) : (
                      <HeaderField
                        key={field.key}
                        field={field}
                        value={values[field.key]}
                        isActive={activeKey === field.key}
                      />
                    )
                  )}
                </ul>
              ) : (
                <LongField
                  key={block.field.key}
                  field={block.field}
                  value={values[block.field.key]}
                  index={block.index}
                  isActive={activeKey === block.field.key}
                />
              )
            )}

            {sectionIndex < sections.length - 1 ? <hr style={RULE} /> : null}
          </React.Fragment>
        );
      })}

      {schema.note ? (
        <>
          <hr style={RULE} />
          <div style={{ fontStyle: "italic" }}>Note: {schema.note}</div>
        </>
      ) : null}
    </div>
  );
});

export default AssessmentDocument;
