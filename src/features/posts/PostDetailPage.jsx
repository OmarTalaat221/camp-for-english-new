import { useState } from "react";
import { useParams } from "react-router-dom";
import { App, Button, Empty, Image, Skeleton } from "antd";
import { Eye, EyeOff, ImagePlus, Trash2 } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { errorText } from "@/lib/http";
import { textDir } from "@/lib/format";
import { isHidden, useDeletePostImage, usePost } from "./api";
import { AddImageModal } from "./PostModals";

export default function PostDetailPage() {
  const { postId } = useParams();
  const { message, modal } = App.useApp();
  const { post, isLoading, error } = usePost(postId);
  const removeImage = useDeletePostImage();
  const [adding, setAdding] = useState(false);

  const images = post?.images || [];
  const crumbs = [{ label: "Posts", to: "/posts" }, { label: `Post #${postId}` }];

  const confirmDelete = (img) =>
    modal.confirm({
      title: "Delete this image?",
      content: (
        <div className="mt-2">
          <img src={img.image} alt="" className="h-36 w-36 rounded-lg object-cover" />
          <p className="mt-2 text-sm text-muted">It is removed from the post. This can't be undone.</p>
        </div>
      ),
      okText: "Delete image",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await removeImage.mutateAsync(img.image_id);
          // The endpoint's own success text says "edited".
          message.success("Image deleted");
        } catch (err) {
          message.error(errorText(err) || "The image wasn't deleted.");
        }
      },
    });

  if (isLoading) {
    return (
      <>
        <PageHeader title="Post" crumbs={crumbs} back="/posts" />
        <div className="card p-6">
          <Skeleton active paragraph={{ rows: 4 }} />
        </div>
      </>
    );
  }

  if (!post) {
    return (
      <>
        <PageHeader title="Post" crumbs={crumbs} back="/posts" />
        <div className="card p-10">
          {error ? (
            <p className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</p>
          ) : (
            <Empty description="This post doesn't exist or was deleted." />
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={`Post #${post.post_id}`}
        subtitle={`${images.length} ${images.length === 1 ? "image" : "images"}`}
        crumbs={crumbs}
        back="/posts"
        actions={
          <Button type="primary" icon={<ImagePlus size={16} />} onClick={() => setAdding(true)}>
            Add image
          </Button>
        }
      />

      <div className="card overflow-hidden">
        <div className="border-b border-line p-4 sm:p-5">
          <div className="mb-2 flex items-center gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wide text-muted">Post text</h2>
            {isHidden(post) ? (
              <Pill tone="slate">
                <EyeOff size={11} /> Hidden
              </Pill>
            ) : (
              <Pill tone="green">
                <Eye size={11} /> Visible
              </Pill>
            )}
          </div>
          <p className="whitespace-pre-wrap text-[15px] text-ink" dir={textDir(post.post_text)}>
            {post.post_text || "-"}
          </p>
        </div>

        {error && (
          <div className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorText(error)}</div>
        )}

        <div className="p-4 sm:p-5">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">Images</h2>
          {images.length === 0 ? (
            <Empty description="This post has no images yet.">
              <Button icon={<ImagePlus size={15} />} onClick={() => setAdding(true)}>
                Add image
              </Button>
            </Empty>
          ) : (
            <Image.PreviewGroup items={images.map((i) => i.image)}>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {images.map((img) => (
                  <div
                    key={img.image_id}
                    className="group relative overflow-hidden rounded-xl border border-line bg-surface"
                  >
                    <Image src={img.image} alt="" width="100%" height={200} className="object-cover" />
                    <Button
                      danger
                      size="small"
                      icon={<Trash2 size={14} />}
                      className="!absolute right-2 top-2 shadow-sm"
                      onClick={() => confirmDelete(img)}
                      aria-label="Delete image"
                    >
                      Delete
                    </Button>
                  </div>
                ))}
              </div>
            </Image.PreviewGroup>
          )}
        </div>
      </div>

      <AddImageModal open={adding} postId={post.post_id} onClose={() => setAdding(false)} />
    </>
  );
}
