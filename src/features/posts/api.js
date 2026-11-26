import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post, rows } from "@/lib/http";
import { uploadMedia } from "@/lib/media";

// add_post.php splits `post_images` on this exact, lower-case marker. It is
// not the "**CAMP**" used by instructions in @/lib/media.
export const POST_IMAGES_SEP = "**camp**";

export const isHidden = (p) => String(p?.hidden) === "1";

// Every post with its images. There is no single-post endpoint, so the post
// page reads this list too (as the old dashboard did) and picks its post.
export const usePosts = () =>
  useQuery({
    queryKey: ["posts"],
    queryFn: async ({ signal }) => rows(await get("/admin/content/select_posts.php", undefined, { signal })),
  });

export const usePost = (postId) => {
  const query = usePosts();
  const post_ = (query.data || []).find((p) => String(p.post_id) === String(postId));
  return { ...query, post: post_ };
};

const usePostMutation = (fn) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["posts"] }),
  });
};

// Uploads every image first; the post is only created when all of them made
// it. (The old screen dropped a failed image without saying so.)
export const useAddPost = () =>
  usePostMutation(async ({ text, files }) => {
    const urls = await Promise.all(files.map((f) => uploadMedia("image", f)));
    return post("/admin/content/add_post.php", {
      post_text: text,
      post_images: urls.join(POST_IMAGES_SEP),
    });
  });

export const useEditPost = () =>
  usePostMutation(({ postId, text }) => post("/admin/content/edit_post.php", { post_id: postId, post_text: text }));

// The endpoint flips the flag: visible becomes hidden and back.
export const useToggleHidden = () =>
  usePostMutation((postId) => post("/admin/content/show_hide_post.php", { post_id: postId }));

export const useDeletePost = () =>
  usePostMutation((postId) => post("/admin/content/delete_post.php", { post_id: postId }));

export const useAddPostImage = () =>
  usePostMutation(async ({ postId, file }) => {
    const url = await uploadMedia("image", file);
    return post("/admin/content/add_image_post.php", { post_id: postId, image_link: url });
  });

export const useDeletePostImage = () =>
  usePostMutation((imageId) => post("/admin/content/delete_post_image.php", { image_id: imageId }));
