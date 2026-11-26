import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Button, Dropdown, Input, Select, Table, Tooltip } from "antd";
import { Layers, ListChecks, MoreVertical, Plus, Search } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { dateShort, time12 } from "@/lib/format";
import { errorText } from "@/lib/http";
import { useForms } from "./api";
import { AssignLevelModal, FormDetailsDrawer, FormLevelsModal, responsesPath } from "./FormModals";

export default function FormsListPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const search = params.get("q") || "";
  const levelFilter = params.get("level") || "";
  const [dialog, setDialog] = useState({ type: null, form: null });
  const open = (type, form) => setDialog({ type, form });
  const close = () => setDialog({ type: null, form: null });

  const { data: forms = [], isLoading, error } = useForms();

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  // Only levels some form is linked to are worth filtering by.
  const levelOptions = useMemo(() => {
    const map = new Map();
    forms.forEach((f) => f.levels.forEach((l) => map.set(String(l.level_id), l.level_name)));
    return [...map].map(([value, label]) => ({ value, label: `Level: ${label}` })).sort((a, b) => a.label.localeCompare(b.label));
  }, [forms]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return forms
      .filter((f) => !q || `${f.form_id} ${f.form_name || ""}`.toLowerCase().includes(q))
      .filter((f) => !levelFilter || f.levels.some((l) => String(l.level_id) === levelFilter))
      .sort((a, b) => Number(b.form_id) - Number(a.form_id));
  }, [forms, search, levelFilter]);

  // A form opened from the table, kept fresh after a level is linked.
  const current = dialog.form ? forms.find((f) => f.form_id === dialog.form.form_id) || dialog.form : null;
  const filtersActive = !!(search || levelFilter);

  const columns = [
    {
      title: "Form",
      key: "form",
      render: (_, f) => (
        <div className="min-w-48">
          <button
            type="button"
            onClick={() => open("details", f)}
            className="text-left font-semibold text-ink hover:text-teal-900"
            dir="auto"
          >
            {f.form_name}
          </button>
          <div className="mt-0.5 text-xs text-muted">#{f.form_id}</div>
        </div>
      ),
    },
    {
      title: "Levels & responses",
      key: "levels",
      render: (_, f) =>
        f.levels.length ? (
          <div className="flex max-w-md flex-wrap gap-1.5">
            {f.levels.map((l) => (
              <Tooltip key={l.level_id} title="See who answered on this level">
                <Link to={responsesPath(f.form_id, l.level_id)}>
                  <Pill tone="teal" className="hover:bg-teal-100">
                    <Layers size={11} /> {l.level_name}
                  </Pill>
                </Link>
              </Tooltip>
            ))}
          </div>
        ) : (
          <Pill tone="amber">Not linked to a level</Pill>
        ),
    },
    {
      title: "Created",
      dataIndex: "created_at",
      width: 150,
      render: (v) => {
        const [d, t] = String(v || "").split(" ");
        return (
          <div className="whitespace-nowrap">
            <div className="text-ink">{dateShort(d)}</div>
            {t && <div className="text-xs text-muted">{time12(t)}</div>}
          </div>
        );
      },
    },
    {
      title: "",
      key: "actions",
      width: 160,
      align: "right",
      render: (_, f) => (
        <div className="flex items-center justify-end gap-1.5">
          <Button size="small" icon={<ListChecks size={14} />} onClick={() => open("details", f)}>
            Questions
          </Button>
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [
                { key: "assign", label: "Link to a level" },
                { key: "levels", label: "Linked levels & responses" },
              ],
              onClick: ({ key }) => open(key, f),
            }}
          >
            <Button size="small" icon={<MoreVertical size={15} />} aria-label="More actions" />
          </Dropdown>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Forms"
        subtitle={forms.length ? `${forms.length} ${forms.length === 1 ? "form" : "forms"}` : " "}
        actions={
          <Button type="primary" icon={<Plus size={16} />} onClick={() => navigate("/forms/new")}>
            Create form
          </Button>
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Input
            allowClear
            className="w-full sm:!w-72"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search forms"
            value={search}
            onChange={(e) => setParam("q", e.target.value)}
          />
          <div className="hidden flex-1 lg:block" />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            className="min-w-44 flex-1 sm:flex-none"
            placeholder="Level: all"
            value={levelFilter || undefined}
            onChange={(v) => setParam("level", v || "")}
            options={levelOptions}
          />
          {filtersActive && (
            <Button type="text" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
              Clear
            </Button>
          )}
        </div>

        {error && (
          <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>
        )}

        <Table
          className="camp-table"
          rowKey="form_id"
          columns={columns}
          dataSource={visible}
          loading={isLoading}
          scroll={{ x: 760 }}
          locale={{ emptyText: filtersActive ? "No forms match these filters" : "No forms yet" }}
          pagination={{
            defaultPageSize: 10,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50, 100],
            showTotal: (total) => `${total} ${total === 1 ? "form" : "forms"}`,
            className: "!px-4",
          }}
        />
      </div>

      <FormDetailsDrawer form={dialog.type === "details" ? current : null} onClose={close} />
      <FormLevelsModal
        form={dialog.type === "levels" ? current : null}
        onClose={close}
        onAssign={(f) => open("assign", f)}
      />
      <AssignLevelModal form={dialog.type === "assign" ? current : null} onClose={close} />
    </>
  );
}
