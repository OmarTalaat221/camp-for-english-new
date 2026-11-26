// Excel reports for the three upgrade screens. Each needs more than one
// sheet, which lib/excel's single-sheet helper doesn't do, so they live here.
// exceljs is large and only loaded when someone downloads a report.

const loadExcel = async () => {
  const [{ default: ExcelJS }, { saveAs }] = await Promise.all([import("exceljs"), import("file-saver")]);
  return { ExcelJS, saveAs };
};

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const save = async (wb, saveAs, fileName) => {
  const buffer = await wb.xlsx.writeBuffer();
  saveAs(new Blob([buffer], { type: XLSX_TYPE }), fileName);
};

const fill = (argb) => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const border = (argb) => ({
  top: { style: "thin", color: { argb } },
  left: { style: "thin", color: { argb } },
  bottom: { style: "thin", color: { argb } },
  right: { style: "thin", color: { argb } },
});

/* ================================================================== *
 * 1. The Upgrade drawer on the Rounds page: "Students" + "By Group".
 *    Same content and colours as the drawer in the old dashboard.
 * ================================================================== */

const C = {
  primary: "FFEB5E28",
  white: "FFFFFFFF",
  subtitle: "FFF4F5F7",
  okFill: "FFEAF7EE",
  okText: "FF1B7A3D",
  badFill: "FFFDECEA",
  badText: "FFB02A37",
  border: "FFE5E7EB",
  muted: "FF6B7280",
};

// Builds the rows the drawer's report holds. Returned separately so the
// drawer can say "nothing to export" without loading exceljs.
export function roundUpgradeRows({ result, oldGroupById, newGroupById, levelName, levelOf }) {
  const details = result?.details || [];
  const rows = [];
  const summary = [];

  details.forEach((d) => {
    const from = oldGroupById[String(d.old_group)];
    const to = newGroupById[String(d.new_group)];
    const fromName = from?.group_name || `Group ${d.old_group ?? "-"}`;
    const toName = to?.group_name || `Group ${d.new_group ?? "-"}`;
    const toLevel = levelName(d.new_level);

    (d.successful_students || []).forEach((s) =>
      rows.push({
        status: "Upgraded",
        student_id: s.student_id,
        student_name: s.student_name || "-",
        from_group: fromName,
        from_level: levelName(s.old_level),
        to_group: toName,
        to_level: toLevel,
        reason: "",
      })
    );

    (d.failed_students || []).forEach((s) =>
      rows.push({
        status: "Not upgraded",
        student_id: s.student_id,
        student_name: s.student_name || "-",
        from_group: fromName,
        from_level: levelName(s.old_level),
        to_group: toName,
        to_level: toLevel,
        reason: s.reason || "-",
      })
    );

    // A detail with neither list is a whole group that never started (no
    // active students, bad pairing); it belongs on the summary sheet.
    summary.push({
      from_group: fromName,
      from_level: from ? levelOf(from).level_name || "-" : "-",
      to_group: toName,
      to_level: toLevel,
      in_group: from ? Number(from.total_students) || 0 : 0,
      upgraded: d.successful_students?.length || d.upgraded_count || 0,
      failed: d.failed_students?.length || 0,
      note: d.reason || "",
    });
  });

  return { rows, summary };
}

export async function exportRoundUpgrade({ rows, summary, roundName, targetRoundName }) {
  const { ExcelJS, saveAs } = await loadExcel();
  const thinBorder = border(C.border);

  const stamp = new Date();
  const dateText = stamp.toLocaleDateString();
  const timeText = stamp.toLocaleTimeString();
  const movedTotal = rows.filter((r) => r.status === "Upgraded").length;
  const stayedTotal = rows.length - movedTotal;

  const wb = new ExcelJS.Workbook();
  wb.creator = "Camp For English";
  wb.created = stamp;

  /* ---------- sheet 1: every student ---------- */
  const sheet = wb.addWorksheet("Students", { views: [{ state: "frozen", ySplit: 4 }] });
  sheet.columns = [
    { key: "status", width: 16 },
    { key: "student_id", width: 12 },
    { key: "student_name", width: 30 },
    { key: "from_group", width: 28 },
    { key: "from_level", width: 16 },
    { key: "to_group", width: 28 },
    { key: "to_level", width: 16 },
    { key: "reason", width: 42 },
  ];

  sheet.mergeCells("A1:H1");
  const title = sheet.getCell("A1");
  title.value = `Upgrade  ${roundName || ""}  ->  ${targetRoundName || ""}`;
  title.font = { bold: true, size: 14, color: { argb: C.white } };
  title.fill = fill(C.primary);
  title.alignment = { horizontal: "left", vertical: "middle", indent: 1 };
  sheet.getRow(1).height = 30;

  sheet.mergeCells("A2:H2");
  const sub = sheet.getCell("A2");
  sub.value = `${dateText} ${timeText}   -   ${movedTotal} upgraded, ${stayedTotal} not upgraded`;
  sub.font = { size: 11, color: { argb: C.muted } };
  sub.fill = fill(C.subtitle);
  sub.alignment = { horizontal: "left", vertical: "middle", indent: 1 };
  sheet.getRow(2).height = 20;

  const head = sheet.getRow(4);
  head.values = ["Status", "Student ID", "Student Name", "From Group", "From Level", "To Group", "To Level", "Reason"];
  head.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: C.white } };
    cell.fill = fill(C.primary);
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = thinBorder;
  });
  head.height = 24;

  rows
    .slice()
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === "Upgraded" ? -1 : 1;
      return String(a.from_group).localeCompare(String(b.from_group));
    })
    .forEach((r) => {
      const row = sheet.addRow(r);
      const ok = r.status === "Upgraded";
      row.eachCell((cell) => {
        cell.fill = fill(ok ? C.okFill : C.badFill);
        cell.border = thinBorder;
        cell.alignment = { vertical: "middle", wrapText: true };
      });
      const statusCell = row.getCell("status");
      statusCell.font = { bold: true, color: { argb: ok ? C.okText : C.badText } };
      statusCell.alignment = { horizontal: "center", vertical: "middle" };
      row.getCell("reason").font = { color: { argb: C.badText } };
    });

  sheet.autoFilter = `A4:H${4 + rows.length}`;

  /* ---------- sheet 2: group by group ---------- */
  const sum = wb.addWorksheet("By Group", { views: [{ state: "frozen", ySplit: 1 }] });
  sum.columns = [
    { key: "from_group", width: 28 },
    { key: "from_level", width: 16 },
    { key: "to_group", width: 28 },
    { key: "to_level", width: 16 },
    { key: "in_group", width: 14 },
    { key: "upgraded", width: 12 },
    { key: "failed", width: 16 },
    { key: "note", width: 36 },
  ];

  const sumHead = sum.getRow(1);
  sumHead.values = [
    "From Group",
    "From Level",
    "To Group",
    "To Level",
    "Students in Group",
    "Upgraded",
    "Not Upgraded",
    "Note",
  ];
  sumHead.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: C.white } };
    cell.fill = fill(C.primary);
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = thinBorder;
  });
  sumHead.height = 24;

  summary.forEach((s) => {
    const row = sum.addRow(s);
    row.eachCell((cell) => {
      cell.border = thinBorder;
      cell.alignment = { vertical: "middle", wrapText: true };
    });
    row.getCell("upgraded").font = { bold: true, color: { argb: C.okText } };
    if (s.failed > 0) {
      row.getCell("failed").font = { bold: true, color: { argb: C.badText } };
      row.getCell("failed").fill = fill(C.badFill);
    }
  });

  const safe = (text) => String(text || "").replace(/[^\w؀-ۿ]+/g, "_");
  await save(
    wb,
    saveAs,
    `Upgrade_${safe(roundName)}_to_${safe(targetRoundName)}_${stamp.toISOString().slice(0, 10)}.xlsx`
  );
}

/* ================================================================== *
 * Shared by the two older upgrade pages: grey borders, zebra rows,
 * blue "old level" and green "new level" cells.
 * ================================================================== */

const GREY_BORDER = border("FFD9D9D9");
const ZEBRA = "FFF5F5F5";
const OLD_LEVEL = { font: { bold: true, color: { argb: "FF1890FF" } }, fill: fill("FFE6F7FF") };
const NEW_LEVEL = { font: { bold: true, color: { argb: "FF52C41A" } }, fill: fill("FFF6FFED") };

const styleHeader = (sheet, argb) => {
  const row = sheet.getRow(1);
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = fill(argb);
  row.alignment = { horizontal: "center", vertical: "middle" };
  row.height = 25;
};

const borderAll = (sheet) =>
  sheet.eachRow((row) => {
    row.eachCell((cell) => {
      cell.border = GREY_BORDER;
    });
  });

const paint = (cell, style) => {
  cell.font = style.font;
  cell.fill = style.fill;
};

/* ================================================================== *
 * 2. Auto upgrade page (rounds/:roundId/upgrade-round): four sheets,
 *    as the old page wrote them.
 * ================================================================== */

export function autoUpgradeRows(responseData, selectedGroups, newGroupIdOf) {
  const exportData = [];
  const date = new Date().toLocaleDateString();
  const time = new Date().toLocaleTimeString();

  (Array.isArray(responseData?.details) ? responseData.details : []).forEach((detail) => {
    const item = selectedGroups.find(
      (g) =>
        String(g.old_group_id) === String(detail.old_group) &&
        String(newGroupIdOf(g.new_group_id)) === String(detail.new_group)
    );

    (detail.successful_students || []).forEach((s) =>
      exportData.push({
        status: "✓ Success",
        student_id: s.student_id,
        student_name: s.student_name,
        old_group: item?.old_name || "N/A",
        old_level: item?.old_level_name || s.old_level || "N/A",
        new_group: item?.new_name || "N/A",
        new_level: item?.next_level_name || s.new_level || "N/A",
        reason: "Successfully upgraded",
        date,
        time,
        isSuccess: true,
      })
    );

    (detail.failed_students || []).forEach((s) =>
      exportData.push({
        status: "✗ Failed",
        student_id: s.student_id,
        student_name: s.student_name,
        old_group: item?.old_name || "N/A",
        old_level: item?.old_level_name || s.old_level || "N/A",
        new_group: item?.new_name || "N/A",
        new_level: item?.next_level_name || "N/A",
        reason: s.reason || "Unknown error",
        date,
        time,
        isSuccess: false,
      })
    );
  });

  // A plain success without details: one line per group.
  if (exportData.length === 0 && responseData?.status === "success") {
    selectedGroups.forEach((g) =>
      exportData.push({
        status: "✓ Upgraded",
        student_id: "All",
        student_name: "All students in group",
        old_group: g.old_name || "N/A",
        old_level: g.old_level_name || "N/A",
        new_group: g.new_name || "N/A",
        new_level: g.next_level_name || "N/A",
        reason: "Successfully upgraded",
        date,
        time,
        isSuccess: true,
      })
    );
  }
  return exportData;
}

export async function exportAutoUpgrade({ responseData, selectedGroups, exportData, roundId, adminId, newGroupIdOf }) {
  const { ExcelJS, saveAs } = await loadExcel();
  const wb = new ExcelJS.Workbook();
  wb.creator = "Admin System";
  wb.created = new Date();

  /* ---- sheet 1: Upgrade Results ---- */
  const results = wb.addWorksheet("Upgrade Results", { properties: { tabColor: { argb: "FF00FF00" } } });
  results.columns = [
    { header: "Status", key: "status", width: 15 },
    { header: "Student ID", key: "student_id", width: 15 },
    { header: "Student Name", key: "student_name", width: 30 },
    { header: "Old Group", key: "old_group", width: 35 },
    { header: "Old Level", key: "old_level", width: 15 },
    { header: "New Group", key: "new_group", width: 35 },
    { header: "New Level", key: "new_level", width: 15 },
    { header: "Reason", key: "reason", width: 30 },
    { header: "Date", key: "date", width: 15 },
    { header: "Time", key: "time", width: 12 },
  ];
  styleHeader(results, "FFEB5E28");

  exportData.forEach((d, index) => {
    // eslint-disable-next-line no-unused-vars
    const { isSuccess, ...values } = d;
    const row = results.addRow(values);
    if (index % 2 === 0) row.fill = fill(ZEBRA);
    const statusCell = row.getCell(1);
    statusCell.font = { bold: true, color: { argb: isSuccess ? "FF28A745" : "FFDC3545" } };
    statusCell.fill = fill(isSuccess ? "FFD4EDDA" : "FFF8D7DA");
    paint(row.getCell(5), OLD_LEVEL);
    paint(row.getCell(7), NEW_LEVEL);
    row.alignment = { vertical: "middle" };
  });
  borderAll(results);

  /* ---- sheet 2: Groups Summary ---- */
  const groups = wb.addWorksheet("Groups Summary", { properties: { tabColor: { argb: "FF1890FF" } } });
  groups.columns = [
    { header: "#", key: "index", width: 8 },
    { header: "Old Group ID", key: "old_group_id", width: 15 },
    { header: "Old Group Name", key: "old_group_name", width: 40 },
    { header: "Old Level", key: "old_level", width: 15 },
    { header: "", key: "arrow", width: 5 },
    { header: "New Group ID", key: "new_group_id", width: 15 },
    { header: "New Group Name", key: "new_group_name", width: 40 },
    { header: "New Level", key: "new_level", width: 15 },
    { header: "Start Date", key: "start_date", width: 15 },
    { header: "End Date", key: "end_date", width: 15 },
  ];
  styleHeader(groups, "FF1890FF");

  selectedGroups.forEach((g, index) => {
    const row = groups.addRow({
      index: index + 1,
      old_group_id: g.old_group_id,
      old_group_name: g.old_name,
      old_level: g.old_level_name || "N/A",
      arrow: "→",
      new_group_id: newGroupIdOf(g.new_group_id) || "N/A",
      new_group_name: g.new_name,
      new_level: g.next_level_name || "N/A",
      start_date: g.new_start_date || g.start_time,
      end_date: g.new_end_date || g.end_time,
    });
    if (index % 2 === 0) row.fill = fill(ZEBRA);
    row.getCell(5).font = { bold: true, size: 14, color: { argb: "FFEB5E28" } };
    row.getCell(5).alignment = { horizontal: "center" };
    paint(row.getCell(4), OLD_LEVEL);
    paint(row.getCell(8), NEW_LEVEL);
    row.alignment = { vertical: "middle" };
  });
  borderAll(groups);

  /* ---- sheet 3: Summary ---- */
  const summary = wb.addWorksheet("Summary", { properties: { tabColor: { argb: "FF52C41A" } } });
  summary.columns = [
    { header: "Metric", key: "metric", width: 30 },
    { header: "Value", key: "value", width: 40 },
  ];
  styleHeader(summary, "FF52C41A");

  const successCount = exportData.filter((d) => d.isSuccess).length;
  const failCount = exportData.length - successCount;
  const oldLevels = [...new Set(selectedGroups.map((g) => g.old_level_name).filter(Boolean))];
  const newLevels = [...new Set(selectedGroups.map((g) => g.next_level_name).filter(Boolean))];

  [
    { metric: "Total Groups Upgraded", value: selectedGroups.length },
    { metric: "Total Students Processed", value: responseData?.summary?.total_upgraded || exportData.length },
    { metric: "Successful Upgrades", value: successCount },
    { metric: "Failed Upgrades", value: failCount },
    { metric: "Round ID", value: roundId },
    { metric: "Old Levels", value: oldLevels.join(", ") || "N/A" },
    { metric: "New Levels", value: newLevels.join(", ") || "N/A" },
    { metric: "Upgrade Date", value: new Date().toLocaleDateString() },
    { metric: "Upgrade Time", value: new Date().toLocaleTimeString() },
    { metric: "Admin ID", value: adminId || "N/A" },
  ].forEach((item, index) => {
    const row = summary.addRow(item);
    if (index % 2 === 0) row.fill = fill(ZEBRA);
    row.getCell(1).font = { bold: true };
    if (item.metric === "Successful Upgrades") row.getCell(2).font = { bold: true, color: { argb: "FF28A745" } };
    if (item.metric === "Failed Upgrades" && failCount > 0)
      row.getCell(2).font = { bold: true, color: { argb: "FFDC3545" } };
    if (item.metric === "Old Levels") row.getCell(2).font = { bold: true, color: { argb: "FF1890FF" } };
    if (item.metric === "New Levels") row.getCell(2).font = { bold: true, color: { argb: "FF52C41A" } };
  });
  borderAll(summary);

  /* ---- sheet 4: Levels Mapping ---- */
  const levels = wb.addWorksheet("Levels Mapping", { properties: { tabColor: { argb: "FFFA8C16" } } });
  levels.columns = [
    { header: "#", key: "index", width: 8 },
    { header: "Old Level Name", key: "old_level_name", width: 25 },
    { header: "", key: "arrow", width: 5 },
    { header: "New Level Name", key: "new_level_name", width: 25 },
    { header: "New Level ID", key: "new_level_id", width: 15 },
    { header: "Groups Count", key: "groups_count", width: 15 },
  ];
  styleHeader(levels, "FFFA8C16");

  const map = {};
  selectedGroups.forEach((g) => {
    const key = `${g.old_level_name || "N/A"}_${g.next_level_name || "N/A"}`;
    if (!map[key]) {
      map[key] = {
        old_level_name: g.old_level_name || "N/A",
        new_level_name: g.next_level_name || "N/A",
        new_level_id: g.next_level_id || "N/A",
        count: 0,
      };
    }
    map[key].count += 1;
  });

  Object.values(map).forEach((item, index) => {
    const row = levels.addRow({
      index: index + 1,
      old_level_name: item.old_level_name,
      arrow: "→",
      new_level_name: item.new_level_name,
      new_level_id: item.new_level_id,
      groups_count: item.count,
    });
    if (index % 2 === 0) row.fill = fill(ZEBRA);
    row.getCell(3).font = { bold: true, size: 14, color: { argb: "FFEB5E28" } };
    row.getCell(3).alignment = { horizontal: "center" };
    paint(row.getCell(2), OLD_LEVEL);
    paint(row.getCell(4), NEW_LEVEL);
  });
  borderAll(levels);

  await save(
    wb,
    saveAs,
    `Auto_Upgrade_Report_Round_${roundId}_${new Date().toISOString().split("T")[0]}_${Date.now()}.xlsx`
  );
}

/* ================================================================== *
 * 3. Group-by-group page (rounds/:roundId/upgrade): "Upgrade Results" +
 *    "Summary". The old page wrote these with SheetJS, whose free build
 *    drops the orange header it asked for; exceljs keeps it.
 * ================================================================== */

export function groupUpgradeRows(responseData, queue, oldRoundName, levelName) {
  const exportData = [];
  const date = new Date().toLocaleDateString();
  const time = new Date().toLocaleTimeString();

  (Array.isArray(responseData?.details) ? responseData.details : []).forEach((detail) => {
    const item = queue.find(
      (q) =>
        String(q.oldGroup.group_id) === String(detail.old_group) &&
        String(q.newGroup.group_id) === String(detail.new_group)
    );
    const base = {
      old_round: oldRoundName || "N/A",
      old_group: item?.oldGroup?.group_name || "N/A",
      new_round: item?.newRound?.round_name || "N/A",
      new_group: item?.newGroup?.group_name || "N/A",
      date,
      time,
    };

    (detail.successful_students || []).forEach((s) =>
      exportData.push({
        status: "✓ Success",
        student_id: s.student_id,
        student_name: s.student_name,
        ...base,
        old_level: levelName(s.old_level) || "N/A",
        new_level: item?.newGroup?.group_levels?.level_name || levelName(s.new_level) || "N/A",
        reason: "Successfully upgraded",
        isSuccess: true,
      })
    );

    (detail.failed_students || []).forEach((s) =>
      exportData.push({
        status: "✗ Failed",
        student_id: s.student_id,
        student_name: s.student_name,
        ...base,
        old_level: levelName(s.old_level) || "N/A",
        new_level: item?.newGroup?.group_levels?.level_name || "N/A",
        reason: s.reason || "Unknown error",
        isSuccess: false,
      })
    );
  });

  if (exportData.length === 0 && responseData?.status === "success") {
    queue.forEach((q) =>
      exportData.push({
        status: "✓ Success",
        student_id: "All",
        student_name: "All students in group",
        old_round: oldRoundName || "N/A",
        old_group: q.oldGroup?.group_name || "N/A",
        old_level: q.oldGroup?.group_levels?.level_name || "N/A",
        new_round: q.newRound?.round_name || "N/A",
        new_group: q.newGroup?.group_name || "N/A",
        new_level: q.newGroup?.group_levels?.level_name || "N/A",
        reason: "Successfully upgraded",
        date,
        time,
        isSuccess: true,
      })
    );
  }
  return exportData;
}

export async function exportGroupUpgrade({ responseData, exportData, adminId }) {
  const { ExcelJS, saveAs } = await loadExcel();
  const wb = new ExcelJS.Workbook();
  wb.created = new Date();

  const results = wb.addWorksheet("Upgrade Results", { views: [{ state: "frozen", ySplit: 1 }] });
  results.columns = [
    { header: "Status", key: "status", width: 12 },
    { header: "Student ID", key: "student_id", width: 12 },
    { header: "Student Name", key: "student_name", width: 25 },
    { header: "Old Round", key: "old_round", width: 20 },
    { header: "Old Group", key: "old_group", width: 20 },
    { header: "Old Level", key: "old_level", width: 15 },
    { header: "New Round", key: "new_round", width: 20 },
    { header: "New Group", key: "new_group", width: 20 },
    { header: "New Level", key: "new_level", width: 15 },
    { header: "Reason", key: "reason", width: 35 },
    { header: "Date", key: "date", width: 12 },
    { header: "Time", key: "time", width: 12 },
  ];
  styleHeader(results, "FFEB5E28");
  exportData.forEach((d) => {
    // eslint-disable-next-line no-unused-vars
    const { isSuccess, ...values } = d;
    const row = results.addRow(values);
    row.getCell(1).font = { bold: true, color: { argb: isSuccess ? "FF28A745" : "FFDC3545" } };
  });

  const summary = wb.addWorksheet("Summary");
  summary.columns = [
    { header: "Metric", key: "metric", width: 20 },
    { header: "Value", key: "value", width: 30 },
  ];
  styleHeader(summary, "FFEB5E28");
  const ok = exportData.filter((d) => d.isSuccess).length;
  [
    { metric: "Total Upgraded", value: responseData?.summary?.total_upgraded || 0 },
    { metric: "Successful", value: ok },
    { metric: "Failed", value: exportData.length - ok },
    { metric: "Upgrade Date", value: new Date().toLocaleDateString() },
    { metric: "Upgrade Time", value: new Date().toLocaleTimeString() },
    { metric: "Admin ID", value: adminId || "N/A" },
  ].forEach((item) => summary.addRow(item));

  await save(wb, saveAs, `Student_Upgrade_Report_${new Date().toISOString().split("T")[0]}_${Date.now()}.xlsx`);
}
