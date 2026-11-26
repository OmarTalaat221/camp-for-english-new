// Helpers that read a report's schema. Shared by the fill form, the editor
// page and the report list, so they all agree on what a field is.
import { computeResult, computeSessionReport } from "./scoring";

export const allFields = (schema) => (schema?.sections || []).flatMap((s) => s.fields || []);

// The header fields that are filled in from the enrollment.
export const AUTO_SOURCES = ["student_name", "level_name", "group_name", "teacher_name"];

export const buildAutoValues = (schema, source) => {
  const values = {};
  allFields(schema).forEach((field) => {
    if (field.auto && source[field.auto]) values[field.key] = source[field.auto];
  });
  return values;
};

// The field holding the outcome the teacher picks (SS Profile's Status).
export const resultField = (schema) =>
  allFields(schema).find((f) => f.result && f.type === "radio") || null;

// The last field marked `result`, as the old drawer's findResultKey did.
export const resultKey = (schema) =>
  allFields(schema)
    .filter((f) => f.result)
    .pop()?.key || null;

// What goes into the `status` column, worked out the same way as before:
// a Session Evaluation's decision, else a checklist's computed result, else
// whatever the teacher picked.
export const reportStatus = (schema, values) => {
  const session = computeSessionReport(schema, values);
  if (session?.decision) return session.decision;
  const computed = computeResult(schema, values);
  if (computed) return computed.result || "";
  const key = resultKey(schema);
  return (key && values[key]) || "";
};

export const STATUS_HELP = {
  Pass: "Ready for the next level.",
  Repeat: "Should take this level again.",
  "Pass with concern": "Moves on, with points to watch.",
};
