// The groups × sessions sheet. downloadSheet (lib/excel) can only colour a
// whole row, and this sheet colours each session cell green (attendance
// taken) or red (not taken), so it builds its own workbook. exceljs is
// loaded only when someone exports, like lib/excel.
const HEADER_FILL = "FF0E4D49"; // brand teal, as lib/excel
const TAKEN_FILL = "FF1F7A45";
const MISSED_FILL = "FFD92D20";
const TAKEN = "✓";
const MISSED = "✗";

const thin = { style: "thin", color: { argb: "FFD0D5DD" } };

export async function exportAbsenceTable({ fileName, groups }) {
  const [{ default: ExcelJS }, { saveAs }] = await Promise.all([import("exceljs"), import("file-saver")]);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Absence Table");

  const maxSessions = Math.max(0, ...groups.map((g) => g.group_sessions?.length || 0));
  const columns = [
    { header: "#", key: "id", width: 10 },
    { header: "Group", key: "group_name", width: 40 },
    { header: "Round", key: "round_name", width: 20 },
    { header: "Instructor", key: "admin_name", width: 22 },
    { header: "Branch", key: "branch_name", width: 20 },
    { header: "Status", key: "status", width: 12 },
  ];
  for (let i = 1; i <= maxSessions; i += 1) {
    columns.push({ header: `Session ${i}`, key: `session_${i}`, width: 12 });
  }
  ws.columns = columns;

  const header = ws.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.alignment = { vertical: "middle", horizontal: "center" };
  header.height = 22;
  header.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
  });

  groups.forEach((g) => {
    const data = {
      id: g.group_id ?? g.id,
      group_name: g.group_name,
      round_name: g.round_name || "-",
      admin_name: g.admin_name || "Unassigned",
      branch_name: g.branch_name || "-",
      status: Number(g.finished) === 1 ? "Finished" : "Current",
    };
    for (let i = 0; i < maxSessions; i += 1) {
      const s = g.group_sessions?.[i];
      data[`session_${i + 1}`] = s ? (Number(s.take_absence) === 1 ? TAKEN : MISSED) : "-";
    }
    const row = ws.addRow(data);
    row.alignment = { vertical: "middle", horizontal: "center" };
    row.eachCell((cell) => {
      cell.border = { top: thin, left: thin, bottom: thin, right: thin };
      if (cell.value === TAKEN || cell.value === MISSED) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: cell.value === TAKEN ? TAKEN_FILL : MISSED_FILL },
        };
        cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      }
    });
  });

  ws.views = [{ state: "frozen", ySplit: 1, xSplit: 2 }];

  const buffer = await wb.xlsx.writeBuffer();
  saveAs(
    new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    fileName
  );
}
