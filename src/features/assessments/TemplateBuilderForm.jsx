import React from "react";
import {
  Input,
  Radio,
  Button,
  Popconfirm,
  Checkbox,
  InputNumber,
  Tag,
  Select,
  Dropdown,
  Tooltip,
  Collapse,
} from "antd";
import { QuestionCircleOutlined } from "@ant-design/icons";
import { computeResult, computeSessionReport } from "./scoring";
import SessionGrid from "./SessionGrid";
import SessionSummary from "./SessionSummary";

const { TextArea } = Input;

// The editable half of the drawer, rendered from the same schema the document
// renders from - so a change shows up in both at once and the two can never
// drift apart.
//
// This pane is a FORM, and it looks like one: every editable thing is a real
// bordered input with a small grey caption saying what it is. An earlier
// version styled the headings as plain text to echo the printed page, and
// nobody could tell they could be typed over. The printed page is what the
// preview on the right is for; this side's job is to be obviously editable.
//
// Editing a title or a description changes the schema, not the answers. The
// edited schema is saved on the report, so one report can carry its own
// wording and extra fields without touching the template or anybody else's.

// A field the teacher added themselves. Only these can be deleted, so a
// mis-click can never drop one of the school's own fields off the form.
const CUSTOM = "custom";

// A new field takes the shape of the section it lands in unless the teacher
// picks otherwise: a short one-line field among the header's
// name/level/group, a long answer among the Assessment Details. Adding a long
// answer to the header printed it as a numbered paragraph in the middle of the
// bulleted header, which is not what that part of the form looks like.
const dominantType = (section) => {
  const fields = section.fields || [];
  if (!fields.length) return "text";

  // Whatever the section is mostly made of. On a Targets checklist that is
  // tick boxes, on Assessment Details it is long answers, in the header it is
  // short ones.
  const counts = {};
  fields.forEach((f) => {
    counts[f.type] = (counts[f.type] || 0) + 1;
  });

  const best = Object.keys(counts).reduce(
    (a, type) => (counts[type] > counts[a] ? type : a),
    Object.keys(counts)[0]
  );

  // Never seed a second Final Result: `computed` follows from the category
  // scores, so a field added to that section starts as a plain one instead.
  return best === "computed" ? "text" : best;
};

// What a field can be. Every form can use every one of these - a Targets
// checklist may want a written note among its tick boxes just as the SS
// Profile may want a tick box among its written answers.
//
// `computed` is left out on purpose: that is the Final Result, which follows
// from the category scores and is never added by hand.
const FIELD_TYPES = [
  { value: "check", label: "Tick box" },
  { value: "text", label: "Short answer" },
  { value: "textarea", label: "Long answer" },
  { value: "radio", label: "Choice" },
];

const newCustomField = (section, sectionKey, type) => {
  const field = {
    key: `${CUSTOM}_${sectionKey}_${Date.now()}`,
    label: "",
    type: type || dominantType(section),
    hint: "",
    custom: true,
  };
  // A choice with no options is an empty row on the page, so it starts with
  // two to edit rather than none to puzzle over.
  if (field.type === "radio") field.options = ["Option 1", "Option 2"];
  return field;
};

const CAPTION = {
  fontSize: 11,
  textTransform: "uppercase",
  letterSpacing: 0.5,
  opacity: 0.5,
  marginBottom: 4,
  display: "block",
};

// A caption with its explanation on the question mark beside it. Every control
// here gets one: the teacher meets them all at once and none of them is
// self-evident.
const Caption = ({ children, help }) => (
  <span style={{ ...CAPTION, display: "flex", alignItems: "center", gap: 5 }}>
    {children}
    {help ? (
      <Tooltip title={help}>
        <QuestionCircleOutlined style={{ cursor: "help", opacity: 0.8 }} />
      </Tooltip>
    ) : null}
  </span>
);

const HELP = {
  sectionHeading:
    "The heading printed above this group on the page. Type over it to rename it.",
  title: "The heading printed for this item on the page.",
  description:
    "The italic line printed under the heading, telling the teacher what to write. Leave it empty to print nothing.",
  type:
    "What this item is: a tick box, a one-line answer, a longer written answer, or a set of choices to pick one from.",
  choices:
    "The options this item offers. Add or reword as many as you need - at least one must remain.",
  score:
    "This group's mark. The number on the right is what it is out of, and you can change it - a group can be out of 5 or out of 20.",
  answer: "What gets printed on the page for this item.",
  computed:
    "Worked out from the group marks above - it is not typed in. The pass bands come from the template.",
  addField: "Add another item to this group. You choose what kind.",
  addSection:
    "Add a whole new group, like Pronunciation or Vocab: its own heading, its own mark, and its own items.",
  toggleScore:
    "Whether this group carries a mark that counts towards the Final Result. Without one it is just a list.",
  removeSection: "Removes this group and everything in it from this report.",
  removeField: "Removes this item and whatever was entered for it.",
  evaluation:
    "Worked out from the sessions above. Each criterion contributes its share: attendance 50%, dictation 20%, and homework, participation and video 10% each. Behaviour is recorded but does not count.",
  action:
    "Follows the evaluation beside it - under 60% is a Warning, under 80% is a Plan, above that is On Track.",
  decision:
    "The last evaluation and the test mark together. If the two fall in different bands it says Check Manually rather than guess.",
  percent: "Enter the mark as a percentage, from 0 to 100.",
};

const AssessmentForm = ({
  schema,
  values = {},
  onChange,
  onSchemaChange,
  onFocusField,
  disabled = false,
}) => {
  if (!schema) return null;

  const setField = (key, value) => {
    onChange({ ...values, [key]: value });
  };

  // Schema edits all go through here so the caller only ever receives a whole
  // new schema object and never has to merge anything itself.
  const updateSchema = (sectionIndex, mutate) => {
    const next = JSON.parse(JSON.stringify(schema));
    mutate(next.sections[sectionIndex], next);
    onSchemaChange(next);
  };

  // Adding or removing a whole section works on the schema itself rather than
  // on one section, so it takes its own helper.
  const updateSections = (mutate) => {
    const next = JSON.parse(JSON.stringify(schema));
    mutate(next);
    onSchemaChange(next);
  };

  // A new section is a category of its own: a heading, its own mark, and one
  // field to start it off - the same shape as Pronunciation or Vocab. It is
  // scored by default because a category that counts towards the Final Result
  // is what this button is for; the score can be dropped again below.
  const addSection = () =>
    updateSections((next) => {
      const key = `${CUSTOM}_section_${Date.now()}`;
      next.sections = next.sections || [];

      // Before the Final Result if there is one, so the result stays last.
      const resultIndex = next.sections.findIndex((sec) =>
        (sec.fields || []).some((f) => f.type === "computed")
      );

      const section = {
        key,
        title: "",
        type: "targets",
        custom: true,
        score: { key: `score_${key}`, label: "Score", max: 10 },
        fields: [
          {
            key: `${CUSTOM}_${key}_${Date.now()}`,
            label: "",
            type: "check",
            custom: true,
          },
        ],
      };

      if (resultIndex === -1) next.sections.push(section);
      else next.sections.splice(resultIndex, 0, section);
    });

  const removeSection = (sectionIndex) => {
    const section = schema.sections[sectionIndex];

    updateSections((next) => {
      next.sections.splice(sectionIndex, 1);
    });

    // Clear everything the section held - its answers and its score - so a
    // removed category leaves nothing behind in the saved report.
    const nextValues = { ...values };
    (section.fields || []).forEach((f) => delete nextValues[f.key]);
    if (section.score) delete nextValues[section.score.key];
    onChange(nextValues);
  };

  // Whether a category counts towards the Final Result. A section with no
  // score is a plain list - notes, or targets nobody marks.
  const toggleSectionScore = (sectionIndex) => {
    const section = schema.sections[sectionIndex];

    updateSections((next) => {
      const s = next.sections[sectionIndex];
      if (s.score) {
        delete s.score;
      } else {
        s.score = {
          key: `score_${s.key || sectionIndex}`,
          label: "Score",
          max: schema.scoring?.max || 10,
        };
      }
    });

    if (section.score) {
      const nextValues = { ...values };
      delete nextValues[section.score.key];
      onChange(nextValues);
    }
  };

  const setFieldProp = (sectionIndex, fieldIndex, prop, value) =>
    updateSchema(sectionIndex, (section) => {
      section.fields[fieldIndex][prop] = value;
    });

  const addField = (sectionIndex, type) =>
    updateSchema(sectionIndex, (section) => {
      section.fields.push(
        newCustomField(section, section.key || sectionIndex, type)
      );
    });

  // Changing a field's type. Switching away from a choice drops its options,
  // and switching to one seeds a pair, so a field is never left as a choice
  // with nothing to choose between.
  const setFieldType = (sectionIndex, fieldIndex, type) =>
    updateSchema(sectionIndex, (section) => {
      const field = section.fields[fieldIndex];
      field.type = type;
      if (type === "radio") {
        if (!field.options || !field.options.length) {
          field.options = ["Option 1", "Option 2"];
        }
      } else {
        delete field.options;
      }
    });

  const setOption = (sectionIndex, fieldIndex, optionIndex, value) =>
    updateSchema(sectionIndex, (section) => {
      section.fields[fieldIndex].options[optionIndex] = value;
    });

  const addOption = (sectionIndex, fieldIndex) =>
    updateSchema(sectionIndex, (section) => {
      const field = section.fields[fieldIndex];
      field.options = [
        ...(field.options || []),
        `Option ${(field.options || []).length + 1}`,
      ];
    });

  const removeOption = (sectionIndex, fieldIndex, optionIndex) => {
    const field = schema.sections[sectionIndex].fields[fieldIndex];
    const removed = (field.options || [])[optionIndex];

    updateSchema(sectionIndex, (section) => {
      section.fields[fieldIndex].options.splice(optionIndex, 1);
    });

    // If the answer was the option just removed, clear it rather than leave
    // the report holding a choice that is no longer on the form.
    if (values[field.key] === removed) {
      const nextValues = { ...values };
      delete nextValues[field.key];
      onChange(nextValues);
    }
  };

  const removeField = (sectionIndex, fieldIndex) => {
    const removed = schema.sections[sectionIndex].fields[fieldIndex];
    updateSchema(sectionIndex, (section) => {
      section.fields.splice(fieldIndex, 1);
    });
    // Drop the answer too, so a removed field leaves nothing behind in the
    // saved data.
    if (removed?.key) {
      const nextValues = { ...values };
      delete nextValues[removed.key];
      onChange(nextValues);
    }
  };

  const setSectionMax = (sectionIndex, value) => {
    const max = Number(value) || 1;
    const section = schema.sections[sectionIndex];

    updateSchema(sectionIndex, (s) => {
      s.score.max = max;
    });

    // A score already entered above the new mark would make the category read
    // as more than 100%, so it is pulled down to the new ceiling.
    const current = values[section.score.key];
    if (current !== undefined && current !== null && current > max) {
      setField(section.score.key, max);
    }
  };

  const setSectionTitle = (sectionIndex, value) =>
    updateSchema(sectionIndex, (section) => {
      section.title = value;
    });

  // The Final Result follows the category scores, so it is worked out here and
  // read by the computed field rather than stored as an answer.
  const result = computeResult(schema, values);
  const session = computeSessionReport(schema, values);

  return (
    <div>
      <Collapse
        defaultActiveKey={["guide"]}
        style={{ marginBottom: 18 }}
        items={[
          {
            key: "guide",
            label: "How this report works",
            children: (
              <div style={{ fontSize: 13, lineHeight: 1.7 }}>
                <p style={{ marginBottom: 10 }}>
                  The page on the right is the report itself - exactly what
                  the PDF will contain. Everything on this side fills it in or
                  changes it.
                </p>
                <ul style={{ paddingLeft: 18, marginBottom: 10 }}>
                  <li>
                    <strong>To fill it in</strong> - type into the{" "}
                    <em>Answer</em> boxes, tick what the student achieved, and
                    give each group its mark.
                  </li>
                  <li>
                    <strong>To change the wording</strong> - type over any{" "}
                    <em>Title</em> or <em>Description</em>. They are the
                    headings printed on the page.
                  </li>
                  <li>
                    <strong>To add something</strong> - use{" "}
                    <em>+ Add a field</em> for one more item, or{" "}
                    <em>+ Add a section</em> for a whole new group with its own
                    mark.
                  </li>
                  <li>
                    <strong>Not sure what a box does?</strong> - hover the{" "}
                    <QuestionCircleOutlined /> beside its label.
                  </li>
                </ul>
                <p style={{ margin: 0, opacity: 0.75 }}>
                  Anything you change here applies to <strong>this report
                  only</strong>. The template and other students' reports are
                  not affected.
                </p>
              </div>
            ),
          },
        ]}
      />

      {(schema.sections || []).map((section, sectionIndex) => {
        // The first section of the SS Profile prints no heading, so there is
        // nothing on screen to tell one section from the next. This caption is
        // editor-only - it never reaches the document - and it is what the Add
        // button is named after, so it is always clear where a field lands.
        // A section the teacher just added has no title yet, and its
        // generated key is not something to show them, so it reads as "New
        // section" until they name it.
        const sectionLabel =
          section.title ||
          (section.custom
            ? "New section"
            : section.key
            ? section.key.charAt(0).toUpperCase() + section.key.slice(1)
            : `Section ${sectionIndex + 1}`);

        const sectionMax =
          section.score?.max || schema.scoring?.max || 10;

        const hasComputed = (section.fields || []).some(
          (f) => f.type === "computed"
        );

        return (
          <div
            key={section.key || sectionIndex}
            style={{
              marginBottom: 28,
              border: "1px solid #e8e8e8",
              borderRadius: 10,
              padding: 18,
              background: "#fff",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
                marginBottom: 14,
              }}
            >
              <span
                style={{
                  fontSize: 11,
                  textTransform: "uppercase",
                  letterSpacing: 0.8,
                  opacity: 0.45,
                  fontWeight: 600,
                }}
              >
                {sectionLabel}
              </span>

              {/* The Final Result is not a category - it has no mark of its
                  own and must not be deleted, so it carries no controls. */}
              {hasComputed ? null : (
                <div style={{ display: "flex", gap: 6 }}>
                  {/* A grid and a summary are the school's fixed layout and
                      their marks are worked out, so a category score on top of
                      them would mean nothing. */}
                  {section.type === "grid" || section.type === "summary" ? null : (
                    <Tooltip title={HELP.toggleScore}>
                      <Button
                        size="small"
                        type="text"
                        disabled={disabled}
                        onClick={() => toggleSectionScore(sectionIndex)}
                      >
                        {section.score ? "Remove score" : "Add score"}
                      </Button>
                    </Tooltip>
                  )}
                  <Popconfirm
                    title="Remove this whole section and everything in it?"
                    okText="Remove"
                    okButtonProps={{ danger: true }}
                    onConfirm={() => removeSection(sectionIndex)}
                  >
                    <Tooltip title={HELP.removeSection}>
                      <Button size="small" type="text" danger disabled={disabled}>
                        Remove section
                      </Button>
                    </Tooltip>
                  </Popconfirm>
                </div>
              )}
            </div>

            {section.title !== undefined ? (
              <div style={{ marginBottom: 22 }}>
                <Caption help={HELP.sectionHeading}>Section heading</Caption>
                <Input
                  value={section.title}
                  disabled={disabled}
                  onChange={(e) => setSectionTitle(sectionIndex, e.target.value)}
                  placeholder="Section heading"
                  style={{ fontWeight: 600 }}
                />
              </div>
            ) : null}

            {section.type === "grid" ? (
              <SessionGrid
                section={section}
                schema={schema}
                values={values}
                onChange={onChange}
                onFocusField={onFocusField}
                disabled={disabled}
              />
            ) : null}

            {/* The Evaluation block under the grid. Two things in it are typed
                in - the test mark and the teacher's own decision - and the
                rest is worked out from the sessions. Without this the section
                showed only its heading, so neither could be filled and the
                printed page kept them blank. */}
            {section.type === "summary" ? (
              <SessionSummary
                section={section}
                schema={schema}
                session={session}
                values={values}
                onChange={onChange}
                onFocusField={onFocusField}
                disabled={disabled}
              />
            ) : null}

            {section.score ? (
              <div
                data-form-field-key={section.score.key}
                onFocus={() => onFocusField && onFocusField(section.score.key)}
                style={{
                  marginBottom: 18,
                  padding: "10px 12px",
                  background: "#f6ffed",
                  border: "1px solid #d9f7be",
                  borderRadius: 8,
                }}
              >
                <Caption help={HELP.score}>{section.score.label || "Score"}</Caption>
                <div
                  data-answer="1"
                  style={{ display: "flex", gap: 8, alignItems: "center" }}
                >
                  <InputNumber
                    min={0}
                    max={sectionMax}
                    value={
                      values[section.score.key] === undefined
                        ? null
                        : values[section.score.key]
                    }
                    disabled={disabled}
                    onChange={(v) => setField(section.score.key, v)}
                    style={{ width: 110 }}
                    placeholder="Score"
                  />
                  <span style={{ opacity: 0.6 }}>out of</span>
                  {/* The mark a category is out of is the school's to set, and
                      it is not the same for every category - Commitment may be
                      worth less than Grammar. Changing it rescales what the
                      Final Result is a percentage of. */}
                  <InputNumber
                    min={1}
                    value={sectionMax}
                    disabled={disabled}
                    onChange={(v) => setSectionMax(sectionIndex, v)}
                    style={{ width: 90 }}
                  />
                </div>
              </div>
            ) : null}

            {(section.type === "grid" ? [] : section.fields || []).map((field, fieldIndex) => (
              <div
                key={field.key}
                data-form-field-key={field.key}
                onFocus={() => onFocusField && onFocusField(field.key)}
                style={{
                  marginBottom: 20,
                  paddingBottom: 20,
                  borderBottom: "1px solid #f5f5f5",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    gap: 10,
                    alignItems: "flex-end",
                    marginBottom: 12,
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <Caption help={HELP.title}>Title</Caption>
                    <Input
                      value={field.label}
                      disabled={disabled}
                      onChange={(e) =>
                        setFieldProp(
                          sectionIndex,
                          fieldIndex,
                          "label",
                          e.target.value
                        )
                      }
                      placeholder="e.g. Concerns"
                      style={{ fontWeight: 600 }}
                    />
                  </div>

                  {field.custom ? (
                    <div style={{ width: 150 }}>
                      <Caption help={HELP.type}>Type</Caption>
                      <Select
                        value={field.type}
                        disabled={disabled}
                        onChange={(v) =>
                          setFieldType(sectionIndex, fieldIndex, v)
                        }
                        options={FIELD_TYPES}
                        style={{ width: "100%" }}
                      />
                    </div>
                  ) : null}

                  {/* Every field can be removed, the template's own included.
                      The report keeps its own copy of the layout, so dropping
                      one here only changes this report - the template and
                      every other student's reports are untouched. */}
                  <Popconfirm
                    title="Remove this field and its answer?"
                    okText="Remove"
                    okButtonProps={{ danger: true }}
                    onConfirm={() => removeField(sectionIndex, fieldIndex)}
                  >
                    <Tooltip title={HELP.removeField}>
                      <Button danger>Remove</Button>
                    </Tooltip>
                  </Popconfirm>
                </div>

                {/* Only the long-answer fields print a prompt under the
                    heading in the document, so only they carry one here. */}
                {field.type === "textarea" ? (
                  <div style={{ marginBottom: 12 }}>
                    <Caption help={HELP.description}>Description</Caption>
                    <TextArea
                      value={field.hint || ""}
                      disabled={disabled}
                      onChange={(e) =>
                        setFieldProp(
                          sectionIndex,
                          fieldIndex,
                          "hint",
                          e.target.value
                        )
                      }
                      placeholder="The italic line printed under the title (optional)"
                      autoSize={{ minRows: 1, maxRows: 4 }}
                      style={{ fontStyle: "italic" }}
                    />
                  </div>
                ) : null}

                {/* The choices themselves. Only editable on a field the
                    teacher added - the template's own Status keeps the three
                    results the school grades against. */}
                {field.type === "radio" && field.custom ? (
                  <div style={{ marginBottom: 12 }}>
                    <Caption help={HELP.choices}>Choices</Caption>
                    {(field.options || []).map((option, optionIndex) => (
                      <div
                        key={optionIndex}
                        style={{ display: "flex", gap: 8, marginBottom: 6 }}
                      >
                        <Input
                          value={option}
                          disabled={disabled}
                          onChange={(e) =>
                            setOption(
                              sectionIndex,
                              fieldIndex,
                              optionIndex,
                              e.target.value
                            )
                          }
                          placeholder={`Choice ${optionIndex + 1}`}
                        />
                        <Button
                          danger
                          type="text"
                          disabled={disabled || (field.options || []).length <= 1}
                          onClick={() =>
                            removeOption(sectionIndex, fieldIndex, optionIndex)
                          }
                        >
                          Remove
                        </Button>
                      </div>
                    ))}
                    <Button
                      type="dashed"
                      size="small"
                      block
                      disabled={disabled}
                      onClick={() => addOption(sectionIndex, fieldIndex)}
                    >
                      + Add a choice
                    </Button>
                  </div>
                ) : null}

                <div data-answer="1">
                  <Caption
                    help={
                      field.type === "computed"
                        ? HELP.computed
                        : field.type === "eval"
                        ? HELP.evaluation
                        : field.type === "action"
                        ? HELP.action
                        : field.type === "decision"
                        ? HELP.decision
                        : field.type === "percent"
                        ? HELP.percent
                        : HELP.answer
                    }
                  >
                    {field.type === "radio"
                      ? "Choice"
                      : field.type === "check"
                      ? "Achieved"
                      : field.type === "computed"
                      ? "Final Result"
                      : field.type === "eval" ||
                        field.type === "action" ||
                        field.type === "decision"
                      ? "Worked out below"
                      : "Answer"}
                  </Caption>
                  {field.type === "eval" ? (
                    // Worked out from the grid above, never typed.
                    session?.evaluations?.[field.key] ? (
                      <Tag color="blue" style={{ fontSize: 14 }}>
                        {session.evaluations[field.key].percent}%
                      </Tag>
                    ) : (
                      <span style={{ opacity: 0.5, fontSize: 12 }}>
                        Mark the first {field.upto} session
                        {field.upto === 1 ? "" : "s"} above
                      </span>
                    )
                  ) : field.type === "action" ? (
                    session?.actions?.[field.key] ? (
                      <Tag
                        color={
                          session.actions[field.key] === "On Track"
                            ? "green"
                            : session.actions[field.key] === "Plan"
                            ? "orange"
                            : "red"
                        }
                      >
                        {session.actions[field.key]}
                      </Tag>
                    ) : (
                      <span style={{ opacity: 0.5, fontSize: 12 }}>-</span>
                    )
                  ) : field.type === "decision" ? (
                    session?.decision ? (
                      <Tag
                        color={
                          session.decision === "Pass"
                            ? "green"
                            : session.decision === "Fail"
                            ? "red"
                            : session.decision === "Pass + Concerns"
                            ? "orange"
                            : "default"
                        }
                        style={{ fontSize: 14 }}
                      >
                        {session.decision}
                      </Tag>
                    ) : (
                      <span style={{ opacity: 0.5, fontSize: 12 }}>
                        Needs the sessions above and a test mark
                      </span>
                    )
                  ) : field.type === "percent" ? (
                    <InputNumber
                      min={0}
                      max={100}
                      value={
                        values[field.key] === undefined ||
                        values[field.key] === ""
                          ? null
                          : values[field.key]
                      }
                      disabled={disabled}
                      onChange={(v) => setField(field.key, v)}
                      addonAfter="%"
                      style={{ width: 140 }}
                    />
                  ) : field.type === "check" ? (
                    <Checkbox
                      checked={!!values[field.key]}
                      disabled={disabled}
                      onChange={(e) => setField(field.key, e.target.checked)}
                    >
                      Achieved
                    </Checkbox>
                  ) : field.type === "computed" ? (
                    // Read-only: this is the Final Result, and it follows the
                    // category scores rather than being typed in.
                    result ? (
                      <div>
                        <Tag
                          color={
                            result.result === "Pass"
                              ? "green"
                              : result.result === "Repeat"
                              ? "red"
                              : "orange"
                          }
                        >
                          {result.result}
                        </Tag>
                        <span style={{ opacity: 0.6, fontSize: 12 }}>
                          {result.earned} / {result.available} ({result.percent}%)
                        </span>
                      </div>
                    ) : (
                      <span style={{ opacity: 0.5, fontSize: 12 }}>
                        Score the categories above to work this out
                      </span>
                    )
                  ) : field.type === "radio" ? (
                    <Radio.Group
                      value={values[field.key]}
                      disabled={disabled}
                      onChange={(e) => setField(field.key, e.target.value)}
                    >
                      {(field.options || []).map((option) => (
                        <Radio key={option} value={option}>
                          {option}
                        </Radio>
                      ))}
                    </Radio.Group>
                  ) : field.type === "textarea" ? (
                    <TextArea
                      rows={5}
                      value={values[field.key] || ""}
                      disabled={disabled}
                      onChange={(e) => setField(field.key, e.target.value)}
                    />
                  ) : (
                    <Input
                      value={values[field.key] || ""}
                      disabled={disabled}
                      onChange={(e) => setField(field.key, e.target.value)}
                    />
                  )}
                </div>
              </div>
            ))}

            {/* A grid and a summary are fixed layouts taken from the
                school's sheet, so neither takes added fields. Named after its
                section otherwise: with more than one section on screen an
                unlabelled "+ Add a field" gave no clue which one it would land
                in, and it landed in the wrong one. */}
            {section.type === "grid" || section.type === "summary" ? null : (
              <Dropdown
                disabled={disabled}
                menu={{
                  items: FIELD_TYPES.map((t) => ({
                    key: t.value,
                    label: t.label,
                  })),
                  onClick: ({ key }) => addField(sectionIndex, key),
                }}
                trigger={["click"]}
              >
                <Tooltip title={HELP.addField}>
                  <Button type="dashed" block disabled={disabled}>
                    + Add a field to {sectionLabel}
                  </Button>
                </Tooltip>
              </Dropdown>
            )}
          </div>
        );
      })}

      {/* A whole new category, like Pronunciation or Vocab: its own heading,
          its own mark, and its own targets underneath. */}
      <Tooltip title={HELP.addSection}>
        <Button
          type="dashed"
          block
          size="large"
          disabled={disabled}
          onClick={addSection}
          style={{ marginBottom: 8 }}
        >
          + Add a section
        </Button>
      </Tooltip>
    </div>
  );
};

export default AssessmentForm;
