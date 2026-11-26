import { useEffect, useState } from "react";
import { App, Button, Dropdown, Form, Input, Modal, Table } from "antd";
import { Eye, EyeOff, MoreVertical, Pencil } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { errorText } from "@/lib/http";
import { textDir } from "@/lib/format";
import { useAnalysisTitles, useSaveAnalysisTitle, useToggleAnalysisTitle } from "./api";

const isShown = (row) => String(row?.show) === "1";

// The old screen called this "Add", but the PHP overwrites the text of the
// one stored title, so it is an edit.
function TitleModal({ open, current, onClose }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const save = useSaveAnalysisTitle();

  useEffect(() => {
    if (open) form.setFieldsValue({ text: current || "" });
  }, [open, current, form]);

  const submit = async () => {
    let values;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    const text = values.text.trim();
    // The PHP answers "error" when the text is unchanged.
    if (text === String(current || "").trim()) {
      message.info("Nothing changed.");
      onClose();
      return;
    }
    try {
      const res = await save.mutateAsync(text);
      message.success(res?.message || "Analysis title saved");
      onClose();
    } catch (err) {
      message.error(errorText(err));
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title="Change analysis title"
      okText="Save title"
      onOk={submit}
      confirmLoading={save.isPending}
      forceRender
    >
      <Form form={form} layout="vertical" className="!mt-3">
        <Form.Item
          label="Analysis title"
          name="text"
          rules={[{ required: true, whitespace: true, message: "Write the analysis title." }]}
        >
          <Input.TextArea autoSize={{ minRows: 2, maxRows: 6 }} placeholder="What students see on their analysis" />
        </Form.Item>
      </Form>
    </Modal>
  );
}

// Old /levels/AnalysisQuestion.
export default function AnalysisTitlesPage() {
  const { message, modal } = App.useApp();
  const { data = [], isFetching, error } = useAnalysisTitles();
  const toggle = useToggleAnalysisTitle();
  const [editing, setEditing] = useState(false);
  const current = data[0]?.text || "";

  const confirmToggle = (row) => {
    const shown = isShown(row);
    modal.confirm({
      title: shown ? "Hide the analysis title?" : "Show the analysis title?",
      content: shown
        ? "Students stop seeing it in the app until you show it again."
        : "Students see it in the app again.",
      okText: shown ? "Hide" : "Show",
      okButtonProps: shown ? { danger: true } : undefined,
      onOk: async () => {
        try {
          const res = await toggle.mutateAsync(row.analysis_id);
          message.success(res?.message || (shown ? "Hidden" : "Shown"));
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });
  };

  const columns = [
    {
      title: "Title",
      key: "text",
      render: (_, row) => (
        <div className="min-w-56">
          <p className="whitespace-pre-wrap text-[13px] font-medium text-ink" dir={textDir(row.text)}>
            {row.text || <span className="text-muted">No text</span>}
          </p>
          <p className="mt-0.5 text-xs text-muted">#{row.analysis_id}</p>
        </div>
      ),
    },
    {
      title: "Status",
      key: "show",
      width: 140,
      render: (_, row) =>
        isShown(row) ? (
          <Pill tone="green">
            <Eye size={11} /> Visible
          </Pill>
        ) : (
          <Pill tone="slate">
            <EyeOff size={11} /> Hidden
          </Pill>
        ),
    },
    {
      title: "Actions",
      key: "actions",
      width: 150,
      render: (_, row) => (
        <div className="flex items-center gap-1">
          <Button size="small" icon={isShown(row) ? <EyeOff size={14} /> : <Eye size={14} />} onClick={() => confirmToggle(row)}>
            {isShown(row) ? "Hide" : "Show"}
          </Button>
          <Dropdown
            trigger={["click"]}
            menu={{ items: [{ key: "edit", label: "Change title" }], onClick: () => setEditing(true) }}
          >
            <Button type="text" size="small" className="!h-8" icon={<MoreVertical size={16} />} aria-label="More" />
          </Dropdown>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Levels", to: "/levels" }, { label: "Analysis titles" }]}
        title="Analysis titles"
        subtitle="The analysis title the student app shows while it is visible"
        actions={
          <Button type="primary" icon={<Pencil size={16} />} onClick={() => setEditing(true)}>
            Change title
          </Button>
        }
      />

      <div className="card overflow-hidden">
        {error && <div className="bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>}
        <Table
          className="camp-table"
          rowKey="analysis_id"
          columns={columns}
          dataSource={data}
          loading={isFetching}
          pagination={false}
          locale={{ emptyText: "No analysis title yet" }}
        />
      </div>

      <TitleModal open={editing} current={current} onClose={() => setEditing(false)} />
    </>
  );
}
