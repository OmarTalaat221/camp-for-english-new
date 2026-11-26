import { useMemo, useState } from "react";
import { App, Button, Input, Table } from "antd";
import { Search } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { errorText } from "@/lib/http";
import { isActiveTrack, useSetTrackStatus, useTracks } from "./api";

// Tracks (Adult, Kids, ...). The backend no longer lets anyone add a track
// (add_track.php always answers "tracks available only adult and kids"), and
// the old screen had its Add button commented out, so this screen only lists
// the tracks and switches each one on or off.
export default function TracksPage() {
  const { message, modal } = App.useApp();
  const { data: tracks = [], isLoading, isFetching, error } = useTracks();
  const setStatus = useSetTrackStatus();
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState(null);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? tracks.filter((t) => `${t.name} ${t.id}`.toLowerCase().includes(q)) : tracks;
  }, [tracks, search]);

  const activeCount = tracks.filter(isActiveTrack).length;

  const confirmToggle = (track) => {
    const active = isActiveTrack(track);
    modal.confirm({
      title: active ? `Deactivate ${track.name}?` : `Activate ${track.name}?`,
      content: active
        ? "It stops being offered when a new group is created."
        : "It can be chosen again when a new group is created.",
      okText: active ? "Deactivate" : "Activate",
      okButtonProps: { danger: active },
      onOk: async () => {
        setBusyId(track.id);
        try {
          const res = await setStatus.mutateAsync({ trackId: track.id, active: !active });
          message.success(res?.message || "Track updated");
        } catch (err) {
          message.error(errorText(err));
        } finally {
          setBusyId(null);
        }
      },
    });
  };

  const columns = [
    {
      title: "Track",
      key: "track",
      render: (_, t) => (
        <div>
          <div className="font-semibold text-ink">{t.name}</div>
          <div className="mt-0.5 text-xs text-muted">#{t.id}</div>
        </div>
      ),
    },
    {
      title: "Status",
      key: "status",
      width: 160,
      render: (_, t) => (isActiveTrack(t) ? <Pill tone="green">Active</Pill> : <Pill tone="red">Inactive</Pill>),
    },
    {
      title: "",
      key: "actions",
      width: 140,
      align: "right",
      render: (_, t) => (
        <Button size="small" loading={busyId === t.id} danger={isActiveTrack(t)} onClick={() => confirmToggle(t)}>
          {isActiveTrack(t) ? "Deactivate" : "Activate"}
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Tracks"
        subtitle={tracks.length ? `${tracks.length} tracks, ${activeCount} active` : " "}
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Input
            allowClear
            className="w-full sm:!w-64"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search tracks"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {error && <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>}

        <Table
          className="camp-table"
          rowKey="id"
          columns={columns}
          dataSource={visible}
          loading={isLoading || (isFetching && !tracks.length)}
          pagination={visible.length > 20 ? { pageSize: 20, className: "!px-4" } : false}
          locale={{ emptyText: search ? "No tracks match this search" : "No tracks yet" }}
        />
      </div>
    </>
  );
}
