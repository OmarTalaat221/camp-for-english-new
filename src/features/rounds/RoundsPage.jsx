import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { App, Button, Dropdown, Form, Input, Modal, Segmented, Table } from "antd";
import { ArrowUpRight, MoreVertical, Plus, Search, Users } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { useBranches, useRounds } from "@/features/common/lookups";
import { errorText } from "@/lib/http";
import { useAddRound, useDeleteRound, useEditRound, useFinishRound } from "./api";
import UpgradeRoundDrawer from "./UpgradeRoundDrawer";

const isFinished = (r) => String(r.finish) === "1";

function RoundFormModal({ open, round, branchId, onClose }) {
  const isEdit = !!round;
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const add = useAddRound(branchId);
  const edit = useEditRound(branchId);

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (round) form.setFieldsValue({ round_name: round.round_name });
  }, [open, round, form]);

  const submit = async () => {
    const { round_name } = await form.validateFields();
    const name = round_name.trim();
    try {
      const res = isEdit
        ? await edit.mutateAsync({ roundId: round.round_id, roundName: name })
        : await add.mutateAsync(name);
      message.success(res?.message || (isEdit ? "Round updated" : "Round added"));
      onClose();
    } catch (err) {
      message.error(errorText(err));
    }
  };

  return (
    <Modal
      open={open}
      title={isEdit ? `Rename ${round?.round_name}` : "Add round"}
      okText={isEdit ? "Save changes" : "Add round"}
      onOk={submit}
      confirmLoading={add.isPending || edit.isPending}
      onCancel={onClose}
      width={440}
      destroyOnClose
    >
      <Form form={form} layout="vertical" className="mt-4" onFinish={submit}>
        <Form.Item
          name="round_name"
          label="Round name"
          rules={[{ required: true, whitespace: true, message: "Please enter the round's name." }]}
        >
          <Input placeholder="e.g. Round 12" autoFocus />
        </Form.Item>
      </Form>
    </Modal>
  );
}

export default function RoundsPage() {
  const { branchId } = useParams();
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  const { data: branches = [] } = useBranches();
  const { data: rounds = [], isFetching, error } = useRounds(branchId);
  const finish = useFinishRound();
  const remove = useDeleteRound();

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [form, setForm] = useState({ open: false, round: null });
  const [upgradeRound, setUpgradeRound] = useState(null);

  const branch = branches.find((b) => String(b.branch_id) === String(branchId));
  const branchName = branch?.branch_name || `Branch #${branchId}`;

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rounds.filter((r) => {
      if (status === "open" && isFinished(r)) return false;
      if (status === "finished" && !isFinished(r)) return false;
      return !q || `${r.round_name} ${r.round_id}`.toLowerCase().includes(q);
    });
  }, [rounds, search, status]);

  const confirmFinish = (round) =>
    modal.confirm({
      title: `Finish ${round.round_name}?`,
      content: "The round is marked as finished. It no longer appears as a destination when upgrading students.",
      okText: "Finish round",
      onOk: async () => {
        try {
          const res = await finish.mutateAsync(round.round_id);
          message.success(res?.message || "Round finished");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  const confirmDelete = (round) =>
    modal.confirm({
      title: `Delete ${round.round_name}?`,
      content: "The round is removed. This can't be undone.",
      okText: "Delete round",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await remove.mutateAsync(round.round_id);
          message.success(res?.message || "Round deleted");
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });

  const menu = (round) => [
    { key: "edit", label: "Rename round" },
    isFinished(round)
      ? { key: "finished", label: "Already finished", disabled: true }
      : { key: "finish", label: "Finish round" },
    { type: "divider" },
    { key: "delete", label: "Delete round", danger: true },
  ];

  const onMenu = (round, key) =>
    ({
      edit: () => setForm({ open: true, round }),
      finish: () => confirmFinish(round),
      delete: () => confirmDelete(round),
    })[key]?.();

  const columns = [
    {
      title: "Round",
      key: "round",
      render: (_, r) => (
        <div className="min-w-40">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-ink">{r.round_name}</span>
            {isFinished(r) ? <Pill tone="red">Finished</Pill> : <Pill tone="green">Open</Pill>}
          </div>
          <div className="mt-0.5 text-xs text-muted">#{r.round_id}</div>
        </div>
      ),
    },
    {
      title: "Students",
      dataIndex: "total_students",
      width: 160,
      render: (v) => (
        <span className="whitespace-nowrap font-semibold text-ink">
          {Number(v) || 0} <span className="font-normal text-muted">{Number(v) === 1 ? "student" : "students"}</span>
        </span>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      width: 300,
      render: (_, r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="small" icon={<Users size={14} />} onClick={() => navigate(`/groups?round_id=${r.round_id}`)}>
            Groups
          </Button>
          <Button size="small" type="primary" icon={<ArrowUpRight size={14} />} onClick={() => setUpgradeRound(r)}>
            Upgrade
          </Button>
          <Dropdown trigger={["click"]} menu={{ items: menu(r), onClick: ({ key }) => onMenu(r, key) }}>
            <Button size="small" icon={<MoreVertical size={15} />} aria-label="More actions" />
          </Dropdown>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Rounds"
        subtitle={`${branchName} · ${rounds.length} ${rounds.length === 1 ? "round" : "rounds"}`}
        crumbs={[{ label: "Branches", to: "/branches" }, { label: branchName }, { label: "Rounds" }]}
        back="/branches"
        actions={
          <Button type="primary" icon={<Plus size={16} />} onClick={() => setForm({ open: true, round: null })}>
            Add round
          </Button>
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Segmented
            value={status}
            onChange={setStatus}
            options={[
              { value: "all", label: "All" },
              { value: "open", label: "Open" },
              { value: "finished", label: "Finished" },
            ]}
          />
          <Input
            allowClear
            className="w-full sm:!w-64"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search rounds"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {error && <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>}

        <Table
          className="camp-table"
          rowKey="round_id"
          columns={columns}
          dataSource={visible}
          loading={isFetching}
          rowClassName={(r) => (isFinished(r) ? "row-finished" : "")}
          scroll={{ x: 720 }}
          locale={{ emptyText: search || status !== "all" ? "No rounds match these filters" : "No rounds in this branch yet" }}
          pagination={{ pageSize: 20, hideOnSinglePage: true, className: "!px-4" }}
        />
      </div>

      <RoundFormModal
        open={form.open}
        round={form.round}
        branchId={branchId}
        onClose={() => setForm({ open: false, round: null })}
      />

      <UpgradeRoundDrawer
        open={!!upgradeRound}
        round={upgradeRound}
        branchId={branchId}
        onClose={() => setUpgradeRound(null)}
      />
    </>
  );
}
