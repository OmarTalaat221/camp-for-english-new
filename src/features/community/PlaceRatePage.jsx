import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Button, Rate, Select, Table } from "antd";
import PageHeader from "@/components/PageHeader";
import { dateShort } from "@/lib/format";
import { errorText } from "@/lib/http";
import SearchBox from "./SearchBox";
import { usePlaceRatings } from "./api";
import { useUrlState } from "./useUrlState";

const ASPECTS = [
  { key: "place_rating", label: "Place" },
  { key: "receptionist_rating", label: "Reception" },
  { key: "recommend_rating", label: "Would recommend" },
];

const DEFAULTS = { q: "", low: "", page: 1, limit: 20 };

const Stars = ({ value }) => {
  const n = parseInt(value, 10);
  return n > 0 ? <Rate disabled value={n} className="!text-sm whitespace-nowrap" /> : <span className="text-muted">-</span>;
};

const avg = (list, key) => {
  const nums = list.map((r) => Number(r[key])).filter((n) => n > 0);
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
};

export default function PlaceRatePage() {
  const [state, update] = useUrlState(DEFAULTS);
  const { data: ratings = [], isLoading, error } = usePlaceRatings();

  const visible = useMemo(() => {
    const q = state.q.trim().toLowerCase();
    return ratings
      .filter((r) => !state.low || ASPECTS.some((a) => Number(r[a.key]) > 0 && Number(r[a.key]) <= Number(state.low)))
      .filter((r) => {
        if (!q) return true;
        const s = r.student_data || {};
        return `${s.name || ""} ${s.email || ""} ${s.phone || ""} ${s.student_id || ""}`.toLowerCase().includes(q);
      });
  }, [ratings, state.q, state.low]);

  const filtersActive = !!(state.q || state.low);

  const columns = [
    {
      title: "Student",
      key: "student",
      render: (_, r) => {
        const s = r.student_data || {};
        if (!s.student_id) return <span className="text-muted">Deleted student</span>;
        return (
          <Link to={`/students/${s.student_id}`} className="block min-w-44 hover:text-teal-900">
            <div className="font-semibold text-ink" dir="auto">
              {s.name}
            </div>
            <div className="text-xs text-muted">{[s.phone, s.email].filter(Boolean).join(" · ") || `#${s.student_id}`}</div>
          </Link>
        );
      },
    },
    ...ASPECTS.map((a) => ({
      title: a.label,
      dataIndex: a.key,
      width: 150,
      render: (v) => <Stars value={v} />,
    })),
    {
      title: "Date",
      dataIndex: "created_at",
      width: 130,
      // The old table had an ID column; it sits under the date here.
      render: (v, r) => (
        <div className="whitespace-nowrap">
          <div>{dateShort(v)}</div>
          <div className="text-xs text-muted">#{r.student_rating_place_id}</div>
        </div>
      ),
    },
  ];

  const total = visible.length;
  const from = total ? (state.page - 1) * state.limit + 1 : 0;
  const to = Math.min(state.page * state.limit, total);

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Feedback", to: "/feedback" }, { label: "Place rate" }]}
        title="Place ratings"
        subtitle={ratings.length ? `${ratings.length} students rated their branch` : " "}
      />

      {ratings.length > 0 && (
        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          {ASPECTS.map((a) => {
            const v = avg(ratings, a.key);
            return (
              <div key={a.key} className="card px-4 py-3">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{a.label}</p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="text-lg font-bold tabular-nums text-teal-900">{v.toFixed(1)}</span>
                  <Rate disabled allowHalf value={Math.round(v * 2) / 2} className="!text-sm" />
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <SearchBox value={state.q} onSearch={(q) => update({ q })} placeholder="Search name, phone or email" />
          <div className="hidden flex-1 lg:block" />
          <Select
            allowClear
            className="min-w-52 flex-1 sm:flex-none"
            placeholder="Any rating"
            value={state.low || undefined}
            onChange={(v) => update({ low: v || "" })}
            options={[
              { value: "2", label: "Any score of 2 ★ or less" },
              { value: "3", label: "Any score of 3 ★ or less" },
            ]}
          />
          {filtersActive && (
            <Button type="text" onClick={() => update({ q: "", low: "" })}>
              Clear
            </Button>
          )}
        </div>

        {error && (
          <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>
        )}

        <Table
          className="camp-table"
          rowKey="student_rating_place_id"
          columns={columns}
          dataSource={visible}
          loading={isLoading}
          scroll={{ x: 860 }}
          locale={{ emptyText: filtersActive ? "No ratings match these filters" : "No ratings yet" }}
          pagination={{
            current: state.page,
            pageSize: state.limit,
            total,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50, 100],
            showTotal: () => `Showing ${from}–${to} of ${total}`,
            onChange: (page, limit) => (limit !== state.limit ? update({ limit }) : update({ page })),
            className: "!px-4",
          }}
        />
      </div>
    </>
  );
}
