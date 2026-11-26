import { Link, useLocation, useParams } from "react-router-dom";
import { App, Button, Empty, Form, Input, Skeleton } from "antd";
import { GraduationCap, Mail, Phone, Send, UserRound } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { StudentAvatar } from "@/components/StudentAvatar";
import { textDir } from "@/lib/format";
import { errorText } from "@/lib/http";
import { cn } from "@/lib/cn";
import { hasReply, useReplyToTicket, useTicket } from "./api";

function Bubble({ who, text, mine }) {
  return (
    <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
      <div className="max-w-[85%] sm:max-w-[75%]">
        <p className={cn("mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted", mine && "text-right")}>
          {who}
        </p>
        <div
          dir={textDir(text)}
          className={cn(
            "whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-[15px] leading-relaxed",
            mine ? "rounded-br-md bg-brand-50 text-ink ring-1 ring-brand-100" : "rounded-bl-md bg-surface text-ink ring-1 ring-line"
          )}
        >
          {text}
        </div>
      </div>
    </div>
  );
}

function StudentCard({ ticket }) {
  const s = ticket.student_data || {};
  return (
    <div className="card p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <StudentAvatar name={s.name} id={ticket.student_id} size={44} />
        <div className="min-w-0">
          <p className="truncate font-semibold text-ink">{s.name || "Unknown student"}</p>
          <p className="text-xs text-muted">Student #{ticket.student_id ?? "-"}</p>
        </div>
      </div>
      <dl className="mt-4 space-y-2.5 text-sm">
        <div className="flex items-center gap-2">
          <Mail size={15} className="shrink-0 text-muted" />
          <dt className="sr-only">Email</dt>
          <dd className="min-w-0 truncate">
            {s.email ? (
              <a href={`mailto:${s.email}`} className="text-ink hover:text-brand-600">
                {s.email}
              </a>
            ) : (
              <span className="text-muted">No email</span>
            )}
          </dd>
        </div>
        <div className="flex items-center gap-2">
          <Phone size={15} className="shrink-0 text-muted" />
          <dt className="sr-only">Phone</dt>
          <dd>
            {s.phone ? (
              <a href={`tel:${s.phone}`} className="text-ink hover:text-brand-600">
                {s.phone}
              </a>
            ) : (
              <span className="text-muted">No phone</span>
            )}
          </dd>
        </div>
        <div className="flex items-center gap-2">
          <GraduationCap size={15} className="shrink-0 text-muted" />
          <dt className="sr-only">Level</dt>
          <dd>
            {ticket.student_level_sub ? (
              <Pill tone="teal">{ticket.student_level_sub}</Pill>
            ) : (
              <span className="text-muted">No active level</span>
            )}
          </dd>
        </div>
      </dl>
      {ticket.student_id && (
        <Link to={`/students/${ticket.student_id}`} className="mt-4 block">
          <Button block icon={<UserRound size={15} />}>
            Open student profile
          </Button>
        </Link>
      )}
    </div>
  );
}

export default function TicketDetailsPage() {
  const { ticketId } = useParams();
  const { state } = useLocation();
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const { ticket: listed, isLoading, error } = useTicket(ticketId);
  const reply = useReplyToTicket();

  // The list row passed in on click shows at once; the cached list is the
  // fresher copy once it is there.
  const passed = state?.ticket && String(state.ticket.question_id) === String(ticketId) ? state.ticket : null;
  const ticket = listed || passed;

  const crumbs = [
    { label: "Community" },
    { label: "Support tickets", to: "/tickets" },
    { label: `Ticket #${ticketId}` },
  ];

  if (!ticket) {
    return (
      <>
        <PageHeader crumbs={crumbs} title={`Ticket #${ticketId}`} back="/tickets" />
        <div className="card p-6">
          {isLoading ? (
            <Skeleton active paragraph={{ rows: 5 }} />
          ) : error ? (
            <div className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>
          ) : (
            <Empty description="This ticket doesn't exist or was removed.">
              <Link to="/tickets">
                <Button type="primary">Back to tickets</Button>
              </Link>
            </Empty>
          )}
        </div>
      </>
    );
  }

  const replied = hasReply(ticket);

  const onSend = async ({ text }) => {
    try {
      const res = await reply.mutateAsync({ ticketId: ticket.question_id, reply: text.trim() });
      message.success(res?.message || "Reply sent.");
      form.resetFields();
    } catch (err) {
      message.error(errorText(err) || "Couldn't send the reply, please try again.");
    }
  };

  return (
    <>
      <PageHeader
        crumbs={crumbs}
        back="/tickets"
        title={`Ticket #${ticket.question_id}`}
        subtitle={ticket.student_data?.name ? `From ${ticket.student_data.name}` : undefined}
        actions={replied ? <Pill tone="green">Replied</Pill> : <Pill tone="amber">Waiting for reply</Pill>}
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="card flex flex-col">
          <div className="space-y-5 p-4 sm:p-6">
            <Bubble who="Student" text={ticket.question_text} />
            {replied && <Bubble who="Reply" text={ticket.question_replay} mine />}
          </div>

          <Form form={form} layout="vertical" onFinish={onSend} className="border-t border-line p-4 sm:p-6" requiredMark={false}>
            <Form.Item
              name="text"
              label={replied ? "Replace the reply" : "Your reply"}
              extra={replied ? "A ticket holds one reply, so sending a new one replaces the one above." : undefined}
              rules={[
                {
                  validator: (_, v) =>
                    String(v || "").trim() ? Promise.resolve() : Promise.reject(new Error("Please write a reply before sending.")),
                },
              ]}
            >
              <Input.TextArea rows={5} placeholder="Write your reply to the student" />
            </Form.Item>
            <div className="flex justify-end">
              <Button type="primary" htmlType="submit" icon={<Send size={15} />} loading={reply.isPending}>
                {replied ? "Replace reply" : "Send reply"}
              </Button>
            </div>
          </Form>
        </div>

        <StudentCard ticket={ticket} />
      </div>
    </>
  );
}
