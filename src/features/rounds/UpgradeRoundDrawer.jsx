import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, App, Button, Drawer, Empty, Modal, Select, Spin, Table, Tooltip } from "antd";
import { AlertCircle, ArrowRight, CheckCircle2, Download } from "lucide-react";
import { Pill } from "@/components/Badges";
import { useLevels, useRounds } from "@/features/common/lookups";
import { errorText } from "@/lib/http";
import { useRoundGroups, useUpgradeGroups } from "./api";
import { exportRoundUpgrade, roundUpgradeRows } from "./upgradeExcel";
import { groupLabel, hasLevel, levelOf } from "./groupLevel";

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/* Move every group of one round into groups of another round of the same
   branch. Each old group is paired with any group of the new round; only a
   student with a level left in their package moves (the server checks), and
   the result can be downloaded as a coloured Excel report. */
export default function UpgradeRoundDrawer({ open, round, branchId, onClose }) {
  const { message } = App.useApp();
  const roundId = round?.round_id;

  const [targetRoundId, setTargetRoundId] = useState(null);
  const [mapping, setMapping] = useState({}); // old_group_id -> new_group_id
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [result, setResult] = useState(null);

  const { data: allRounds = [] } = useRounds(open ? branchId : null);
  const { data: levels = [] } = useLevels(open);
  const oldQuery = useRoundGroups(open ? roundId : null);
  const newQuery = useRoundGroups(open ? targetRoundId : null);
  const upgrade = useUpgradeGroups();

  const oldGroups = useMemo(() => oldQuery.data || [], [oldQuery.data]);
  const newGroups = useMemo(() => (targetRoundId ? newQuery.data || [] : []), [newQuery.data, targetRoundId]);

  // A fresh start every time the drawer opens on a round.
  useEffect(() => {
    if (!open) return;
    setTargetRoundId(null);
    setMapping({});
    setResult(null);
    setConfirmOpen(false);
  }, [open, roundId]);

  // Other rounds of the branch that are still open.
  const rounds = useMemo(
    () =>
      allRounds.filter((r) => String(r.round_id) !== String(roundId) && String(r.finish) !== "1"),
    [allRounds, roundId]
  );

  const levelName = useCallback(
    (id) => {
      if (!id || Number(id) === 0) return "-";
      const hit = levels.find((l) => String(l.level_id) === String(id));
      return hit?.level_name || `#${id}`;
    },
    [levels]
  );

  // A different destination makes every choice below it stale.
  const handleTargetRound = (value) => {
    setTargetRoundId(value || null);
    setMapping({});
    setResult(null);
  };

  const targetRound = rounds.find((r) => String(r.round_id) === String(targetRoundId));

  const newGroupById = useMemo(() => Object.fromEntries(newGroups.map((g) => [String(g.group_id), g])), [newGroups]);
  const oldGroupById = useMemo(() => Object.fromEntries(oldGroups.map((g) => [String(g.group_id), g])), [oldGroups]);

  /* Every group in the new round is offered, in the order the round holds
     them. Nothing is hidden or sorted: the admin knows where a class goes. */
  const targetOptions = useMemo(
    () =>
      newGroups.map((g) => {
        const level = levelOf(g);
        const seats = level.max_student ? ` (${g.total_students}/${level.max_student})` : "";
        return {
          value: String(g.group_id),
          label: hasLevel(g) ? `${groupLabel(g)}${seats}` : `${g.group_name} - no level yet`,
        };
      }),
    [newGroups]
  );

  const rowState = useCallback(
    (g) => {
      const targetId = mapping[String(g.group_id)];
      const target = targetId ? newGroupById[String(targetId)] : null;
      const students = Number(g.total_students) || 0;
      if (!target) return { kind: "unset", students };
      if (students === 0) return { kind: "empty", target, students };
      /* A group with no level would enrol everyone at level 0, which reads as
         "no level used" everywhere else and would corrupt the package count.
         It stays selectable but can't be sent until it has a level. */
      if (!hasLevel(target)) return { kind: "no-level", target, students };
      return { kind: "ready", target, students, levelId: levelOf(target).level_id };
    },
    [mapping, newGroupById]
  );

  const plan = useMemo(
    () =>
      oldGroups
        .map((g) => ({ oldGroup: g, ...rowState(g) }))
        .filter((row) => row.kind === "ready")
        .map((row) => ({ oldGroup: row.oldGroup, newGroup: row.target, levelId: row.levelId, students: row.students })),
    [oldGroups, rowState]
  );

  const blockedCount = useMemo(() => oldGroups.filter((g) => rowState(g).kind === "no-level").length, [oldGroups, rowState]);
  const studentsMoving = plan.reduce((sum, row) => sum + row.students, 0);

  const handleSubmit = async () => {
    try {
      const payload = await upgrade.mutateAsync(
        plan.map((row) => ({
          oldGroupId: row.oldGroup.group_id,
          newGroupId: row.newGroup.group_id,
          levelId: row.levelId,
        }))
      );
      setConfirmOpen(false);
      setResult(payload);
      if (payload?.status === "success") message.success(payload.message || "Students upgraded");
      else if (payload?.status === "partial_success") message.warning(payload.message || "Some students were not upgraded");
      else message.error(payload?.message || "No student was upgraded");
    } catch (err) {
      message.error(errorText(err) || "The upgrade request failed. Please try again.");
    }
  };

  /* One row per student, so the office can filter by status or sort by
     group, plus a per-group sheet. Red rows are the ones that did not move. */
  const exportResult = async () => {
    const { rows, summary } = roundUpgradeRows({ result, oldGroupById, newGroupById, levelName, levelOf });
    if (rows.length === 0 && summary.length === 0) {
      message.info("There is nothing to export.");
      return;
    }
    try {
      await exportRoundUpgrade({
        rows,
        summary,
        roundName: round?.round_name,
        targetRoundName: targetRound?.round_name,
      });
    } catch (err) {
      message.error(errorText(err) || "Couldn't build the Excel file.");
    }
  };

  const columns = [
    {
      title: `Group in ${round?.round_name || "this round"}`,
      key: "old",
      width: 240,
      render: (_, g) => (
        <div>
          <div className="font-semibold text-ink">{g.group_name}</div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {hasLevel(g) && <Pill tone="teal">{levelOf(g).level_name}</Pill>}
            <span className="text-xs text-muted">{plural(Number(g.total_students) || 0, "student")}</span>
          </div>
        </div>
      ),
    },
    {
      title: "",
      key: "arrow",
      width: 36,
      align: "center",
      render: () => <ArrowRight size={16} className="text-slate-400" />,
    },
    {
      title: targetRound ? `Their new group in ${targetRound.round_name}` : "Their new group",
      key: "new",
      render: (_, g) => (
        <Select
          className="w-full"
          style={{ minWidth: 220 }}
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder="Choose a group"
          disabled={!targetRoundId}
          options={targetOptions}
          value={mapping[String(g.group_id)] || undefined}
          onChange={(value) =>
            setMapping((prev) => {
              const next = { ...prev };
              if (value) next[String(g.group_id)] = value;
              else delete next[String(g.group_id)];
              return next;
            })
          }
        />
      ),
    },
    {
      title: "Status",
      key: "status",
      width: 150,
      render: (_, g) => {
        const state = rowState(g);
        if (state.kind === "ready") return <Pill tone="green">Will move</Pill>;
        if (state.kind === "empty") return <Pill tone="slate">No students</Pill>;
        if (state.kind === "no-level")
          return (
            <Tooltip title="Assign a level to that group from the Groups page, then come back.">
              <Pill tone="red">New group has no level</Pill>
            </Tooltip>
          );
        return <Pill tone="amber">Not set</Pill>;
      },
    },
  ];

  const renderResult = () => {
    const details = result?.details || [];
    const failedRows = details.filter((d) => d.failed_students?.length);
    const movedCount = result?.summary?.total_upgraded ?? (result?.all_successful_students?.length || 0);
    const type = result.status === "success" ? "success" : result.status === "partial_success" ? "warning" : "error";
    const noneMoved = result.status !== "success" && result.status !== "partial_success";

    return (
      <div>
        <Alert
          type={type}
          showIcon
          icon={result.status === "success" ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          message={noneMoved ? "No student was moved" : `${plural(Number(movedCount) || 0, "student")} moved`}
          description={result.message}
          className="!mb-4"
        />

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
          <span className="text-[13px] text-muted">
            The full record - every student, the group they came from, the group they went to, and why anyone
            stayed - is in the Excel file.
          </span>
          <Button type="primary" icon={<Download size={15} />} onClick={exportResult}>
            Download Excel report
          </Button>
        </div>

        {failedRows.length > 0 && (
          <>
            <h3 className="mb-2 text-sm font-semibold text-teal-900">These students stayed where they were</h3>
            {failedRows.map((row) => {
              const from = oldGroupById[String(row.old_group)];
              return (
                <div key={`${row.old_group}-${row.new_group}`} className="mb-2.5 rounded-xl border border-line p-3">
                  <div className="mb-1.5 font-semibold text-ink">{from?.group_name || `Group ${row.old_group}`}</div>
                  {row.failed_students.map((s) => (
                    <div key={s.student_id} className="flex justify-between gap-3 py-0.5 text-[13px] text-muted">
                      <span>{s.student_name || `#${s.student_id}`}</span>
                      <span dir="auto" className="text-red-700">
                        {s.reason}
                      </span>
                    </div>
                  ))}
                </div>
              );
            })}
          </>
        )}
      </div>
    );
  };

  const footer = result ? (
    <div className="flex flex-wrap justify-end gap-2">
      <Button onClick={onClose}>Close</Button>
      <Button onClick={() => setResult(null)}>Upgrade more groups</Button>
      <Button type="primary" icon={<Download size={15} />} onClick={exportResult}>
        Download Excel report
      </Button>
    </div>
  ) : (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="text-[13px] text-muted">
        {plan.length === 0
          ? "Nothing chosen yet"
          : `${plural(plan.length, "group")} - up to ${plural(studentsMoving, "student")} will move`}
        {blockedCount > 0 && (
          <span className="block text-red-700">
            {blockedCount} group{blockedCount === 1 ? " is" : "s are"} waiting on a level in the new round
          </span>
        )}
      </span>
      <div className="flex gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Tooltip title={plan.length === 0 ? "Choose a new group for at least one group first" : ""}>
          <Button type="primary" disabled={plan.length === 0} onClick={() => setConfirmOpen(true)}>
            Upgrade
          </Button>
        </Tooltip>
      </div>
    </div>
  );

  const loadError = oldQuery.error || newQuery.error;
  const loading = oldQuery.isLoading || (!!targetRoundId && newQuery.isLoading);

  return (
    <>
      <Drawer
        open={open}
        onClose={onClose}
        destroyOnClose
        width={typeof window !== "undefined" ? Math.min(900, window.innerWidth) : 900}
        title={
          <div>
            <div className="text-base font-bold text-teal-900">Upgrade round</div>
            <div className="text-xs font-normal text-muted">Move the students of {round?.round_name} into the next round</div>
          </div>
        }
        footer={footer}
      >
        {result ? (
          renderResult()
        ) : (
          <>
            <section className="mb-4 rounded-xl border border-line p-4">
              <h3 className="mb-1 text-sm font-semibold text-teal-900">Step 1 - Which round are they moving to?</h3>
              <p className="mb-3 text-[13px] text-muted">
                Students stay in the same branch. Each one is enrolled in the new group at its level, and the round
                they just finished stays in their record.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <div className="rounded-lg border border-line bg-surface px-3.5 py-2 font-semibold text-ink">
                  {round?.round_name}
                </div>
                <ArrowRight size={16} className="text-slate-400" />
                <Select
                  className="min-w-60 flex-1"
                  placeholder="Choose the new round"
                  value={targetRoundId || undefined}
                  onChange={handleTargetRound}
                  showSearch
                  optionFilterProp="label"
                  options={rounds.map((r) => ({ value: String(r.round_id), label: r.round_name }))}
                  notFoundContent="No other open round in this branch"
                />
              </div>
            </section>

            <h3 className="mb-1 text-sm font-semibold text-teal-900">Step 2 - Where does each group go?</h3>
            <p className="mb-3 text-[13px] text-muted">
              {targetRoundId ? (
                <>
                  Pick the group each one joins. Leave a group blank to keep it where it is.
                  <br />
                  Only a student who still has a level left in their package moves. Anyone whose package is finished
                  stays where they are, and you get their names at the end.
                </>
              ) : (
                "Choose the new round above first."
              )}
            </p>

            {loadError ? (
              <Alert type="error" showIcon message="Couldn't load the groups" description={errorText(loadError)} />
            ) : loading ? (
              <div className="grid place-items-center py-10">
                <Spin />
              </div>
            ) : oldGroups.length === 0 ? (
              <Empty description="This round has no groups" />
            ) : targetRoundId && newGroups.length === 0 ? (
              <Alert
                type="warning"
                showIcon
                message="The new round has no groups yet"
                description="Create the groups in that round first, then come back here."
              />
            ) : (
              <Table
                size="small"
                columns={columns}
                dataSource={oldGroups}
                rowKey="group_id"
                pagination={false}
                scroll={{ x: "max-content" }}
              />
            )}
          </>
        )}
      </Drawer>

      <Modal
        title="Confirm the upgrade"
        open={confirmOpen}
        onCancel={() => setConfirmOpen(false)}
        footer={[
          <Button key="cancel" onClick={() => setConfirmOpen(false)} disabled={upgrade.isPending}>
            Cancel
          </Button>,
          <Button key="go" type="primary" loading={upgrade.isPending} onClick={handleSubmit}>
            Yes, move them
          </Button>,
        ]}
      >
        <p className="mb-3 text-sm text-ink">
          Up to {plural(studentsMoving, "student")} will move into {targetRound?.round_name}. Anyone whose package has
          no level left is skipped, and listed for you afterwards.
        </p>
        <div className="max-h-64 overflow-y-auto">
          {plan.map((row) => (
            <div key={row.oldGroup.group_id} className="flex items-center gap-2 border-b border-line py-1.5 text-[13px]">
              <span className="flex-1">
                {row.oldGroup.group_name} <span className="text-muted">({plural(row.students, "student")})</span>
              </span>
              <ArrowRight size={14} className="text-slate-400" />
              <span className="flex-1 text-right">{groupLabel(row.newGroup)}</span>
            </div>
          ))}
        </div>
      </Modal>
    </>
  );
}
