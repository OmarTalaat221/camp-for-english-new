import { Link } from "react-router-dom";
import { cn } from "@/lib/cn";

// The pastel one-click buttons for a teacher's daily tasks (brief 05.1 / 07).
// Each task keeps one colour everywhere so it is found by colour, not by reading.
export const ACTION_TONES = {
  attendance: "bg-act-attendance-bg text-act-attendance hover:ring-act-attendance/30",
  instructions: "bg-act-instructions-bg text-act-instructions hover:ring-act-instructions/30",
  students: "bg-act-students-bg text-act-students hover:ring-act-students/30",
  chat: "bg-act-chat-bg text-act-chat hover:ring-act-chat/30",
  neutral: "bg-slate-100 text-slate-700 hover:ring-slate-300",
};

export default function QuickAction({ tone = "neutral", icon: Icon, children, to, state, onClick, title }) {
  const className = cn(
    "inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg px-2 text-[12px] font-semibold ring-1 ring-transparent transition",
    ACTION_TONES[tone]
  );
  const content = (
    <>
      {Icon && <Icon size={13} strokeWidth={2.2} />}
      {children}
    </>
  );
  if (to) {
    return (
      <Link to={to} state={state} className={className} title={title}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={className} title={title}>
      {content}
    </button>
  );
}
