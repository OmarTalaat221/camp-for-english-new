import { useEffect, useState } from "react";
import dayjs from "dayjs";
import { App, Button, Drawer, Empty, Input, Segmented, Spin } from "antd";
import { useAddNote, useStudentNotes } from "./api";
import { Pill } from "@/components/Badges";
import { dateShort, textDir } from "@/lib/format";
import { errorText } from "@/lib/http";

// One place for a student's notes, complaints and exceptions: the history on
// top, a new one underneath (brief section 05.3). Replaces the old pair of
// "Add Complain or exception" and "Show exception" buttons.
export const NOTE_TYPES = [
  { value: "note", label: "Note", tone: "blue" },
  { value: "complain", label: "Complaint", tone: "red" },
  { value: "exception", label: "Exception", tone: "amber" },
];

// The old table showed the raw Date, time included; keep the time when there is one.
const noteDate = (v) => {
  const d = dayjs(v);
  if (!v || !d.isValid()) return dateShort(v);
  return /\d{1,2}:\d{2}/.test(String(v)) ? d.format("MMM D, YYYY h:mm A") : dateShort(v);
};

const typeOf =(v) => NOTE_TYPES.find((t) => t.value === String(v || "").toLowerCase()) || { label: v || "Note", tone: "slate" };

export default function NotesDrawer({ student, onClose }) {
  const { message } = App.useApp();
  const studentId = student?.student_id;
  const { data: notes = [], isLoading, error } = useStudentNotes(studentId);
  const add = useAddNote();
  const [type, setType] = useState("note");
  const [text, setText] = useState("");

  useEffect(() => {
    setType("note");
    setText("");
  }, [studentId]);

  const submit = async () => {
    if (!text.trim()) {
      message.warning("Write the note first");
      return;
    }
    try {
      const res = await add.mutateAsync({ studentId, type, text: text.trim() });
      message.success(res?.message || "Saved");
      setText("");
    } catch (err) {
      message.error(errorText(err));
    }
  };

  const sorted = [...notes].sort((a, b) => String(b.Date || "").localeCompare(String(a.Date || "")));

  return (
    <Drawer
      open={!!student}
      onClose={onClose}
      width={460}
      title={
        <div>
          <div className="text-base font-bold text-teal-900">Notes & exceptions</div>
          <div className="text-xs font-normal text-muted">{student?.name}</div>
        </div>
      }
      styles={{ body: { display: "flex", flexDirection: "column", padding: 0 } }}
    >
      <div className="scroll-thin flex-1 overflow-y-auto px-6 py-4">
        {isLoading ? (
          <div className="grid h-40 place-items-center">
            <Spin />
          </div>
        ) : error ? (
          <p className="text-sm text-red-600">{errorText(error)}</p>
        ) : sorted.length === 0 ? (
          <Empty description="Nothing recorded for this student yet" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        ) : (
          <ol className="flex flex-col gap-3">
            {sorted.map((n) => {
              const t = typeOf(n.Type);
              return (
                <li key={n.exceptions_complains_id} className="rounded-xl border border-line bg-white p-3.5">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <Pill tone={t.tone}>{t.label}</Pill>
                    <span className="text-[11px] text-muted">{noteDate(n.Date)}</span>
                  </div>
                  <p dir={textDir(n.Text)} className="whitespace-pre-wrap text-sm leading-relaxed text-ink">
                    {n.Text}
                  </p>
                  {(n.admin_name || n.admin_id) && (
                    <p className="mt-2 text-[11px] text-muted">
                      By {n.admin_name || "admin"}
                      {n.admin_id ? ` (#${n.admin_id})` : ""} · Note #{n.exceptions_complains_id}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <div className="border-t border-line bg-surface px-6 py-4">
        <p className="mb-2 text-xs font-semibold text-muted">Add new</p>
        <Segmented block value={type} onChange={setType} options={NOTE_TYPES.map(({ value, label }) => ({ value, label }))} />
        <Input.TextArea
          className="!mt-3"
          rows={3}
          value={text}
          dir={textDir(text)}
          onChange={(e) => setText(e.target.value)}
          placeholder="What happened?"
        />
        <Button type="primary" block className="!mt-3" onClick={submit} loading={add.isPending}>
          Save {typeOf(type).label.toLowerCase()}
        </Button>
      </div>
    </Drawer>
  );
}
