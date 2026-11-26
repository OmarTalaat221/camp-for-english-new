export default [
  { path: "branches/:branchId/rounds", load: () => import("./RoundsPage") },
  // Old /roundes/:round_id/upgrade (UpgradeStudentRound): pair groups one by one.
  { path: "rounds/:roundId/upgrade", load: () => import("./UpgradeGroupsPage") },
  // Old /roundes/:round_id/upgrade-round (UpgradeRounds): automatic next-level pairing.
  { path: "rounds/:roundId/upgrade-round", load: () => import("./AutoUpgradePage") },
];
