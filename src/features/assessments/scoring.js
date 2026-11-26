// Works out a report's computed values from what has been entered.
//
// Two unrelated reports need this, so both live here:
//
//  - the Targets checklists, where each category carries one mark and the
//    Final Result is the percentage of the marks awarded;
//  - the Session Evaluation, a grid of seven sessions scored against weighted
//    criteria, with two evaluations, an action for each, and a final decision
//    that pairs the last evaluation with a test mark.
//
// Every threshold and weight comes from the template schema rather than from
// here, so the school can change what counts as a pass without a release.

/* ------------------------------------------------------------------ *
 * Targets checklists
 * ------------------------------------------------------------------ */

export const scoredSections = (schema) =>
  (schema?.sections || []).filter((s) => s.score && s.score.key);

export const computeResult = (schema, values = {}) => {
  const sections = scoredSections(schema);
  if (!sections.length) return null;

  const max = schema?.scoring?.max || 10;

  let earned = 0;
  let available = 0;

  sections.forEach((section) => {
    const raw = values[section.score.key];
    if (raw === undefined || raw === null || raw === "") return;

    const n = Number(raw);
    if (Number.isNaN(n)) return;

    earned += n;
    available += section.score.max || max;
  });

  if (!available) return null;

  const percent = Math.round((earned / available) * 100);

  const thresholds = schema?.scoring?.thresholds || [];
  // Highest matching band wins, so the order in the template does not matter.
  const band = [...thresholds]
    .sort((a, b) => b.min - a.min)
    .find((t) => percent >= t.min);

  return {
    earned,
    available,
    percent,
    result: band ? band.result : null,
  };
};

/* ------------------------------------------------------------------ *
 * Session Evaluation
 * ------------------------------------------------------------------ */

export const gridSection = (schema) =>
  (schema?.sections || []).find((s) => s.type === "grid") || null;

// One cell's value. Keys are flat in the saved data - "s1_attendance" - so a
// report's answers stay one level deep like every other template's.
export const cellKey = (rowKey, columnKey) => `${rowKey}_${columnKey}`;

const num = (v) => {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
};

// Column totals printed under the grid: the sum, that sum as a percentage of
// what was available, and the average of the sessions actually marked.
export const columnTotals = (section, column, values = {}, upto) => {
  const rows = (section.rows || []).slice(0, upto || (section.rows || []).length);
  const max = column.max || 10;

  let sum = 0;
  let marked = 0;

  rows.forEach((row) => {
    const n = num(values[cellKey(row.key, column.key)]);
    if (n === null) return;
    sum += n;
    marked += 1;
  });

  return {
    sum,
    marked,
    // Out of every session in range, not just the marked ones - a session left
    // blank is a session the student scored nothing for, which is what the
    // sheet's SUM/70 does.
    available: rows.length * max,
    percent: rows.length ? (sum / (rows.length * max)) * 100 : 0,
    average: marked ? sum / marked : 0,
  };
};

// An evaluation over the first `upto` sessions: each weighted criterion
// contributes its share of its weight, and the shares add up to a percentage.
//
// This is the sheet's formula written out:
//   ((SUM(att)/(10*n)) * 50) + ((SUM(hw)/(10*n)) * 10) + ...
export const computeEvaluation = (schema, values = {}, upto) => {
  const section = gridSection(schema);
  if (!section) return null;

  const weighted = (section.columns || []).filter((c) => c.weight > 0);
  if (!weighted.length) return null;

  // Nothing marked yet reads as "not evaluated" rather than as zero, so an
  // untouched report does not announce a Fail.
  const rows = (section.rows || []).slice(0, upto);
  const anyMarked = weighted.some((c) =>
    rows.some((r) => num(values[cellKey(r.key, c.key)]) !== null)
  );
  if (!anyMarked) return null;

  let percent = 0;
  weighted.forEach((column) => {
    const totals = columnTotals(section, column, values, upto);
    percent += (totals.sum / (totals.available || 1)) * column.weight;
  });

  return {
    percent: Math.round(percent * 10) / 10,
    upto,
  };
};

// The Action beside an evaluation: the first band it falls below, else the
// band with no ceiling.
export const computeAction = (schema, percent) => {
  if (percent === null || percent === undefined) return null;

  const bands = schema?.scoring?.actionBands || [];
  const hit = bands.find((b) => b.below === undefined || percent < b.below);
  return hit ? hit.result : null;
};

// The Final Decision: the evaluation and the test mark have to agree on a
// band. A pair that matches none is flagged rather than guessed at - that is
// what the school's sheet does.
export const computeDecision = (schema, evalPercent, testPercent) => {
  if (
    evalPercent === null ||
    evalPercent === undefined ||
    testPercent === null ||
    testPercent === undefined ||
    testPercent === ""
  ) {
    return null;
  }

  const t = Number(testPercent);
  if (Number.isNaN(t)) return null;

  const bands = schema?.scoring?.decision || [];
  const hit = bands.find(
    (b) =>
      evalPercent >= b.eval[0] &&
      evalPercent <= b.eval[1] &&
      t >= b.test[0] &&
      t <= b.test[1]
  );

  return hit ? hit.result : schema?.scoring?.fallback || null;
};

// Everything the Session Evaluation computes, in one call, so the form, the
// printed page and the save path all read the same numbers.
export const computeSessionReport = (schema, values = {}) => {
  const section = gridSection(schema);
  if (!section) return null;

  const evaluations = {};
  const actions = {};

  // The evaluation block used to be a list of fields. Laid out like the
  // school's sheet it became a summary section, which keeps the same items in
  // `columns` (the evaluations, their actions, the test) and `rows` (the final
  // and teacher decisions). Reading `fields` alone found none of them, so every
  // evaluation, action and decision stayed blank however fully the sessions
  // were marked. All three lists are read now. The grid's own columns and rows
  // carry no eval/action/decision type, so they pass through untouched.
  const items = (schema.sections || []).flatMap((sec) => [
    ...(sec.fields || []),
    ...(sec.columns || []),
    ...(sec.rows || []),
  ]);

  // A teacher may overrule any worked-out figure. The override is stored next
  // to the answers as `<key>_manual`, never in place of the calculation, so
  // clearing it brings the calculated figure straight back. `calculated` keeps
  // the worked-out value even while overridden, for the "back to" hint, and
  // `overridden` says which cells are the teacher's own.
  //
  // Overrides are applied in order: an overridden evaluation feeds its action
  // and the final decision, unless those are overridden as well.
  const manual = (key) => {
    const v = values[`${key}_manual`];
    return v === undefined || v === null || v === "" ? null : v;
  };
  const calculated = {};
  const overridden = {};

  items.forEach((field) => {
    if (field.type === "eval") {
      const auto = computeEvaluation(schema, values, field.upto);
      calculated[field.key] = auto ? auto.percent : null;

      const m = num(manual(field.key));
      if (m !== null) {
        evaluations[field.key] = { percent: m, upto: field.upto };
        overridden[field.key] = true;
      } else {
        evaluations[field.key] = auto;
      }
    }
  });

  items.forEach((field) => {
    if (field.type === "action") {
      const source = evaluations[field.from];
      const auto = source ? computeAction(schema, source.percent) : null;
      calculated[field.key] = auto;

      const m = manual(field.key);
      actions[field.key] = m !== null ? m : auto;
      if (m !== null) overridden[field.key] = true;
    }
  });

  let decision = null;
  let decisionKey = null;

  items.forEach((field) => {
    if (field.type === "decision") {
      decisionKey = field.key;
      const source = evaluations[field.eval];
      const auto = source
        ? computeDecision(schema, source.percent, values[field.test])
        : null;
      calculated[field.key] = auto;

      const m = manual(field.key);
      decision = m !== null ? m : auto;
      if (m !== null) overridden[field.key] = true;
    }
  });

  return { evaluations, actions, decision, decisionKey, calculated, overridden };
};

export default computeResult;
