// Old /teckets and /teckets/:id.
export default [
  { path: "tickets", load: () => import("./TicketsPage") },
  { path: "tickets/:ticketId", load: () => import("./TicketDetailsPage") },
];
