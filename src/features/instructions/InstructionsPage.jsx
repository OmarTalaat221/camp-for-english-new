import { lazy, Suspense, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { App, Button, Dropdown, Empty, Input, Segmented, Select, Skeleton } from "antd";
import { FileText, Image as ImageIcon, Megaphone, Mic, MoreVertical, Plus, Search, Type, Video } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import GroupTabs from "@/features/groups/GroupTabs";
import { groupCrumbs, useGroupContext } from "@/features/groups/useGroupContext";
import { useGroupOptions } from "@/features/groups/api";
import { dateShort } from "@/lib/format";
import { errorText } from "@/lib/http";
import { INSTRUCTION_TYPES, typeLabel, useDeleteInstruction, useGroupInstructions } from "./api";
import InstructionContent from "./InstructionContent";
// The editor (TipTap) is heavy; it loads the first time someone writes.
const InstructionComposer = lazy(() => import("./InstructionComposer"));

const ICONS = { text: Type, image: ImageIcon, video: Video, voice: Mic, file_attachment: FileText };
const TONES = { text: "orange", image: "green", video: "blue", voice: "teal", file_attachment: "amber" };

// Instructions belong to a group. Opened without one (from the sidebar),
// the screen asks which group first instead of bouncing back.
function PickGroup() {
  const navigate = useNavigate();
  const { data: groups = [], isLoading } = useGroupOptions();
  return (
    <>
      <PageHeader title="Instructions" subtitle="Tasks, notes and files sent to a group's students" />
      <div className="card mx-auto mt-6 flex max-w-lg flex-col items-center px-6 py-12 text-center">
        <div className="grid size-14 place-items-center rounded-2xl bg-act-instructions-bg text-act-instructions">
          <Megaphone size={26} />
        </div>
        <h2 className="mt-4 text-lg font-bold text-teal-900">Which group?</h2>
        <p className="mb-5 mt-1 text-sm text-muted">Pick a group to see and send its instructions.</p>
        <Select
          showSearch
          size="large"
          className="w-full"
          loading={isLoading}
          placeholder="Search for a group"
          optionFilterProp="label"
          onChange={(id) => {
            const g = groups.find((x) => String(x.group_id) === String(id));
            navigate(`/instructions?group_id=${id}`, { state: { group: g } });
          }}
          options={groups.map((g) => ({
            value: g.group_id,
            label: [g.group_name, g.branch_name, g.round_name].filter(Boolean).join(" · "),
          }))}
        />
      </div>
    </>
  );
}

// Long text is clamped on the card; the old screen showed it in full, so a
// clamped one can be opened up in place.
function TextBody({ item }) {
  const box = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const [clamped, setClamped] = useState(false);
  useLayoutEffect(() => {
    const el = box.current?.firstElementChild;
    if (el && !expanded) setClamped(el.scrollHeight > el.clientHeight + 1);
  }, [item.instruction, expanded]);
  return (
    <div ref={box}>
      <InstructionContent item={item} compact={!expanded} />
      {(clamped || expanded) && (
        <button type="button" className="mt-1 text-xs font-semibold text-brand-600 hover:underline" onClick={() => setExpanded((v) => !v)}>
          {expanded ? "Show less" : "Show all"}
        </button>
      )}
    </div>
  );
}

function InstructionCard({ item, onEdit, onDelete }) {
  const Icon = ICONS[item.instruction_type] || Type;
  const edited = item.updated_at && item.created_at && item.updated_at !== item.created_at;
  return (
    <article className="card flex flex-col overflow-hidden">
      <header className="flex items-start gap-3 px-4 pb-3 pt-4">
        <Pill tone={TONES[item.instruction_type] || "slate"}>
          <Icon size={12} /> {typeLabel(item.instruction_type)}
        </Pill>
        <div className="flex-1" />
        <Dropdown
          trigger={["click"]}
          menu={{
            items: [
              { key: "edit", label: "Edit" },
              { key: "delete", label: "Delete", danger: true },
            ],
            onClick: ({ key }) => (key === "edit" ? onEdit(item) : onDelete(item)),
          }}
        >
          <Button type="text" size="small" icon={<MoreVertical size={16} />} aria-label="More" />
        </Dropdown>
      </header>
      <div className="flex-1 px-4 pb-4">
        {item.title && (
          <h3 dir="auto" className="mb-2 text-[15px] font-bold leading-snug text-teal-900">
            {item.title}
          </h3>
        )}
        {(item.instruction_type || "text") === "text" ? <TextBody item={item} /> : <InstructionContent item={item} compact />}
      </div>
      <footer className="border-t border-line px-4 py-2.5 text-[11px] text-muted">
        {dateShort(item.created_at)}
        {edited && ` · edited ${dateShort(item.updated_at)}`}
      </footer>
    </article>
  );
}

export default function InstructionsPage() {
  const [q] = useSearchParams();
  const groupId = q.get("group_id");
  if (!groupId) return <PickGroup />;
  return <GroupInstructions groupId={groupId} />;
}

function GroupInstructions({ groupId }) {
  const { message, modal } = App.useApp();
  const { group, name } = useGroupContext(groupId);
  const { data: items = [], isLoading, error } = useGroupInstructions(groupId);
  const remove = useDeleteInstruction(groupId);
  const [composer, setComposer] = useState({ open: false, item: null, used: false });
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");

  const visible = useMemo(() => {
    const s = search.trim().toLowerCase();
    return items.filter(
      (i) => (filter === "all" || i.instruction_type === filter) && (!s || String(i.title || "").toLowerCase().includes(s))
    );
  }, [items, filter, search]);

  const confirmDelete = (item) =>
    modal.confirm({
      title: `Delete "${item.title || "this instruction"}"?`,
      content: "Students won't see it any more. This can't be undone.",
      okText: "Delete",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await remove.mutateAsync(item.id);
          message.success(res?.message || "Deleted");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  return (
    <>
      <PageHeader
        crumbs={groupCrumbs(name, { label: "Instructions" })}
        title={name}
        subtitle={`${items.length} ${items.length === 1 ? "instruction" : "instructions"} sent`}
        back="/groups"
        actions={
          <Button type="primary" icon={<Plus size={16} />} onClick={() => setComposer({ open: true, item: null, used: true })}>
            New instruction
          </Button>
        }
      />
      <GroupTabs groupId={groupId} group={group} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[{ value: "all", label: "All" }, ...INSTRUCTION_TYPES]}
        />
        <Input
          allowClear
          className="sm:!w-64"
          prefix={<Search size={15} className="text-muted" />}
          placeholder="Search by title"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {error && <div className="mb-4 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>}

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="card p-4">
              <Skeleton active />
            </div>
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="card py-14">
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={items.length ? "Nothing matches" : "No instructions for this group yet"}
          >
            {!items.length && (
              <Button type="primary" onClick={() => setComposer({ open: true, item: null, used: true })}>
                Send the first one
              </Button>
            )}
          </Empty>
        </div>
      ) : (
        <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((item) => (
            <InstructionCard
              key={item.id}
              item={item}
              onEdit={(i) => setComposer({ open: true, item: i, used: true })}
              onDelete={confirmDelete}
            />
          ))}
        </div>
      )}

      {composer.used && (
        <Suspense fallback={null}>
          <InstructionComposer
            open={composer.open}
            instruction={composer.item}
            groupId={groupId}
            groupName={name}
            onClose={() => setComposer({ open: false, item: null, used: true })}
          />
        </Suspense>
      )}
    </>
  );
}
