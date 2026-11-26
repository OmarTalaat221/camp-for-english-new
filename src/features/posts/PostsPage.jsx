import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { App, Button, Dropdown, Image, Input, Select, Table } from "antd";
import { Eye, EyeOff, MoreVertical, Plus, Search } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { errorText } from "@/lib/http";
import { textDir } from "@/lib/format";
import { isHidden, useDeletePost, usePosts, useToggleHidden } from "./api";
import { AddPostModal, EditPostModal } from "./PostModals";

const VISIBILITY = [
  { value: "visible", label: "Visible" },
  { value: "hidden", label: "Hidden" },
];

export default function PostsPage() {
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  const [params, setParams] = useSearchParams();
  const search = params.get("q") || "";
  const visibility = params.get("visibility") || "";
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);

  const { data: posts = [], isLoading, isFetching, error } = usePosts();
  const toggle = useToggleHidden();
  const remove = useDeletePost();

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts
      .filter((p) => !q || `${p.post_id} ${p.post_text || ""}`.toLowerCase().includes(q))
      .filter((p) => !visibility || (visibility === "hidden") === isHidden(p))
      .sort((a, b) => Number(b.post_id) - Number(a.post_id));
  }, [posts, search, visibility]);

  const filtersActive = !!(search || visibility);

  const confirmToggle = (p) => {
    const hidden = isHidden(p);
    modal.confirm({
      title: hidden ? "Show this post?" : "Hide this post?",
      content: (
        <p className="text-sm">
          {hidden ? "Students will see it again." : "Students won't see it until you show it again."}
          <br />
          <b dir="auto">{p.post_text}</b>
        </p>
      ),
      okText: hidden ? "Show post" : "Hide post",
      onOk: async () => {
        try {
          const res = await toggle.mutateAsync(p.post_id);
          message.success(res?.message || (hidden ? "Post shown" : "Post hidden"));
        } catch (err) {
          message.error(errorText(err));
        }
      },
    });
  };

  const confirmDelete = (p) =>
    modal.confirm({
      title: "Delete this post?",
      content: (
        <div className="text-sm">
          <p>The post and all its images are removed. This can't be undone.</p>
          <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-red-800" dir="auto">
            #{p.post_id} · {p.post_text}
          </p>
        </div>
      ),
      okText: "Delete post",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await remove.mutateAsync(p.post_id);
          message.success(res?.message || "Post deleted");
        } catch (err) {
          message.error(errorText(err) || "The post wasn't deleted.");
        }
      },
    });

  const onMenu = (p, key) =>
    ({
      edit: () => setEditing(p),
      toggle: () => confirmToggle(p),
      delete: () => confirmDelete(p),
    })[key]?.();

  const columns = [
    {
      title: "Post",
      key: "post",
      render: (_, p) => (
        <div className="min-w-56">
          <Link
            to={`/posts/${p.post_id}`}
            className="line-clamp-2 font-semibold text-ink hover:text-teal-900"
            dir={textDir(p.post_text)}
          >
            {p.post_text || "Untitled post"}
          </Link>
          <div className="mt-0.5 text-xs text-muted">#{p.post_id}</div>
        </div>
      ),
    },
    {
      title: "Images",
      key: "images",
      width: 200,
      render: (_, p) => {
        const images = p.images || [];
        if (!images.length) return <span className="text-xs text-muted">No images</span>;
        return (
          <Image.PreviewGroup items={images.map((i) => i.image)}>
            <div className="flex items-center gap-1.5">
              {images.slice(0, 3).map((img) => (
                <Image
                  key={img.image_id}
                  src={img.image}
                  width={40}
                  height={40}
                  className="rounded-md object-cover"
                  alt=""
                />
              ))}
              {images.length > 3 && <span className="text-xs font-semibold text-muted">+{images.length - 3}</span>}
            </div>
          </Image.PreviewGroup>
        );
      },
    },
    {
      title: "Visibility",
      key: "hidden",
      width: 130,
      render: (_, p) =>
        isHidden(p) ? (
          <Pill tone="slate">
            <EyeOff size={11} /> Hidden
          </Pill>
        ) : (
          <Pill tone="green">
            <Eye size={11} /> Visible
          </Pill>
        ),
    },
    {
      title: "",
      key: "actions",
      width: 140,
      align: "right",
      render: (_, p) => (
        <div className="flex items-center justify-end gap-1.5">
          <Button size="small" onClick={() => navigate(`/posts/${p.post_id}`)}>
            View
          </Button>
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [
                { key: "edit", label: "Edit text" },
                { key: "toggle", label: isHidden(p) ? "Show post" : "Hide post" },
                { type: "divider" },
                { key: "delete", label: "Delete post", danger: true },
              ],
              onClick: ({ key }) => onMenu(p, key),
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
        title="Posts"
        subtitle={posts.length ? `${posts.length} ${posts.length === 1 ? "post" : "posts"}` : " "}
        actions={
          <Button type="primary" icon={<Plus size={16} />} onClick={() => setAdding(true)}>
            Add post
          </Button>
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:p-4">
          <Input
            allowClear
            className="w-full sm:!w-72"
            prefix={<Search size={15} className="text-muted" />}
            placeholder="Search posts"
            value={search}
            onChange={(e) => setParam("q", e.target.value)}
          />
          <div className="hidden flex-1 lg:block" />
          <Select
            allowClear
            className="min-w-40 flex-1 sm:flex-none"
            placeholder="Visibility: all"
            value={visibility || undefined}
            onChange={(v) => setParam("visibility", v || "")}
            options={VISIBILITY.map((o) => ({ value: o.value, label: `Visibility: ${o.label}` }))}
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
          rowKey="post_id"
          columns={columns}
          dataSource={visible}
          loading={isLoading || (isFetching && !posts.length)}
          rowClassName={(p) => (isHidden(p) ? "row-finished" : "")}
          scroll={{ x: 720 }}
          locale={{ emptyText: filtersActive ? "No posts match these filters" : "No posts yet" }}
          pagination={{
            defaultPageSize: 10,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50, 100],
            showTotal: (total) => `${total} ${total === 1 ? "post" : "posts"}`,
            className: "!px-4",
          }}
        />
      </div>

      <AddPostModal open={adding} onClose={() => setAdding(false)} />
      <EditPostModal post={editing} onClose={() => setEditing(null)} />
    </>
  );
}
