// src/pages/employee/EmployeeDashboard.jsx
import React from "react";
import { useAuth } from "../../context/AuthContext";
import {
  useMyTasks,
  useUpcomingMeetings,
  useAnnouncements,
  useMonthlyAttendance,
  useMyLeaveRequests,
  getTodayStr,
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
  const uid = userProfile?.uid || userProfile?.id;

  const { data: tasks }                       = useMyTasks(uid);
  const { data: meetings }                    = useUpcomingMeetings();
  const todayStrISO = getTodayStr();
  const todayMeetings = meetings
    .filter(m => m.date === todayStrISO && (new Date(`${m.date}T${m.endTime || m.time}`) >= new Date()))
    .sort((a, b) => a.time.localeCompare(b.time));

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

  const { data: myLeaves } = useMyLeaveRequests(uid);
  const pendingLeavesCount = myLeaves.filter(r => r.status === "pending_lead" || r.status === "pending_admin").length;
  
  const balance = userProfile?.leaveBalance || {};
  const totalBalance = (balance.casual || 0) + (balance.sick || 0) + (balance.annual || 0);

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
      <div className="kpi-grid">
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
        <div className="kpi-card kpi-card--purple">
          <div className="kpi-icon">🌴</div>
          <div className="kpi-body">
            <span className="kpi-value">{totalBalance}</span>
            <span className="kpi-label">Leave Balance</span>
            <span className="kpi-sub">Total days available</span>
          </div>
        </div>
        <div className="kpi-card kpi-card--blue">
          <div className="kpi-icon">⏳</div>
          <div className="kpi-body">
            <span className="kpi-value">{pendingLeavesCount}</span>
            <span className="kpi-label">Pending Leaves</span>
            <span className="kpi-sub">Awaiting approval</span>
          </div>
        </div>
      </div>

      {/* ── Internship Progress (interns only) ─── */}
      {userProfile?.employmentType === "intern" && (() => {
        const start = userProfile.internshipStartDate ? new Date(userProfile.internshipStartDate) : null;
        const end = userProfile.internshipEndDate ? new Date(userProfile.internshipEndDate) : null;
        const now = new Date();
        const totalDays = start && end ? Math.ceil((end - start) / 86400000) : 90;
        const elapsed = start ? Math.ceil((now - start) / 86400000) : 0;
        const remaining = end ? Math.max(0, Math.ceil((end - now) / 86400000)) : 0;
        const pct = totalDays > 0 ? Math.min(100, Math.round((elapsed / totalDays) * 100)) : 0;
        const remainLabel = remaining <= 0 ? "Completed"
          : remaining <= 30 ? `${remaining} Days Left`
          : `${Math.floor(remaining / 30)}M ${remaining % 30}D Left`;
        const status = userProfile.internshipStatus === "converted" ? "Converted to Full-Time"
          : remaining <= 0 ? "Completed"
          : remaining <= 15 ? "Completing Soon"
          : "Active";
        return (
          <div className="dashboard-card" style={{ marginBottom: "0.5rem" }}>
            <div className="card-header">
              <h3 className="card-title">🎓 Internship Progress</h3>
              <span className={`status-pill status-pill--${
                status === "Active" ? "green" : status === "Completing Soon" ? "amber" : "blue"
              }`} style={{ fontSize: "0.65rem" }}>{status}</span>
            </div>
            <div style={{ display: "flex", gap: "1rem", alignItems: "center", marginTop: "0.5rem" }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "var(--brand-accent)" }}>{pct}%</div>
                <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>{remainLabel}</div>
              </div>
              <div style={{ flex: 2 }}>
                <div className="att-progress-wrap" style={{ height: "8px" }}>
                  <div className="att-progress-bar" style={{ width: `${pct}%` }} />
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.65rem", color: "var(--text-muted)", marginTop: "0.25rem" }}>
                  <span>{userProfile.internshipStartDate}</span>
                  <span>{userProfile.internshipEndDate}</span>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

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

        {/* ── Today's meetings ─────────────── */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3 className="card-title">Today's Meetings</h3>
            <span className="card-badge">{todayMeetings.length}</span>
          </div>
          {todayMeetings.length === 0 ? (
            <div className="card-empty">No more meetings today.</div>
          ) : (
            <div className="meetings-list">
              {todayMeetings.slice(0, 4).map(m => (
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