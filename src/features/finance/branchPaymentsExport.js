import { toNumber } from "./money";

// The branch's student payments for a date range, in the same file the old
// "Export Debts" button produced: file name, sheet name, column order, the
// teal header, thin borders on every data cell and auto-fitted widths.
// (lib/excel's downloadSheet uses a different header colour and no borders,
// so this sheet is written here.)
const HEADER_FILL = "FF295557";

// Old headers came from the row keys (date, payed, student_id, name, phone);
// same columns and order, spelled for people.
const COLUMNS = [
  { header: "Date", key: "date" },
  { header: "Paid", key: "payed" },
  { header: "Student ID", key: "student_id" },
  { header: "Name", key: "name" },
  { header: "Phone", key: "phone" },
];

export const branchPaymentsFileName = (start, end) =>
  `Branch_Debts_${start.format("YYYY-MM-DD")}_to_${end.format("YYYY-MM-DD")}.xlsx`;

export async function exportBranchPayments({ rows, start, end }) {
  const [{ default: ExcelJS }, { saveAs }] = await Promise.all([import("exceljs"), import("file-saver")]);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Branch debts");
  ws.columns = COLUMNS.map((c) => ({ ...c, width: 20 }));

  const header = ws.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
  header.alignment = { vertical: "middle", horizontal: "center" };

  rows.forEach((p) =>
    ws.addRow({
      date: p.date,
      // The amount as a number, so the column sums in Excel.
      payed: toNumber(p.payed),
      student_id: p.student_id,
      name: p.name,
      phone: p.phone,
    })
  );

  ws.eachRow((row, n) => {
    if (n === 1) return;
    row.alignment = { vertical: "middle", wrapText: true };
    row.eachCell((cell) => {
      cell.border = {
        top: { style: "thin" },
        left: { style: "thin" },
        bottom: { style: "thin" },
        right: { style: "thin" },
      };
    });
  });

  ws.columns.forEach((col) => {
    let max = 0;
    col.eachCell({ includeEmpty: true }, (cell) => {
      const len = cell.value ? cell.value.toString().length : 10;
      if (len > max) max = len;
    });
    col.width = max < 10 ? 10 : max + 2;
  });

  const buffer = await wb.xlsx.writeBuffer();
  saveAs(
    new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    branchPaymentsFileName(start, end)
  );
}
