// src/pages/employee/EmployeeDashboard.jsx
import React from "react";
import { useAuth } from "../../context/AuthContext";
import {
  useTodayAttendance,
  useMyTasks,
  useUpcomingMeetings,
  useAnnouncements,
  useMonthlyAttendance,
} from "../../hooks/useFirestore";
import { EMPLOYEE_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";
import AttendanceCard from "../../components/attendance/AttendanceCard";


function countWorkDays(year, month) {
  let count = 0;
  const now = new Date();
  const endDay =
    now.getMonth() === month
      ? now.getDate()
      : new Date(year, month + 1, 0).getDate();
  for (let d = 1; d <= endDay; d++) {
    const day = new Date(year, month, d).getDay();
    if (day !== 0 && day !== 6) count++;
  }
  return count;
}


// ════════════════════════════════════════════════════════════
export default function EmployeeDashboard() {
  const { userProfile } = useAuth();
  const uid = userProfile?.uid;

  const { data: tasks }                       = useMyTasks(uid);
  const { data: meetings }                    = useUpcomingMeetings();
  const { data: announcements }               = useAnnouncements("all");

  const now = new Date();
  const { data: monthAtt } = useMonthlyAttendance(uid, now.getFullYear(), now.getMonth() + 1);

  // ── Monthly stats ────────────────────────────────────────
  const presentDays = monthAtt.filter(a => a.status === "present").length;
  const workDays    = countWorkDays(now.getFullYear(), now.getMonth());
  const attendRate  = workDays > 0 ? Math.round((presentDays / workDays) * 100) : 0;

  const pendingTasks   = tasks.filter(t => t.status !== "done").length;
  const completedTasks = tasks.filter(t => t.status === "done").length;

  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });

  return (
    <Layout navItems={EMPLOYEE_NAV} panelLabel="My Portal">
      <div className="page-header">
        <div>
          <h1 className="page-title">My Dashboard</h1>
          <p className="page-subtitle">{today}</p>
        </div>
        <div className="user-greeting">
          <span>Hello, {userProfile?.displayName?.split(" ")[0]} 👋</span>
        </div>
      </div>

      {/* ── KPI row ─────────────────────────── */}
      <div className="kpi-grid kpi-grid--3">
        <div className="kpi-card kpi-card--blue">
          <div className="kpi-icon">📅</div>
          <div className="kpi-body">
            <span className="kpi-value">{presentDays}</span>
            <span className="kpi-label">Days Present</span>
            <span className="kpi-sub">This month</span>
          </div>
        </div>
        <div className="kpi-card kpi-card--green">
          <div className="kpi-icon">📈</div>
          <div className="kpi-body">
            <span className="kpi-value">{attendRate}%</span>
            <span className="kpi-label">Attendance Rate</span>
            <span className="kpi-sub">Month average</span>
          </div>
        </div>
        <div className="kpi-card kpi-card--amber">
          <div className="kpi-icon">✅</div>
          <div className="kpi-body">
            <span className="kpi-value">{pendingTasks}</span>
            <span className="kpi-label">Pending Tasks</span>
            <span className="kpi-sub">{completedTasks} completed</span>
          </div>
        </div>
      </div>

      <div className="dashboard-grid">
        {/* ── Attendance widget (Shared Component) ── */}
        <AttendanceCard userId={uid} userProfile={userProfile} />

        {/* ── My tasks ──────────────────────── */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3 className="card-title">My Tasks</h3>
            <a href="/employee/tasks" className="card-link">View all →</a>
          </div>
          {tasks.length === 0 ? (
            <div className="card-empty">No tasks assigned.</div>
          ) : (
            <div className="task-list">
              {tasks.slice(0, 4).map(t => (
                <div key={t.id} className="task-row">
                  <div className="task-row-info">
                    <span className="task-row-title">{t.title}</span>
                    <span className="task-row-meta">
                      by {t.assignedByName} · due{" "}
                      {t.deadline?.toDate?.()?.toLocaleDateString?.("en-IN") || "—"}
                    </span>
                  </div>
                  <span className={`status-pill status-pill--${
                    t.status === "done" ? "green" : t.status === "in_progress" ? "blue" : "gray"
                  }`}>
                    {t.status.replace("_", " ")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Upcoming meetings ─────────────── */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3 className="card-title">Upcoming Meetings</h3>
          </div>
          {meetings.length === 0 ? (
            <div className="card-empty">No upcoming meetings.</div>
          ) : (
            <div className="meetings-list">
              {meetings.slice(0, 4).map(m => (
                <div key={m.id} className="meeting-row">
                  <div className="meeting-dot" />
                  <div className="meeting-info">
                    <span className="meeting-title">{m.title}</span>
                    <span className="meeting-time">{m.date} · {m.time}</span>
                  </div>
                  {m.meetLink && (
                    <a href={m.meetLink} target="_blank" rel="noreferrer" className="meeting-join-btn">
                      Join
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Announcements ─────────────────── */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3 className="card-title">Announcements</h3>
          </div>
          {announcements.length === 0 ? (
            <div className="card-empty">No announcements.</div>
          ) : (
            <div className="announcements-list">
              {announcements.slice(0, 3).map(a => (
                <div key={a.id} className={`announcement-row priority-${a.priority}`}>
                  <span className="announcement-priority-dot" />
                  <div className="announcement-content">
                    <span className="announcement-title">{a.title}</span>
                    <span className="announcement-msg">{a.message}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}