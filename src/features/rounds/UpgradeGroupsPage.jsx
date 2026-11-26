import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Alert, App, Badge, Button, Empty, Input, Modal, Popconfirm, Select, Skeleton, Table } from "antd";
import { ArrowRight, Building2, CalendarDays, CheckCircle2, Download, ListChecks, Search, Send, Trash2 } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { useAuth } from "@/features/auth/AuthContext";
import { useBranches, useLevels, useRounds } from "@/features/common/lookups";
import { cn } from "@/lib/cn";
import { dateShort } from "@/lib/format";
import { errorText } from "@/lib/http";
import { useRoundGroups, useUpgradeGroups } from "./api";
import SuperAdminOnly from "./SuperAdminOnly";
import { hasLevel, levelOf } from "./groupLevel";
import { exportGroupUpgrade, groupUpgradeRows } from "./upgradeExcel";

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function GroupCard({ group, selected, queued, disabled, dim, showLevel, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "w-full rounded-xl border bg-white p-3 text-left transition",
        selected ? "border-brand-500 bg-brand-50 ring-2 ring-brand-200" : "border-line hover:border-brand-300",
        queued && "border-emerald-200 bg-emerald-50",
        (dim || (disabled && !queued)) && "opacity-60",
        disabled && !queued && "cursor-not-allowed"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="font-semibold text-ink">{group.group_name}</span>
        {queued && <CheckCircle2 size={16} className="shrink-0 text-emerald-600" aria-label="In the queue" />}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1">
          <CalendarDays size={12} /> {dateShort(group.start_time)}
        </span>
        <span>{plural(Number(group.total_students) || 0, "student")}</span>
        {showLevel &&
          (hasLevel(group) ? <Pill tone="teal">{levelOf(group).level_name}</Pill> : <Pill tone="amber">No level</Pill>)}
      </div>
    </button>
  );
}

function UpgradeGroups() {
  const { roundId } = useParams();
  const { adminId } = useAuth();
  const { message } = App.useApp();
  const oldQuery = useRoundGroups(roundId);
  const oldGroups = useMemo(() => oldQuery.data || [], [oldQuery.data]);
  const { data: branches = [] } = useBranches();
  const { data: levels = [] } = useLevels();
  const upgrade = useUpgradeGroups();

  const oldRound = oldGroups[0]
    ? {
        round_id: oldGroups[0].round_id,
        round_name: oldGroups[0].round_name,
        branch_name: oldGroups[0].branch_name,
        branch_id: oldGroups[0].branch_id,
      }
    : null;

  const [selectedOld, setSelectedOld] = useState(null);
  const [branchId, setBranchId] = useState(null);
  const [newRound, setNewRound] = useState(null);
  const [selectedNew, setSelectedNew] = useState(null);
  const [showTargetFilters, setShowTargetFilters] = useState(true);
  const [queue, setQueue] = useState([]);
  const [queueOpen, setQueueOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [searchNew, setSearchNew] = useState("");
  const [lastReport, setLastReport] = useState(null);

  // The target branch starts as the old round's branch.
  useEffect(() => {
    if (oldRound?.branch_id && !branchId) setBranchId(String(oldRound.branch_id));
  }, [oldRound?.branch_id, branchId]);

  const { data: branchRounds = [], isFetching: roundsLoading } = useRounds(branchId);
  // Open rounds other than this one. (The old page compared `finish !== 1`
  // against the string "1", so finished rounds were offered too.)
  const newRounds = useMemo(
    () => branchRounds.filter((r) => String(r.finish) !== "1" && String(r.round_id) !== String(roundId)),
    [branchRounds, roundId]
  );

  const newQuery = useRoundGroups(newRound?.round_id);
  const newGroups = useMemo(() => (newRound ? newQuery.data || [] : []), [newQuery.data, newRound]);

  const levelName = useCallback(
    (id) => {
      if (!id || Number(id) === 0) return "";
      return levels.find((l) => String(l.level_id) === String(id))?.level_name || `#${id}`;
    },
    [levels]
  );

  const inQueue = (groupId) => queue.some((q) => String(q.oldGroup.group_id) === String(groupId));

  const filteredOld = oldGroups.filter((g) => g?.group_name?.toLowerCase().includes(search.trim().toLowerCase()));
  const filteredNew = newGroups.filter((g) => g?.group_name?.toLowerCase().includes(searchNew.trim().toLowerCase()));

  const changeBranch = (value) => {
    setBranchId(value || null);
    setNewRound(null);
    setSelectedNew(null);
  };

  const pickRound = (round) => {
    setNewRound(round);
    setSelectedNew(null);
    setShowTargetFilters(false);
  };

  const pickNewGroup = (group) => {
    if (!selectedOld) {
      message.warning("Please select a group from the old round first!");
      return;
    }
    setSelectedNew(group);
    setConfirmOpen(true);
  };

  const addToQueue = () => {
    if (!selectedOld || !selectedNew) {
      message.error("Please select both old and new groups");
      return;
    }
    if (inQueue(selectedOld.group_id)) {
      message.warning("This group is already in the upgrade queue!");
      return;
    }
    // Without a level every student would be enrolled at level 0, which the
    // package count reads as "no level used". The Rounds drawer refuses the
    // same pairing.
    if (!hasLevel(selectedNew)) {
      message.error("That group has no level yet. Assign it a level from the Groups page first.");
      return;
    }
    setQueue((q) => [
      ...q,
      { oldGroup: selectedOld, newGroup: selectedNew, newRound, newGroupLevel: levelOf(selectedNew).level_id },
    ]);
    message.success("Added to upgrade queue!");
    setConfirmOpen(false);
    setSelectedOld(null);
    setSelectedNew(null);
  };

  const removeFromQueue = (index) => {
    setQueue((q) => q.filter((_, i) => i !== index));
    message.info("Removed from queue");
  };

  const downloadReport = async (report) => {
    try {
      await exportGroupUpgrade(report);
    } catch (err) {
      message.error(errorText(err) || "Couldn't build the Excel file.");
    }
  };

  const submitAll = async () => {
    if (queue.length === 0) {
      message.warning("No upgrades in queue!");
      return;
    }
    try {
      const res = await upgrade.mutateAsync(
        queue.map((q) => ({ oldGroupId: q.oldGroup.group_id, newGroupId: q.newGroup.group_id, levelId: q.newGroupLevel }))
      );
      if (res?.status !== "success" && res?.status !== "partial_success") {
        message.error(res?.message || "Error upgrading students");
        return;
      }
      const exportData = groupUpgradeRows(res, queue, oldRound?.round_name, levelName);
      const report = { responseData: res, exportData, adminId };
      setLastReport(report);
      await downloadReport(report);
      message.success(
        res.status === "partial_success"
          ? `${res.message} Report exported with ${exportData.length} records.`
          : `All students upgraded successfully! Report exported with ${exportData.length} records.`,
        5
      );
      if (res.summary) message.info(`Total upgraded: ${res.summary.total_upgraded || 0}`, 3);
      setQueue([]);
      setQueueOpen(false);
    } catch (err) {
      message.error(errorText(err) || "Error upgrading students");
    }
  };

  const queueColumns = [
    { title: "#", key: "index", width: 50, render: (_, __, i) => i + 1 },
    {
      title: "From group",
      key: "from",
      render: (_, q) => (
        <div>
          <div className="font-semibold text-ink">{q.oldGroup.group_name}</div>
          <div className="text-xs text-muted">{q.oldGroup.round_name}</div>
        </div>
      ),
    },
    {
      title: "To group",
      key: "to",
      render: (_, q) => (
        <div>
          <div className="font-semibold text-ink">{q.newGroup.group_name}</div>
          <div className="text-xs text-muted">
            {q.newRound?.round_name} · {levelOf(q.newGroup).level_name}
          </div>
        </div>
      ),
    },
    {
      title: "Students",
      key: "students",
      width: 90,
      render: (_, q) => Number(q.oldGroup.total_students) || 0,
    },
    {
      title: "",
      key: "action",
      width: 100,
      render: (_, __, index) => (
        <Popconfirm title="Remove this upgrade?" okText="Remove" cancelText="Keep" onConfirm={() => removeFromQueue(index)}>
          <Button danger size="small" icon={<Trash2 size={14} />}>
            Remove
          </Button>
        </Popconfirm>
      ),
    },
  ];

  const branchName = branches.find((b) => String(b.branch_id) === String(branchId))?.branch_name;

  return (
    <>
      <PageHeader
        title="Upgrade group by group"
        subtitle={oldRound ? `${oldRound.round_name} · ${oldRound.branch_name || ""}` : `Round #${roundId}`}
        crumbs={[
          { label: "Branches", to: "/branches" },
          ...(oldRound?.branch_id ? [{ label: "Rounds", to: `/branches/${oldRound.branch_id}/rounds` }] : []),
          { label: "Upgrade group by group" },
        ]}
        back
        actions={
          <Badge count={queue.length}>
            <Button type="primary" icon={<ListChecks size={16} />} onClick={() => setQueueOpen(true)}>
              Review queue
            </Button>
          </Badge>
        }
      />

      {lastReport && (
        <Alert
          className="!mb-4"
          type={lastReport.responseData.status === "success" ? "success" : "warning"}
          showIcon
          message={lastReport.responseData.message}
          description={`${plural(lastReport.exportData.length, "record")} in the report.`}
          action={
            <Button size="small" icon={<Download size={14} />} onClick={() => downloadReport(lastReport)}>
              Download again
            </Button>
          }
          closable
          onClose={() => setLastReport(null)}
        />
      )}

      {oldQuery.error && (
        <div className="mb-4 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(oldQuery.error)}</div>
      )}

      {/* The pairing being built, in words, so it is clear before it is queued. */}
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white px-4 py-3 text-sm">
        <span className="text-muted">From</span>
        <span className="font-semibold text-ink">{selectedOld?.group_name || "pick a group on the left"}</span>
        <ArrowRight size={16} className="text-brand-500" />
        <span className="text-muted">to</span>
        <span className="font-semibold text-ink">{selectedNew?.group_name || "pick a group on the right"}</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* ---- source ---- */}
        <section className="card p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wide text-muted">Source round</h2>
            {oldRound && <Pill tone="orange">{oldRound.round_name}</Pill>}
          </div>
          {oldRound?.branch_name && (
            <p className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink">
              <Building2 size={14} className="text-muted" /> {oldRound.branch_name}
            </p>
          )}
          <h3 className="mb-2 text-sm font-semibold text-teal-900">Select the group to upgrade</h3>
          <Input
            allowClear
            className="mb-3"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search groups"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {oldQuery.isLoading ? (
            <Skeleton active />
          ) : filteredOld.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No groups found" />
          ) : (
            <div className="flex max-h-[520px] flex-col gap-2 overflow-y-auto pr-1">
              {filteredOld.map((g) => (
                <GroupCard
                  key={g.group_id}
                  group={g}
                  showLevel
                  selected={String(selectedOld?.group_id) === String(g.group_id)}
                  queued={inQueue(g.group_id)}
                  disabled={inQueue(g.group_id)}
                  onClick={() => !inQueue(g.group_id) && setSelectedOld(g)}
                />
              ))}
            </div>
          )}
        </section>

        {/* ---- target ---- */}
        <section className="card p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wide text-muted">Target round</h2>
            {!showTargetFilters && (
              <Button
                size="small"
                type="link"
                onClick={() => {
                  setShowTargetFilters(true);
                  setNewRound(null);
                  setSelectedNew(null);
                }}
              >
                Change branch / round
              </Button>
            )}
          </div>
          <div className="mb-3 rounded-xl border border-line bg-surface px-3 py-2">
            <div className="font-semibold text-ink">{newRound?.round_name || "Round not chosen"}</div>
            <div className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-muted">
              <Building2 size={12} /> {branchName || "Select a branch"}
            </div>
          </div>

          {showTargetFilters && (
            <>
              <label className="mb-1 block text-sm font-semibold text-teal-900">Step 1: Select branch</label>
              <Select
                className="mb-3 w-full"
                placeholder="Choose a branch"
                showSearch
                optionFilterProp="label"
                value={branchId || undefined}
                onChange={changeBranch}
                options={branches.map((b) => ({ value: String(b.branch_id), label: b.branch_name }))}
              />
              {branchId &&
                (roundsLoading && newRounds.length === 0 ? (
                  <Skeleton active paragraph={{ rows: 2 }} />
                ) : newRounds.length === 0 ? (
                  <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No active rounds available in this branch" />
                ) : (
                  <>
                    <p className="mb-2 text-sm font-semibold text-teal-900">Step 2: Select round</p>
                    <div className="flex flex-wrap gap-2">
                      {newRounds.map((r) => (
                        <Button
                          key={r.round_id}
                          type={String(newRound?.round_id) === String(r.round_id) ? "primary" : "default"}
                          onClick={() => pickRound(r)}
                        >
                          {r.round_name}
                        </Button>
                      ))}
                    </div>
                  </>
                ))}
            </>
          )}

          {newRound && (
            <>
              <p className="mb-2 mt-1 text-sm font-semibold text-teal-900">Step 3: Select the target group</p>
              <Input
                allowClear
                className="mb-3"
                prefix={<Search size={15} className="text-muted" />}
                placeholder="Search groups"
                value={searchNew}
                onChange={(e) => setSearchNew(e.target.value)}
              />
              {newQuery.error ? (
                <p className="text-sm text-red-700">{errorText(newQuery.error)}</p>
              ) : newQuery.isLoading ? (
                <Skeleton active />
              ) : filteredNew.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="This round has no groups" />
              ) : (
                <div className="flex max-h-[520px] flex-col gap-2 overflow-y-auto pr-1">
                  {filteredNew.map((g) => (
                    <GroupCard
                      key={g.group_id}
                      group={g}
                      showLevel
                      selected={String(selectedNew?.group_id) === String(g.group_id)}
                      dim={!selectedOld}
                      onClick={() => pickNewGroup(g)}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Add one pairing to the queue */}
      <Modal
        title="Add to the upgrade queue"
        open={confirmOpen}
        onCancel={() => setConfirmOpen(false)}
        okText="Add to queue"
        onOk={addToQueue}
      >
        <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="rounded-xl border border-line p-3">
            <div className="text-[11px] font-bold uppercase tracking-wide text-muted">From</div>
            <div className="mt-1 font-semibold text-ink">{selectedOld?.group_name}</div>
            <div className="text-xs text-muted">{oldRound?.round_name}</div>
          </div>
          <ArrowRight size={18} className="text-brand-500" />
          <div className="rounded-xl border border-brand-200 bg-brand-50 p-3">
            <div className="text-[11px] font-bold uppercase tracking-wide text-brand-600">To</div>
            <div className="mt-1 font-semibold text-ink">{selectedNew?.group_name}</div>
            <div className="text-xs text-muted">
              {newRound?.round_name}
              {selectedNew && hasLevel(selectedNew) ? ` · ${levelOf(selectedNew).level_name}` : ""}
            </div>
          </div>
        </div>
        <p className="mt-3 text-sm text-muted">
          Students to upgrade: <span className="font-semibold text-ink">{Number(selectedOld?.total_students) || 0}</span>.
          Nothing moves until you submit the queue.
        </p>
        {selectedNew && !hasLevel(selectedNew) && (
          <Alert
            className="!mt-3"
            type="error"
            showIcon
            message="This group has no level yet"
            description="Assign it a level from the Groups page, then come back."
          />
        )}
      </Modal>

      {/* The queue: the last check before students move */}
      <Modal
        title={`Upgrade queue (${queue.length})`}
        open={queueOpen}
        onCancel={() => setQueueOpen(false)}
        width={900}
        footer={[
          <Button key="close" onClick={() => setQueueOpen(false)} disabled={upgrade.isPending}>
            Close
          </Button>,
          <Button
            key="submit"
            type="primary"
            icon={<Send size={15} />}
            loading={upgrade.isPending}
            disabled={queue.length === 0}
            onClick={submitAll}
          >
            Submit all upgrades ({queue.length})
          </Button>,
        ]}
      >
        {queue.length > 0 ? (
          <>
            <p className="mb-3 text-sm text-muted">
              Every student of each group below is enrolled in the new group at its level. A student with no level left
              in their package stays where they are. The Excel report downloads when the upgrade finishes.
            </p>
            <Table
              size="small"
              columns={queueColumns}
              dataSource={queue}
              pagination={false}
              rowKey={(q) => String(q.oldGroup.group_id)}
              scroll={{ x: "max-content" }}
            />
          </>
        ) : (
          <Empty description="No upgrades in queue. Add some upgrades first!" />
        )}
      </Modal>
    </>
  );
}

export default function UpgradeGroupsPage() {
  return (
    <SuperAdminOnly>
      <UpgradeGroups />
    </SuperAdminOnly>
  );
}
