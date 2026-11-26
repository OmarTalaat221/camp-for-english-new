export default [
  { path: "notes", load: () => import("./NotesPage") },
  { path: "feedback", load: () => import("./FeedbackPage") },
  { path: "feedback/place-rate", load: () => import("./PlaceRatePage") },
];
