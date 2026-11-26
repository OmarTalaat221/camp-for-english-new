import { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Button, Result, Skeleton, Tabs } from "antd";
import { Mail, MapPin, NotebookPen, Phone } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Pill } from "@/components/Badges";
import { StudentAvatar } from "@/components/StudentAvatar";
import NotesDrawer from "@/features/groupStudents/NotesDrawer";
import StudentReportsCard from "@/features/assessments/StudentReportsCard";
import StudentDailyReports from "@/features/assessments/StudentDailyReports";
import { useAuth } from "@/features/auth/AuthContext";
import { errorText } from "@/lib/http";
import { useStudentProfile } from "./api";
import { Instructions, LevelScores, NotesAndAbsence, Payments, StudyHistory } from "./ProfileSections";

const TABS = ["overview", "reports", "payments", "notes", "instructions"];

function Stat({ label, value, tone = "text-teal-900" }) {
  return (
    <div className="rounded-xl bg-surface px-4 py-3">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className={`mt-0.5 text-lg font-bold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

export default function StudentProfilePage() {
  const { studentId } = useParams();
  const { hash, state } = useLocation();
  const [q] = useSearchParams();
  const navigate = useNavigate();
  const { adminId } = useAuth();
  const { data: student, isLoading, error } = useStudentProfile(studentId);
  const [notesOpen, setNotesOpen] = useState(false);

  const fromHash = hash.replace("#", "");
  const [tab, setTab] = useState(TABS.includes(fromHash) ? fromHash : "overview");
  useEffect(() => {
    if (TABS.includes(fromHash)) setTab(fromHash);
  }, [fromHash]);

  const changeTab = (t) => {
    setTab(t);
    navigate({ hash: t === "overview" ? "" : t, search: q.toString() }, { replace: true, state });
  };

  if (error) {
    return <Result status="warning" title="Couldn't load this student" subTitle={errorText(error)} />;
  }

  const kids = String(student?.age_type).toLowerCase() === "kids";
  const group = state?.group;
  const remaining = student?.remaining_sub_count;

  const crumbs = group
    ? [
        { label: "Groups", to: "/groups" },
        { label: group.group_name, to: `/groups/${group.group_id}/students` },
        { label: student?.name || "Student" },
      ]
    : [{ label: "Students" }, { label: student?.name || "Student" }];

  return (
    <>
      <PageHeader crumbs={crumbs} title={student?.name || " "} back />

      {/* Who the student is */}
      <div className="card mb-5 p-5">
        {isLoading ? (
          <Skeleton avatar active paragraph={{ rows: 2 }} />
        ) : (
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <StudentAvatar name={student?.name} image={student?.image} id={student?.student_id} size={64} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-lg font-bold text-ink">{student?.name}</h2>
                  <span className="text-sm text-muted">#{student?.student_id}</span>
                  {student?.age_type && <Pill tone={kids ? "orange" : "teal"}>{kids ? "Kids" : "Adult"}</Pill>}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
                  {student?.phone && (
                    <span className="inline-flex items-center gap-1.5">
                      <Phone size={13} /> {student.phone}
                    </span>
                  )}
                  {student?.email && (
                    <a href={`mailto:${student.email}`} className="inline-flex items-center gap-1.5 text-muted hover:text-teal-900">
                      <Mail size={13} /> {student.email}
                    </a>
                  )}
                  {student?.branch_name && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin size={13} /> {student.branch_name}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:w-[520px]">
              <Stat
                label="Levels left"
                value={typeof remaining === "number" || /^-?\d+$/.test(String(remaining)) ? remaining : "None"}
                tone={Number(remaining) > 0 ? "text-teal-900" : "text-red-600"}
              />
              <Stat label="Placement score" value={student?.student_score_in_placement_test ?? "-"} />
              <Stat label="Absences" value={student?.total_absence_count ?? student?.student_absence?.length ?? 0} />
              <Stat
                label="Remaining fees"
                value={(Number(student?.student_remaining_money) || 0).toLocaleString("en-US")}
                tone={Number(student?.student_remaining_money) > 0 ? "text-red-600" : "text-emerald-700"}
              />
            </div>
            <Button icon={<NotebookPen size={15} />} onClick={() => setNotesOpen(true)}>
              Add note
            </Button>
          </div>
        )}
      </div>

      <Tabs
        activeKey={tab}
        onChange={changeTab}
        items={[
          {
            key: "overview",
            label: "Study",
            children: (
              <div className="flex flex-col gap-4">
                <StudyHistory student={student} studentId={studentId} />
                <LevelScores student={student} />
              </div>
            ),
          },
          {
            key: "reports",
            label: kids ? "Daily reports" : "SS Profile & reports",
            children: kids ? (
              <div className="card p-1">
                <StudentDailyReports studentId={studentId} adminId={adminId} />
              </div>
            ) : (
              <StudentReportsCard studentId={studentId} preferGroupId={q.get("group_id") || group?.group_id} />
            ),
          },
          { key: "payments", label: "Payments", children: <Payments student={student} studentId={studentId} /> },
          {
            key: "notes",
            label: "Notes & absence",
            children: <NotesAndAbsence student={student} onAddNote={() => setNotesOpen(true)} />,
          },
          { key: "instructions", label: "Instructions", children: <Instructions studentId={studentId} /> },
        ]}
      />

      <NotesDrawer student={notesOpen ? student : null} onClose={() => setNotesOpen(false)} />
    </>
  );
}
