import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { App, Button, Dropdown, Input, Select, Switch, Table } from "antd";
import { FileQuestion, Layers, ListChecks, Paperclip, Plus, Search, Trash2, Users } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { useTracks } from "@/features/tracks/api";
import { errorText } from "@/lib/http";
import { useDebounced } from "@/lib/useDebounced";
import {
  isLevelExamShown,
  isLevelHidden,
  levelPaths,
  useDeleteLevel,
  useLevelList,
  useSetLevelExamAttachment,
  useToggleLevel,
  useToggleLevelExam,
} from "./api";
import { AddLevelModal, LevelFormsModal } from "./LevelModals";
import { ErrorStrip, ExamAttachmentCell, ExamAttachmentModal, MenuButton } from "./shared";

export default function LevelsPage() {
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  const [params, setParams] = useSearchParams();
  const q = params.get("q") || "";
  const track = params.get("track") || "";
  const [searchText, setSearchText] = useState(q);
  const debounced = useDebounced(searchText);

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  useEffect(() => {
    if (debounced !== q) setParam("q", debounced.trim());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const { data: levels = [], isLoading, error } = useLevelList();
  const { data: tracks = [] } = useTracks();
  const toggleLevel = useToggleLevel();
  const toggleExam = useToggleLevelExam();
  const remove = useDeleteLevel();
  const attach = useSetLevelExamAttachment();

  const [dialog, setDialog] = useState({ type: null, level: null });
  const open = (type, level = null) => setDialog({ type, level });
  const close = () => setDialog({ type: null, level: null });
  const [busy, setBusy] = useState(null); // `${kind}:${level_id}` while a switch saves

  const visible = useMemo(() => {
    const needle = q.toLowerCase();
    return levels.filter(
      (l) =>
        (!track || String(l.track_id) === track) &&
        (!needle || `${l.level_name} ${l.level_id}`.toLowerCase().includes(needle))
    );
  }, [levels, q, track]);

  const filtersActive = !!(q || track);

  // Ask first, as the old screen did: a level or its exam disappears from the
  // students' app the moment it is hidden.
  const confirmSwitch = ({ kind, level, showing }) => {
    const what = kind === "level" ? "level" : "level exam";
    modal.confirm({
      title: `${showing ? "Show" : "Hide"} the ${what} for ${level.level_name}?`,
      content: showing
        ? `Students will see the ${what} in the app.`
        : `Students won't see the ${what} until it is shown again.`,
      okText: showing ? "Show" : "Hide",
      okButtonProps: { danger: !showing },
      onOk: async () => {
        setBusy(`${kind}:${level.level_id}`);
        try {
          const res = await (kind === "level" ? toggleLevel : toggleExam).mutateAsync(level.level_id);
          message.success(res?.message || "Updated");
        } catch (err) {
          message.error(errorText(err));
        } finally {
          setBusy(null);
        }
      },
    });
  };

  const confirmDelete = (level) =>
    modal.confirm({
      title: `Delete ${level.level_name}?`,
      content: "The level is removed for everyone. This can't be undone.",
      okText: "Delete level",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await remove.mutateAsync(level.level_id);
          message.success(res?.message || "Level deleted");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  const menuItems = (level) => [
    { key: "questions", label: "Exam questions", icon: <ListChecks size={15} /> },
    { key: "students", label: "Exam students", icon: <Users size={15} /> },
    { key: "forms", label: "Forms", icon: <FileQuestion size={15} /> },
    { type: "divider" },
    {
      key: "attach",
      label: level.exam_attach_link ? "Replace exam attachment" : "Add exam attachment",
      icon: <Paperclip size={15} />,
    },
    { type: "divider" },
    { key: "delete", label: "Delete level", icon: <Trash2 size={15} />, danger: true },
  ];

  const onMenu = (level, key) =>
    ({
      questions: () => navigate(levelPaths.questions(level.level_id)),
      students: () => navigate(levelPaths.students(level.level_id)),
      forms: () => open("forms", level),
      attach: () => open("attach", level),
      delete: () => confirmDelete(level),
    })[key]?.();

  const columns = [
    {
      title: "Level",
      key: "level",
      render: (_, l) => (
        <div className="min-w-48 max-w-md">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link to={levelPaths.sections(l.level_id)} className="font-semibold text-ink hover:text-teal-900">
              {l.level_name}
            </Link>
            <span className="text-xs text-muted">#{l.level_id}</span>
            {l.track_name && <Pill tone="teal">{l.track_name}</Pill>}
          </div>
          {l.level_description && (
            <p className="mt-0.5 line-clamp-2 text-xs text-muted" title={l.level_description} dir="auto">
              {l.level_description}
            </p>
          )}
        </div>
      ),
    },
    {
      title: "Shown to students",
      key: "hidden",
      width: 150,
      render: (_, l) => {
        const shown = !isLevelHidden(l);
        return (
          <div className="flex items-center gap-2 whitespace-nowrap">
            <Switch
              size="small"
              checked={shown}
              loading={busy === `level:${l.level_id}`}
              onChange={() => confirmSwitch({ kind: "level", level: l, showing: !shown })}
            />
            <span className={shown ? "text-xs text-ink" : "text-xs text-muted"}>{shown ? "Shown" : "Hidden"}</span>
          </div>
        );
      },
    },
    {
      title: "Level exam",
      key: "exam",
      width: 140,
      render: (_, l) => {
        const shown = isLevelExamShown(l);
        return (
          <div className="flex items-center gap-2 whitespace-nowrap">
            <Switch
              size="small"
              checked={shown}
              loading={busy === `exam:${l.level_id}`}
              onChange={() => confirmSwitch({ kind: "exam", level: l, showing: !shown })}
            />
            <span className={shown ? "text-xs text-ink" : "text-xs text-muted"}>{shown ? "Shown" : "Hidden"}</span>
          </div>
        );
      },
    },
    {
      title: "Exam attachment",
      key: "attachment",
      render: (_, l) => <ExamAttachmentCell link={l.exam_attach_link} type={l.exam_attach_type} />,
    },
    {
      title: "",
      key: "actions",
      align: "right",
      render: (_, l) => (
        <div className="flex items-center justify-end gap-1.5">
          <Link to={levelPaths.sections(l.level_id)}>
            <Button size="small" className="!h-8 !rounded-lg" icon={<Layers size={14} />}>
              Sections
            </Button>
          </Link>
          <Dropdown trigger={["click"]} menu={{ items: menuItems(l), onClick: ({ key }) => onMenu(l, key) }}>
            <MenuButton />
          </Dropdown>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Levels"
        subtitle={levels.length ? `${levels.length} levels` : " "}
        actions={
          <Button type="primary" icon={<Plus size={16} />} onClick={() => open("add")}>
            Add level
          </Button>
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Input
            allowClear
            className="w-full sm:!w-64"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search levels"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
          <Select
            allowClear
            className="min-w-40 flex-1 sm:flex-none"
            placeholder="Track: all"
            value={track || undefined}
            onChange={(v) => setParam("track", v ? String(v) : "")}
            options={tracks.map((t) => ({ value: String(t.id), label: `Track: ${t.name}` }))}
          />
          {filtersActive && (
            <Button
              type="text"
              onClick={() => {
                setSearchText("");
                setParams(new URLSearchParams(), { replace: true });
              }}
            >
              Clear
            </Button>
          )}
        </div>

        <ErrorStrip error={error} />

        <Table
          className="camp-table"
          rowKey="level_id"
          columns={columns}
          dataSource={visible}
          loading={isLoading}
          scroll={{ x: 900 }}
          pagination={{ defaultPageSize: 20, showSizeChanger: true, hideOnSinglePage: true, className: "!px-4" }}
          locale={{ emptyText: filtersActive ? "No levels match these filters" : "No levels yet" }}
        />
      </div>

      <AddLevelModal open={dialog.type === "add"} onClose={close} />
      <LevelFormsModal level={dialog.type === "forms" ? dialog.level : null} onClose={close} />
      <ExamAttachmentModal
        target={dialog.type === "attach" ? dialog.level : null}
        name={dialog.level?.level_name}
        currentLink={dialog.level?.exam_attach_link}
        onSave={({ file, onProgress }) => attach.mutateAsync({ levelId: dialog.level.level_id, file, onProgress })}
        onClose={close}
      />
    </>
  );
}
