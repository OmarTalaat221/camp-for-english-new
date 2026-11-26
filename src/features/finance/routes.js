export default [
  { path: "finance/expenses", load: () => import("./ExpensesPage") },
  { path: "finance/refunds", load: () => import("./RefundsPage") },
  { path: "finance/debtors", load: () => import("./DebtorsPage") },
  { path: "finance/branch-payments", load: () => import("./BranchPaymentsPage") },
  { path: "finance/branch-payments/:branchId", load: () => import("./BranchPaymentDetailsPage") },
];
