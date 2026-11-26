import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { App, Button, Dropdown, Rate, Segmented, Select, Table, Typography } from "antd";
import dayjs from "dayjs";
import { Download, Eye, EyeOff, MoreVertical } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { downloadSheet } from "@/lib/excel";
import { textDir } from "@/lib/format";
import { errorText } from "@/lib/http";
import SearchBox from "./SearchBox";
import { useFeedback, useToggleFeedback } from "./api";
import { useUrlState } from "./useUrlState";

const isHidden = (f) => String(f.hidden) === "1";
const DEFAULTS = { q: "", show: "all", rate: "", page: 1, limit: 20 };

export default function FeedbackPage() {
  const { message, modal } = App.useApp();
  const [state, update] = useUrlState(DEFAULTS);
  const { data: feedback = [], isLoading, error } = useFeedback();
  const toggle = useToggleFeedback();
  const [exporting, setExporting] = useState(false);

  const visible = useMemo(() => {
    const q = state.q.trim().toLowerCase();
    return feedback
      .filter((f) => state.show === "all" || (state.show === "hidden" ? isHidden(f) : !isHidden(f)))
      .filter((f) => !state.rate || String(parseInt(f.rate, 10)) === state.rate)
      .filter(
        (f) =>
          !q ||
          `${f.feedback_text || ""} ${f.student_data?.name || ""} ${f.student_id || ""}`.toLowerCase().includes(q)
      )
      .sort((a, b) => Number(b.feedback_id) - Number(a.feedback_id));
  }, [feedback, state.q, state.show, state.rate]);

  const average = useMemo(() => {
    const rated = feedback.map((f) => Number(f.rate)).filter((n) => n > 0);
    return rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : 0;
  }, [feedback]);

  const filtersActive = !!(state.q || state.show !== "all" || state.rate);

  const confirmToggle = (f) => {
    const hidden = isHidden(f);
    modal.confirm({
      title: hidden ? "Show this feedback in the app?" : "Hide this feedback from the app?",
      content: (
        <p dir={textDir(f.feedback_text)} className="mt-2 rounded-lg bg-surface px-3 py-2 text-sm text-ink">
          {f.feedback_text}
        </p>
      ),
      okText: hidden ? "Show it" : "Hide it",
      onOk: async () => {
        try {
          const res = await toggle.mutateAsync(f.feedback_id);
          message.success(res?.message || (hidden ? "Feedback shown" : "Feedback hidden"));
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });
  };

  const onExport = async () => {
    if (!visible.length) return message.warning("Nothing to export.");
    setExporting(true);
    try {
      await downloadSheet({
        fileName: `Feedback_${dayjs().format("YYYY-MM-DD")}.xlsx`,
        sheetName: "Feedback",
        columns: [
          { header: "ID", key: "id", width: 10 },
          { header: "Feedback", key: "text", width: 60 },
          { header: "Rating", key: "rate", width: 10 },
          { header: "Student", key: "student", width: 28 },
          { header: "In the app", key: "status", width: 14 },
        ],
        rows: visible.map((f) => ({
          id: f.feedback_id,
          text: f.feedback_text,
          rate: f.rate,
          student: f.student_data?.name || "N/A",
          status: isHidden(f) ? "Hidden" : "Shown",
        })),
        highlight: (r) => r.status === "Hidden",
      });
      message.success(`Excel downloaded with ${visible.length} feedback`);
    } catch (err) {
      message.error(errorText(err) || "The Excel file couldn't be created.");
    } finally {
      setExporting(false);
    }
  };

  const columns = [
    {
      title: "Student",
      key: "student",
      render: (_, f) =>
        f.student_data?.student_id ? (
          <Link to={`/students/${f.student_data.student_id}`} className="block min-w-36 hover:text-teal-900">
            <div className="font-semibold text-ink" dir="auto">
              {f.student_data.name}
            </div>
            <div className="text-xs text-muted">#{f.student_data.student_id}</div>
          </Link>
        ) : (
          <span className="text-muted">Deleted student</span>
        ),
    },
    {
      title: "Feedback",
      dataIndex: "feedback_text",
      render: (v) => (
        <Typography.Paragraph
          dir={textDir(v)}
          className="!mb-0 min-w-60 max-w-xl whitespace-pre-wrap text-sm text-ink"
          ellipsis={{ rows: 3, expandable: true, symbol: "more" }}
        >
          {v || "-"}
        </Typography.Paragraph>
      ),
    },
    {
      title: "Rating",
      dataIndex: "rate",
      width: 150,
      render: (v) =>
        Number(v) > 0 ? (
          <Rate disabled allowHalf value={Number(v)} className="!text-sm whitespace-nowrap" />
        ) : (
          <span className="text-muted">{v || "-"}</span>
        ),
    },
    {
      title: "In the app",
      key: "hidden",
      width: 120,
      // The old table had an ID column; it sits under the status here.
      render: (_, f) => (
        <div className="flex flex-col items-start gap-1">
          {isHidden(f) ? <Pill tone="slate">Hidden</Pill> : <Pill tone="green">Shown</Pill>}
          <span className="text-xs text-muted">#{f.feedback_id}</span>
        </div>
      ),
    },
    {
      title: "",
      key: "actions",
      width: 60,
      align: "right",
      render: (_, f) => (
        <Dropdown
          trigger={["click"]}
          menu={{
            items: [
              isHidden(f)
                ? { key: "toggle", label: "Show in the app", icon: <Eye size={15} /> }
                : { key: "toggle", label: "Hide from the app", icon: <EyeOff size={15} /> },
            ],
            onClick: () => confirmToggle(f),
          }}
        >
          <Button type="text" size="small" className="!h-8" icon={<MoreVertical size={16} />} aria-label="More actions" />
        </Dropdown>
      ),
    },
  ];

  const total = visible.length;
  const from = total ? (state.page - 1) * state.limit + 1 : 0;
  const to = Math.min(state.page * state.limit, total);

  return (
    <>
      <PageHeader
        title="Feedback"
        subtitle={
          feedback.length ? `${feedback.length} feedback from students · average ${average.toFixed(1)} / 5` : " "
        }
        actions={
          <Button icon={<Download size={15} />} loading={exporting} onClick={onExport} disabled={!visible.length}>
            Export to Excel
          </Button>
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Segmented
            value={state.show}
            onChange={(v) => update({ show: v })}
            options={[
              { value: "all", label: "All" },
              { value: "shown", label: "Shown" },
              { value: "hidden", label: "Hidden" },
            ]}
          />
          <SearchBox value={state.q} onSearch={(q) => update({ q })} placeholder="Search feedback or student" />
          <div className="hidden flex-1 lg:block" />
          <Select
            allowClear
            className="min-w-36 flex-1 sm:flex-none"
            placeholder="Rating: any"
            value={state.rate || undefined}
            onChange={(v) => update({ rate: v || "" })}
            options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `Rating: ${n} ★` }))}
          />
          {filtersActive && (
            <Button type="text" onClick={() => update({ q: "", show: "all", rate: "" })}>
              Clear
            </Button>
          )}
        </div>

        {error && (
          <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>
        )}

        <Table
          className="camp-table"
          rowKey="feedback_id"
          columns={columns}
          dataSource={visible}
          loading={isLoading}
          scroll={{ x: 860 }}
          locale={{ emptyText: filtersActive ? "No feedback matches these filters" : "No feedback yet" }}
          pagination={{
            current: state.page,
            pageSize: state.limit,
            total,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50, 100],
            showTotal: () => `Showing ${from}–${to} of ${total}`,
            onChange: (page, limit) => (limit !== state.limit ? update({ limit }) : update({ page })),
            className: "!px-4",
          }}
        />
      </div>
    </>
  );
}
