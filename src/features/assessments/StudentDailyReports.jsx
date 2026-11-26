import React, { useCallback, useEffect, useState } from "react";
import { Table, Tag, Spin, Empty, Select, Tooltip, Button } from "antd";
import axios from "axios";
import { toast } from "@/lib/toast";
import { API_BASE_URL as BASE_URL } from "@/lib/http";
import DailyReportModal from "./DailyReportModal";

const { Option } = Select;

// A student's session reports, as staff see them on the profile.
//
// The parent reads the same records in their own app; this is the dashboard's
// read-only view of that history, so anyone - the instructor who wrote them or
// the office - can look back over a term.
//
// The criteria are not hardcoded: each report carries the template schema it
// was written against, so the columns are built from whichever report is on
// screen and an older report still reads correctly after the template changes.

const scoreColor = (value, max) => {
  if (value === undefined || value === null || value === "") return "default";
  const pct = (Number(value) / (max || 10)) * 100;
  if (pct >= 80) return "green";
  if (pct >= 50) return "orange";
  return "red";
};

const StudentDailyReports = ({ studentId, adminId }) => {
  const [loading, setLoading] = useState(false);
  const [reports, setReports] = useState([]);
  const [month, setMonth] = useState("");

  // A report belongs to a session of a particular group, so writing one from
  // here needs to know which group the student is currently in. The context
  // endpoint returns their enrollments newest first.
  const [enrollment, setEnrollment] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [student, setStudent] = useState(null);

  useEffect(() => {
    if (!studentId) return;
    axios
      .get(
        `${BASE_URL}/admin/assessments/select_assessment_context.php?student_id=${studentId}`
      )
      .then((res) => {
        if (res?.data?.status !== "success") return;
        const ctx = res.data.data;
        setStudent({ student_id: studentId, name: ctx.student_name });
        const list = ctx.enrollments || [];
        // The first enrollment with a real group - rows left over from
        // incomplete subscriptions carry group_id 0.
        setEnrollment(list.find((e) => Number(e.group_id) > 0) || null);
      })
      .catch(() => {});
  }, [studentId]);

  const fetchReports = useCallback(async () => {
    if (!studentId) return;
    setLoading(true);
    try {
      const url =
        `${BASE_URL}/admin/assessments/select_daily_reports.php?student_id=${studentId}` +
        (month ? `&month=${month}` : "");
      const res = await axios.get(url);
      setReports(res?.data?.status === "success" ? res.data.data || [] : []);
    } catch (err) {
      toast.error("Failed to load daily reports");
    } finally {
      setLoading(false);
    }
  }, [studentId, month]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  // Months that actually have reports, taken from the rows already loaded, so
  // the filter offers real choices rather than an open calendar.
  const [months, setMonths] = useState([]);
  useEffect(() => {
    if (month) return; // the unfiltered load is the one that knows them all
    const seen = [];
    reports.forEach((r) => {
      const m = (r.session_date || "").slice(0, 7);
      if (m && !seen.includes(m)) seen.push(m);
    });
    setMonths(seen);
  }, [reports, month]);

  // Built from the first report's schema: every report in a month is written
  // against the same form in practice, and a column per criterion reads far
  // better than one row per criterion.
  const schemaFields = reports[0]?.schema?.sections?.[0]?.fields || [];

  const columns = [
    {
      title: "Date",
      key: "session_date",
      render: (_, row) => row.session_date || "-",
    },
    ...schemaFields
      .filter((f) => f.type === "score")
      .map((field) => ({
        title: field.label,
        key: field.key,
        render: (_, row) => {
          const v = (row.data || {})[field.key];
          if (v === undefined || v === null || v === "") return "-";
          return (
            <Tag color={scoreColor(v, field.max)}>
              {v}/{field.max || 10}
            </Tag>
          );
        },
      })),
    {
      title: "Comments",
      key: "comments",
      render: (_, row) => {
        const text = (row.data || {}).comments;
        if (!text) return "-";
        return (
          <Tooltip title={text}>
            <span
              style={{
                display: "inline-block",
                maxWidth: 220,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                verticalAlign: "bottom",
              }}
            >
              {text}
            </span>
          </Tooltip>
        );
      },
    },
    {
      title: "Teacher",
      key: "teacher_name",
      render: (_, row) => row.teacher_name || "-",
    },
    {
      title: "Group",
      key: "group_name",
      render: (_, row) => row.group_name || "-",
    },
  ];

  return (
    <div className="row">
      <div className="col-sm-12">
        <div className="card">
          <div
            className="card-header"
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <h5 style={{ margin: 0 }}>
              Daily Reports
              <span style={{ fontSize: 12, opacity: 0.6, fontWeight: 400 }}>
                {"  -  "}what the parent sees in their app
              </span>
            </h5>

            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <Select
                value={month || ""}
                onChange={setMonth}
                style={{ minWidth: 180 }}
                placeholder="All months"
              >
                <Option value="">All months</Option>
                {months.map((m) => (
                  <Option key={m} value={m}>
                    {m}
                  </Option>
                ))}
              </Select>

              {/* Writing a report from the profile, not only from the group's
                  student list - this is where someone looking at the history
                  expects to add to it. */}
              <Tooltip
                title={
                  enrollment
                    ? `Writes a report for ${enrollment.group_name}`
                    : "This student is not in a group yet, so there is no session to report on"
                }
              >
                <Button
                  type="primary"
                  disabled={!enrollment}
                  onClick={() => setAddOpen(true)}
                >
                  Add Report
                </Button>
              </Tooltip>
            </div>
          </div>

          <div className="card-body">
            <Spin spinning={loading}>
              <Table
                rowKey={(record) => record.report_id}
                columns={columns}
                dataSource={reports}
                scroll={{ x: "max-content" }}
                pagination={{ pageSize: 10, hideOnSinglePage: true }}
                locale={{
                  emptyText: (
                    <Empty description="No session reports for this student yet" />
                  ),
                }}
              />
            </Spin>
          </div>
        </div>
      </div>

      <DailyReportModal
        open={addOpen}
        student={student}
        groupId={enrollment?.group_id}
        levelId={enrollment?.level_id}
        adminId={adminId}
        onClose={() => setAddOpen(false)}
        onSaved={fetchReports}
      />
    </div>
  );
};

export default StudentDailyReports;
