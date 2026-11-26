import { useQuery } from "@tanstack/react-query";
import { get, rows } from "@/lib/http";

const num = (v) => Number(v) || 0;

// Per-branch counts, and the totals across every branch.
export const useBranchStats = () =>
  useQuery({
    queryKey: ["overview", "branch-stats"],
    staleTime: 60 * 1000,
    queryFn: async ({ signal }) => {
      const branches = rows(await get("/admin/dashboard/new_counted_data.php", undefined, { signal })).map((b) => ({
        ...b,
        total_students: num(b.total_students),
        total_groups: num(b.total_groups),
        active_groups: num(b.active_groups),
        finished_groups: num(b.finished_groups),
      }));
      const totals = branches.reduce(
        (acc, b) => ({
          students: acc.students + b.total_students,
          groups: acc.groups + b.total_groups,
          active: acc.active + b.active_groups,
          finished: acc.finished + b.finished_groups,
        }),
        { branches: branches.length, students: 0, groups: 0, active: 0, finished: 0 }
      );
      return { branches, totals };
    },
  });
