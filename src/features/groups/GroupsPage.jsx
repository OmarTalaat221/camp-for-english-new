import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { App, Button, Dropdown, Input, Popover, Segmented, Select, Table } from "antd";
import {
  CalendarCheck,
  ChevronDown,
  FileText,
  Layers,
  ListFilter,
  MessageCircle,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";
import PageHeader from "@/components/PageHeader";
import QuickAction from "@/components/QuickAction";
import { Pill, Unassigned, isUnassigned } from "@/components/Badges";
import { AvatarStack } from "@/components/StudentAvatar";
import { useAuth } from "@/features/auth/AuthContext";
import { can, ROLE, roleOf } from "@/features/auth/roles";
import { useGroupsPreview } from "@/features/v2/api";
import { dateRange, daysLabel, time12 } from "@/lib/format";
import { errorText } from "@/lib/http";
import { useDebounced } from "@/lib/useDebounced";
import { useDeleteGroup, useGroupOptions, useGroups } from "./api";
import {
  AssignLevelModal,
  AssignStudentModal,
  GroupAdminsModal,
  GroupFormModal,
  GroupLevelsModal,
  NotificationModal,
} from "./GroupModals";

const unique = (list) =>
  [...new Set(list.map((v) => (v == null ? "" : String(v).trim())).filter((v) => v && !isUnassigned(v)))].sort((a, b) =>
    a.localeCompare(b)
  );

// Filters, tab, page and sort all live in the URL, so a filtered list can be
// shared, refreshed or returned to with the back button.
function useListState() {
  const [params, setParams] = useSearchParams();
  const state = {
    roundId: params.get("round_id") || "",
    page: Number(params.get("page")) || 1,
    limit: Number(params.get("limit")) || 10,
    status: params.get("status") || "all",
    search: params.get("q") || "",
    branch: params.get("branch") || "",
    round: params.get("round") || "",
    instructor: params.get("instructor") || "",
    sortField: params.get("sort") || "",
    sortOrder: params.get("order") || "",
  };
  const update = (patch, { resetPage = true } = {}) => {
    const next = { ...state, ...(resetPage ? { page: 1 } : {}), ...patch };
    const p = new URLSearchParams();
    const put = (k, v, skip) => v && v !== skip && p.set(k, String(v));
    put("round_id", next.roundId);
    put("page", next.page, 1);
    put("limit", next.limit, 10);
    put("status", next.status, "all");
    put("q", next.search);
    put("branch", next.branch);
    put("round", next.round);
    put("instructor", next.instructor);
    put("sort", next.sortField);
    put("order", next.sortOrder);
    setParams(p, { replace: true });
  };
  return [state, update];
}

export default function GroupsPage() {
  const { admin } = useAuth();
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  const [state, update] = useListState();
  const [searchText, setSearchText] = useState(state.search);
  const debouncedSearch = useDebounced(searchText);
  const [dialog, setDialog] = useState({ type: null, group: null });
  const open = (type, group = null) => setDialog({ type, group });
  const close = () => setDialog({ type: null, group: null });

  // Typing settles into the URL, which drives the query.
  useEffect(() => {
    if (debouncedSearch !== state.search) update({ search: debouncedSearch });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const { data, isFetching, error } = useGroups(state);
  const { data: options = [] } = useGroupOptions();
  const groups = data?.rows || [];
  const groupIds = useMemo(() => groups.map((g) => Number(g.group_id)), [groups]);
  const { data: faces = {} } = useGroupsPreview(groupIds);
  const remove = useDeleteGroup();

  const branchOptions = useMemo(() => unique(options.map((o) => o.branch_name)), [options]);
  const roundOptions = useMemo(() => unique(options.map((o) => o.round_name)), [options]);
  const instructorOptions = useMemo(() => unique(options.map((o) => o.instructor_name)), [options]);

  const showQuick = can(admin, "group.quickActions");
  const showAdmin = can(admin, "group.adminMenu");
  // A teacher only sees their own groups, so the Instructor column would
  // repeat their own name on every row; the space goes to the quick actions.
  const showInstructor = roleOf(admin) !== ROLE.teacher;
  const filtersActive = !!(state.search || state.branch || state.round || state.instructor || state.sortField);

  const confirmDelete = (group) =>
    modal.confirm({
      title: `Delete ${group.group_name}?`,
      content: "The group and its schedule are removed. This can't be undone.",
      okText: "Delete group",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await remove.mutateAsync(group.group_id);
          message.success(res?.message || "Group deleted");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  const adminMenu = (group) => {
    const items = [];
    // Someone without the quick buttons still needs a way into the group.
    if (!showQuick) {
      items.push(
        { key: "students", label: "Students", icon: <Users size={15} /> },
        // Brief section 06: "Group's Students / Sessions" read as "Students / Attendance".
        { key: "sessions", label: "Attendance", icon: <CalendarCheck size={15} /> },
        // The old row menu had Instructions for every role.
        { key: "instructions", label: "Instructions", icon: <FileText size={15} /> },
        { type: "divider" }
      );
    }
    items.push(
      { key: "assign-students", label: "Assign students" },
      { key: "staff", label: "Instructor & group admins" },
      { key: "notify", label: "Send notification" },
      { type: "divider" },
      { key: "assign-level", label: "Assign group to level" },
      { key: "levels", label: "Group levels" }
    );
    if (can(admin, "group.edit") || can(admin, "group.delete")) items.push({ type: "divider" });
    if (can(admin, "group.edit")) items.push({ key: "edit", label: "Edit group" });
    if (can(admin, "group.delete")) items.push({ key: "delete", label: "Delete group", danger: true });
    return items;
  };

  const onAdminMenu = (group, key) => {
    const go = {
      "assign-students": () => open("assign-students", group),
      staff: () => open("staff", group),
      notify: () => open("notify", group),
      "assign-level": () => open("assign-level", group),
      levels: () => open("levels", group),
      edit: () => open("edit", group),
      delete: () => confirmDelete(group),
      students: () => navigate(`/groups/${group.group_id}/students`, { state: { group } }),
      sessions: () => navigate(`/groups/${group.group_id}/sessions`, { state: { group } }),
      instructions: () => navigate(`/instructions?group_id=${group.group_id}`),
    };
    go[key]?.();
  };

  const columns = [
    {
      title: "Group & schedule",
      key: "group",
      render: (_, g) => {
        // `groups.time` holds the clock time ("14:00"); the days only drive
        // the session dates and are not stored. Older rows may hold a days
        // value, so both are read.
        const when = daysLabel(g.time) || time12(g.time);
        const schedule = [when, isUnassigned(g.branch_name) ? "" : g.branch_name]
          .filter(Boolean)
          .join(" • ");
        const level = g.group_levels?.level_name;
        return (
          <div className="min-w-44">
            <div className="flex flex-wrap items-center gap-1.5">
              {/* The internal id stays out of sight (brief 05.2); hovering shows it. */}
              <span className="font-semibold leading-5 text-ink" title={`Group #${g.group_id}`}>
                {g.group_name}
              </span>
              {Number(g.finished) === 1 && <Pill tone="red">Finished</Pill>}
            </div>
            {/* Schedule, branch and level share one line so a row stays
                around the brief's 56-64px height. */}
            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted">
              <span>{schedule || "No schedule set"}</span>
              {!isUnassigned(level) && (
                <Pill tone="teal">
                  <Layers size={11} /> {level}
                </Pill>
              )}
            </div>
          </div>
        );
      },
    },
    showInstructor && {
      title: "Instructor",
      dataIndex: "instructor_name",
      render: (v) =>
        isUnassigned(v) ? <Unassigned /> : <span className="block max-w-[140px] font-medium leading-snug text-ink">{v}</span>,
    },
    {
      title: "Round & dates",
      key: "round",
      sorter: true,
      sortOrder: state.sortField === "start_time" ? state.sortOrder || null : null,
      render: (_, g) => (
        <div className="whitespace-nowrap">
          <div className="font-medium text-ink">{isUnassigned(g.round_name) ? <Unassigned /> : g.round_name}</div>
          <div className="mt-0.5 text-xs text-muted">{dateRange(g.start_time, g.end_time)}</div>
        </div>
      ),
    },
    {
      title: "Students",
      dataIndex: "total_students",
      render: (v, g) => (
        <div className="whitespace-nowrap">
          <div className="font-semibold leading-5 text-ink">
            {Number(v) || 0} <span className="font-normal text-muted">{Number(v) === 1 ? "student" : "students"}</span>
          </div>
          <div className="mt-0.5">
            <AvatarStack people={faces[String(g.group_id)] || []} total={Number(v) || 0} />
          </div>
        </div>
      ),
    },
    {
      title: "Quick actions",
      key: "actions",
      render: (_, g) => (
        <div className="flex flex-wrap items-center gap-1 min-[1360px]:flex-nowrap">
          {showQuick && (
            <>
              <QuickAction tone="attendance" icon={CalendarCheck} to={`/groups/${g.group_id}/sessions`} state={{ group: g }}>
                Attendance
              </QuickAction>
              <QuickAction tone="instructions" icon={FileText} to={`/instructions?group_id=${g.group_id}`}>
                Instructions
              </QuickAction>
              <QuickAction tone="students" icon={Users} to={`/groups/${g.group_id}/students`} state={{ group: g }}>
                Students
              </QuickAction>
              <QuickAction tone="chat" icon={MessageCircle} to={`/chats?group_id=${g.group_id}`}>
                Chat
              </QuickAction>
            </>
          )}
          {showAdmin && (
            <Dropdown
              trigger={["click"]}
              menu={{ items: adminMenu(g), onClick: ({ key }) => onAdminMenu(g, key) }}
            >
              <Button size="small" className="!h-7 !rounded-lg !px-2 !text-[12px] !font-semibold !text-slate-700">
                Admin <ChevronDown size={14} />
              </Button>
            </Dropdown>
          )}
        </div>
      ),
    },
  ].filter(Boolean);

  const total = data?.total || 0;
  const from = total ? (state.page - 1) * state.limit + 1 : 0;
  const to = Math.min(state.page * state.limit, total);

  const moreFilters = (
    <div className="w-64">
      <p className="mb-1.5 text-xs font-semibold text-muted">Instructor</p>
      <Select
        allowClear
        showSearch
        className="w-full"
        placeholder="Any instructor"
        value={state.instructor || undefined}
        onChange={(v) => update({ instructor: v || "" })}
        options={instructorOptions.map((v) => ({ value: v, label: v }))}
      />
    </div>
  );

  return (
    <>
      <PageHeader
        title={state.roundId ? "Groups in this round" : "Groups"}
        subtitle={total ? `${total} ${state.status === "all" ? "" : state.status + " "}groups` : " "}
        actions={
          state.roundId && (
            <Button onClick={() => update({ roundId: "" })} icon={<X size={15} />}>
              Show all rounds
            </Button>
          )
        }
      />

      <div className="card overflow-hidden">
        {/* Toolbar (brief 05.2): tabs, one search, branch and round, more filters. */}
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Segmented
            value={state.status}
            onChange={(v) => update({ status: v })}
            options={[
              { value: "all", label: "All" },
              { value: "current", label: "Current" },
              { value: "finished", label: "Finished" },
            ]}
          />
          <Input
            allowClear
            className="w-full sm:!w-64"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search groups"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
          <div className="hidden flex-1 lg:block" />
          <Select
            allowClear
            showSearch
            className="min-w-36 flex-1 sm:flex-none"
            placeholder="Branch: all"
            value={state.branch || undefined}
            onChange={(v) => update({ branch: v || "" })}
            options={branchOptions.map((v) => ({ value: v, label: `Branch: ${v}` }))}
          />
          <Select
            allowClear
            showSearch
            className="min-w-36 flex-1 sm:flex-none"
            placeholder="Round: all"
            value={state.round || undefined}
            onChange={(v) => update({ round: v || "" })}
            options={roundOptions.map((v) => ({ value: v, label: `Round: ${v}` }))}
          />
          <Popover trigger="click" placement="bottomRight" content={moreFilters}>
            <Button
              icon={<ListFilter size={16} />}
              className={state.instructor ? "!border-brand-400 !text-brand-600" : ""}
              aria-label="More filters"
            />
          </Popover>
          {filtersActive && (
            <Button
              type="text"
              onClick={() => {
                setSearchText("");
                update({ search: "", branch: "", round: "", instructor: "", sortField: "", sortOrder: "" });
              }}
            >
              Clear
            </Button>
          )}
          {/* The brief puts the orange "+ Create Group" at the right end of
              this toolbar, next to the filters. */}
          {can(admin, "group.create") && (
            <Button type="primary" icon={<Plus size={16} />} onClick={() => open("create")}>
              Create group
            </Button>
          )}
        </div>

        {error && (
          <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>
        )}

        <Table
          className="camp-table camp-table-tight"
          rowKey="group_id"
          columns={columns}
          dataSource={groups}
          loading={isFetching}
          rowClassName={(g) => (Number(g.finished) === 1 ? "row-finished" : "")}
          scroll={{ x: 960 }}
          locale={{ emptyText: filtersActive ? "No groups match these filters" : "No groups yet" }}
          onChange={(_, __, sorter, { action }) => {
            // antd calls this for page changes too, right after
            // pagination.onChange; answering those here reset the page to 1.
            if (action !== "sort") return;
            const order = sorter?.order || "";
            update({ sortField: order ? "start_time" : "", sortOrder: order });
          }}
          pagination={{
            current: state.page,
            pageSize: state.limit,
            total,
            showSizeChanger: true,
            pageSizeOptions: [5, 10, 20, 50, 100],
            showTotal: () => `Showing ${from}–${to} of ${total} groups`,
            onChange: (page, limit) =>
              limit !== state.limit ? update({ limit }) : update({ page }, { resetPage: false }),
            className: "!px-4",
          }}
        />
      </div>

      <GroupFormModal open={dialog.type === "create" || dialog.type === "edit"} group={dialog.type === "edit" ? dialog.group : null} onClose={close} />
      <NotificationModal group={dialog.type === "notify" ? dialog.group : null} onClose={close} />
      <GroupLevelsModal group={dialog.type === "levels" ? dialog.group : null} onClose={close} />
      <AssignLevelModal group={dialog.type === "assign-level" ? dialog.group : null} onClose={close} />
      <AssignStudentModal group={dialog.type === "assign-students" ? dialog.group : null} onClose={close} />
      <GroupAdminsModal group={dialog.type === "staff" ? dialog.group : null} onClose={close} />
    </>
  );
}
