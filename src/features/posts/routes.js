export default [
  { path: "posts", load: () => import("./PostsPage") },
  { path: "posts/:postId", load: () => import("./PostDetailPage") },
];
