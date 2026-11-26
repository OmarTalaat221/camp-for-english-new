import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Alert, App, Button, Checkbox, Empty, Input, Modal, Popconfirm, Table, Tabs, Tooltip } from "antd";
import { ArrowRight, CalendarDays, Clock, Download, Lock, RefreshCw, Search, Send, Trash2, Unlock, Users } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { useAuth } from "@/features/auth/AuthContext";
import { cn } from "@/lib/cn";
import { dateRange, dateShort, daysLabel, time12 } from "@/lib/format";
import { errorText } from "@/lib/http";
import { useAutoPairings, useUpgradeGroups } from "./api";
import SuperAdminOnly from "./SuperAdminOnly";
import { autoUpgradeRows, exportAutoUpgrade } from "./upgradeExcel";

// create_auto_groups.php reports the target group as a number when it has
// just created it, or as text like "موجود مسبقًا (ID: 512)" when it already
// existed. Anything else ("لا يمكن الترقية", an error) means no target.
// The old page only read the text form, so the first load — the one that
// creates the groups — crashed on `.match` of a number.
export const newGroupIdOf = (value) => {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return value > 0 ? String(value) : null;
  const text = String(value).trim();
  if (/^\d+$/.test(text)) return text;
  const match = text.match(/ID:\s*(\d+)/);
  return match ? match[1] : null;
};

const isReady = (g) => g.assign_id !== null && g.assign_id !== undefined && g.assign_id !== "" && newGroupIdOf(g.new_group_id) !== null;

const matches = (g, q) =>
  !q ||
  [g.old_name, g.new_name, g.old_level_name, g.next_level_name].some((v) => String(v || "").toLowerCase().includes(q));

function PairCard({ group, ready, selected, onToggle }) {
  return (
    <div
      role={ready ? "button" : undefined}
      tabIndex={ready ? 0 : undefined}
      onClick={ready ? onToggle : undefined}
      onKeyDown={ready ? (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onToggle()) : undefined}
      className={cn(
        "relative rounded-xl border bg-white p-4 transition",
        ready ? "cursor-pointer hover:border-brand-300" : "bg-surface",
        selected ? "border-brand-500 ring-2 ring-brand-200" : "border-line"
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        {ready ? (
          <Checkbox checked={selected} onClick={(e) => e.stopPropagation()} onChange={onToggle}>
            <span className="text-xs text-muted">Select</span>
          </Checkbox>
        ) : (
          <Tooltip title="No assignment configured - cannot auto upgrade">
            <Lock size={15} className="text-muted" />
          </Tooltip>
        )}
        {ready ? (
          <Pill tone="green">
            <Unlock size={11} /> Ready
          </Pill>
        ) : (
          <Pill tone="red">
            <Lock size={11} /> Not configured
          </Pill>
        )}
      </div>

      <div className="text-[11px] font-bold uppercase tracking-wide text-muted">From</div>
      <div className="mt-0.5 font-semibold text-ink">{group.old_name}</div>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        {group.old_level_name && <Pill tone="blue">{group.old_level_name}</Pill>}
        <span className="inline-flex items-center gap-1">
          <CalendarDays size={12} /> {dateShort(group.start_time)}
        </span>
        {group.time && group.time !== "00:00:00" && (
          <span className="inline-flex items-center gap-1">
            <Clock size={12} /> {daysLabel(group.time) || time12(group.time) || group.time}
          </span>
        )}
      </div>
      {!ready && (
        <p className="mt-2 text-xs text-muted">
          {group.old_level_name ? "No next group could be prepared" : "Not assigned a level"}
          {group.new_group_id && newGroupIdOf(group.new_group_id) === null && (
            <span dir="auto" className="block text-red-700">
              {String(group.new_group_id)}
            </span>
          )}
        </p>
      )}

      {ready && (
        <>
          <div className="my-2 flex items-center gap-2 text-brand-500">
            <ArrowRight size={16} />
          </div>
          <div className="text-[11px] font-bold uppercase tracking-wide text-brand-600">To</div>
          <div className="mt-0.5 font-semibold text-ink">{group.new_name}</div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            {group.next_level_name && <Pill tone="green">{group.next_level_name}</Pill>}
            <span className="inline-flex items-center gap-1">
              <CalendarDays size={12} />
              {dateRange(group.new_start_date || group.start_time, group.new_end_date || group.end_time)}
            </span>
            {group.max_student && (
              <span className="inline-flex items-center gap-1">
                <Users size={12} /> Max {group.max_student}
              </span>
            )}
            <span>#{newGroupIdOf(group.new_group_id)}</span>
          </div>
        </>
      )}
    </div>
  );
}

function AutoUpgrade() {
  const { roundId } = useParams();
  const { adminId } = useAuth();
  const { message, modal } = App.useApp();
  const load = useAutoPairings();
  const upgrade = useUpgradeGroups();

  const [pairs, setPairs] = useState(null); // null = not loaded yet
  const [selected, setSelected] = useState([]);
  const [searchReady, setSearchReady] = useState("");
  const [searchOther, setSearchOther] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [lastReport, setLastReport] = useState(null);

  const ready = useMemo(() => (pairs || []).filter(isReady), [pairs]);
  const notReady = useMemo(() => (pairs || []).filter((g) => !isReady(g)), [pairs]);
  const targetRoundId = pairs?.[0]?.round_id;

  const isSelected = (g) => selected.some((s) => String(s.old_group_id) === String(g.old_group_id));
  const allSelected = ready.length > 0 && ready.every(isSelected);

  const toggle = (g) =>
    setSelected((prev) =>
      prev.some((s) => String(s.old_group_id) === String(g.old_group_id))
        ? prev.filter((s) => String(s.old_group_id) !== String(g.old_group_id))
        : [...prev, g]
    );

  const runLoad = async () => {
    try {
      const data = await load.mutateAsync(roundId);
      setPairs(data);
      setSelected([]);
    } catch (err) {
      message.error(errorText(err) || "Failed to fetch auto upgrade data");
    }
  };

  const askLoad = () =>
    modal.confirm({
      title: "Prepare the next-level groups?",
      content: (
        <div className="space-y-2 text-sm">
          <p>
            The server works out each group's next level and <b>creates the next-level group</b> (with its level) in
            the target round when it doesn't exist yet. Running it again only reads the groups it already made.
          </p>
          <p>No student moves at this step.</p>
        </div>
      ),
      okText: pairs ? "Reload pairings" : "Prepare and load",
      onOk: runLoad,
    });

  const submit = async () => {
    if (selected.length === 0) {
      message.warning("No groups selected for upgrade!");
      return;
    }
    const invalid = selected.filter((g) => !newGroupIdOf(g.new_group_id));
    if (invalid.length > 0) {
      message.error(`${invalid.length} group(s) don't have valid target group IDs.`);
      return;
    }
    try {
      const res = await upgrade.mutateAsync(
        selected.map((g) => ({
          oldGroupId: g.old_group_id,
          newGroupId: newGroupIdOf(g.new_group_id),
          levelId: g.next_level_id || "",
        }))
      );
      if (res?.status !== "success" && res?.status !== "partial_success") {
        message.error(res?.message || "Error upgrading students");
        return;
      }
      const exportData = autoUpgradeRows(res, selected, newGroupIdOf);
      const report = { responseData: res, selectedGroups: selected, exportData, roundId, adminId, newGroupIdOf };
      setLastReport(report);
      try {
        await exportAutoUpgrade(report);
      } catch (err) {
        message.error(errorText(err) || "Couldn't build the Excel file.");
      }
      message.success(
        res.status === "partial_success"
          ? `${res.message} Report exported with ${exportData.length} records.`
          : `All students upgraded successfully! Report exported with ${exportData.length} records.`,
        5
      );
      if (res.summary) message.info(`Total upgraded: ${res.summary.total_upgraded || 0}`, 3);
      setSelected([]);
      setConfirmOpen(false);
    } catch (err) {
      message.error(errorText(err) || "Error upgrading students");
    }
  };

  const selectedColumns = [
    { title: "#", key: "i", width: 50, render: (_, __, i) => i + 1 },
    {
      title: "Old group",
      key: "old",
      render: (_, g) => (
        <div>
          <span className="font-semibold text-ink">{g.old_name}</span>
          {g.old_level_name && <Pill tone="blue" className="ml-2">{g.old_level_name}</Pill>}
        </div>
      ),
    },
    { title: "", key: "arrow", width: 40, render: () => <ArrowRight size={15} className="text-brand-500" /> },
    {
      title: "New group",
      key: "new",
      render: (_, g) => (
        <div>
          <span className="font-semibold text-ink">{g.new_name}</span>
          {g.next_level_name && <Pill tone="green" className="ml-2">{g.next_level_name}</Pill>}
        </div>
      ),
    },
    {
      title: "Dates",
      key: "dates",
      render: (_, g) => (
        <span className="whitespace-nowrap text-xs text-muted">
          {dateRange(g.new_start_date || g.start_time, g.new_end_date || g.end_time)}
        </span>
      ),
    },
    {
      title: "",
      key: "action",
      width: 100,
      render: (_, g) => (
        <Popconfirm
          title="Remove from selection?"
          okText="Remove"
          cancelText="Keep"
          onConfirm={() => {
            toggle(g);
            message.info("Removed from selection");
          }}
        >
          <Button danger size="small" icon={<Trash2 size={14} />}>
            Remove
          </Button>
        </Popconfirm>
      ),
    },
  ];

  const grid = (list, isReadyList, emptyText) =>
    list.length ? (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((g) => (
          <PairCard key={g.old_group_id} group={g} ready={isReadyList} selected={isReadyList && isSelected(g)} onToggle={() => toggle(g)} />
        ))}
      </div>
    ) : (
      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} />
    );

  const filteredReady = ready.filter((g) => matches(g, searchReady.trim().toLowerCase()));
  const filteredOther = notReady.filter((g) => matches(g, searchOther.trim().toLowerCase()));

  return (
    <>
      <PageHeader
        title="Auto upgrade groups"
        subtitle={`Round #${roundId}${pairs ? ` · ${pairs.length} groups` : ""}`}
        crumbs={[{ label: "Branches", to: "/branches" }, { label: "Auto upgrade" }]}
        back
        actions={
          <>
            {pairs && (
              <Button icon={<RefreshCw size={15} />} onClick={askLoad} loading={load.isPending}>
                Reload pairings
              </Button>
            )}
            <Button
              type="primary"
              icon={<Send size={15} />}
              disabled={selected.length === 0}
              onClick={() => setConfirmOpen(true)}
            >
              Upgrade selected ({selected.length})
            </Button>
          </>
        }
      />

      <Alert
        className="!mb-4"
        type="warning"
        showIcon
        message="Check the groups before you upgrade"
        description={
          <>
            The server decides which rounds this page pairs; at the moment it does not use the round in this page's
            address. Make sure the groups below are the ones you mean to move.
            {targetRoundId ? ` Target round in this answer: #${targetRoundId}.` : ""}
          </>
        }
      />

      {lastReport && (
        <Alert
          className="!mb-4"
          type={lastReport.responseData.status === "success" ? "success" : "warning"}
          showIcon
          message={lastReport.responseData.message}
          description={`${lastReport.exportData.length} records in the report.`}
          action={
            <Button size="small" icon={<Download size={14} />} onClick={() => exportAutoUpgrade(lastReport)}>
              Download again
            </Button>
          }
          closable
          onClose={() => setLastReport(null)}
        />
      )}

      {!pairs ? (
        <div className="card p-8 text-center">
          <h2 className="text-lg font-bold text-teal-900">Pair every group with its next level</h2>
          <p className="mx-auto mt-1 max-w-lg text-sm text-muted">
            Each group is matched to a group one level up in the target round. Loading the pairings prepares any
            next-level group that is missing; nothing moves until you upgrade.
          </p>
          <Button className="mt-4" type="primary" loading={load.isPending} onClick={askLoad}>
            Prepare and load pairings
          </Button>
        </div>
      ) : (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            {[
              { label: "Ready for upgrade", value: ready.length, tone: "text-emerald-700" },
              { label: "Not configured", value: notReady.length, tone: "text-red-700" },
              { label: "Selected", value: selected.length, tone: "text-brand-600" },
            ].map((s) => (
              <div key={s.label} className="card px-4 py-3">
                <div className={cn("text-2xl font-bold", s.tone)}>{s.value}</div>
                <div className="text-xs text-muted">{s.label}</div>
              </div>
            ))}
          </div>

          <div className="card p-3 sm:p-4">
            <Tabs
              defaultActiveKey="ready"
              items={[
                {
                  key: "ready",
                  label: `Ready for upgrade (${ready.length})`,
                  children: (
                    <>
                      <div className="mb-3 flex flex-wrap items-center gap-2">
                        <Input
                          allowClear
                          className="w-full sm:!w-64"
                          prefix={<Search size={15} className="text-muted" />}
                          placeholder="Search groups"
                          value={searchReady}
                          onChange={(e) => setSearchReady(e.target.value)}
                        />
                        <Button onClick={() => setSelected(allSelected ? [] : [...ready])} disabled={!ready.length}>
                          {allSelected ? "Deselect all" : "Select all"}
                        </Button>
                      </div>
                      {grid(filteredReady, true, "No ready groups found")}
                    </>
                  ),
                },
                {
                  key: "other",
                  label: `Not configured (${notReady.length})`,
                  children: (
                    <>
                      <p className="mb-3 rounded-lg bg-surface px-3 py-2 text-sm text-muted">
                        These groups don't have an assignment configuration and cannot be auto-upgraded.
                      </p>
                      <Input
                        allowClear
                        className="mb-3 w-full sm:!w-64"
                        prefix={<Search size={15} className="text-muted" />}
                        placeholder="Search groups"
                        value={searchOther}
                        onChange={(e) => setSearchOther(e.target.value)}
                      />
                      {grid(filteredOther, false, "No unconfigured groups found")}
                    </>
                  ),
                },
              ]}
            />
          </div>
        </>
      )}

      <Modal
        title={`Confirm auto upgrade (${selected.length} groups)`}
        open={confirmOpen}
        onCancel={() => setConfirmOpen(false)}
        width={1000}
        footer={[
          <Button key="cancel" onClick={() => setConfirmOpen(false)} disabled={upgrade.isPending}>
            Cancel
          </Button>,
          <Button
            key="submit"
            type="primary"
            icon={<Send size={15} />}
            loading={upgrade.isPending}
            disabled={selected.length === 0}
            onClick={submit}
          >
            Confirm & upgrade all ({selected.length})
          </Button>,
        ]}
      >
        {selected.length > 0 ? (
          <>
            <div className="mb-3 flex flex-wrap gap-3">
              <div className="rounded-xl bg-brand-50 px-4 py-2">
                <div className="text-xl font-bold text-brand-600">{selected.length}</div>
                <div className="text-xs text-muted">Groups to upgrade</div>
              </div>
              <div className="rounded-xl bg-surface px-4 py-2">
                <div className="text-xl font-bold text-teal-900">{new Set(selected.map((g) => g.next_level_name)).size}</div>
                <div className="text-xs text-muted">Target levels</div>
              </div>
            </div>
            <p className="mb-3 text-sm text-muted">
              Every student of these groups is enrolled in the new group at its level. A student with no level left in
              their package stays where they are. The Excel report downloads when the upgrade finishes.
            </p>
            <Table
              size="small"
              columns={selectedColumns}
              dataSource={selected}
              rowKey="old_group_id"
              pagination={{ pageSize: 10, hideOnSinglePage: true }}
              scroll={{ x: "max-content" }}
            />
          </>
        ) : (
          <Empty description="No groups selected" />
        )}
      </Modal>
    </>
  );
}

export default function AutoUpgradePage() {
  return (
    <SuperAdminOnly>
      <AutoUpgrade />
    </SuperAdminOnly>
  );
}
