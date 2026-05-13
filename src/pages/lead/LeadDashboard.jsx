// src/pages/lead/LeadDashboard.jsx
import React from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useLeadData } from "../../context/LeadContext";
import { useMeeting } from "../../context/MeetingContext";
import { formatTime, getTodayStr, useAnnouncements } from "../../hooks/useFirestore";
import { LEAD_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";
import AttendanceCard from "../../components/attendance/AttendanceCard";

function calcHours(from, to) {
  return (to - from) / 3_600_000;
}

function KpiCard({ label, value, sub, icon, color, onClick, loading }) {
  if (loading) {
    return (
      <div className={`kpi-card kpi-card--${color}`}>
        <div className="skeleton skeleton-icon" />
        <div className="kpi-body" style={{ width: "100%" }}>
          <div className="skeleton skeleton-text" style={{ height: "24px", width: "40%" }} />
          <div className="skeleton skeleton-title" style={{ width: "60%" }} />
          <div className="skeleton skeleton-text" style={{ width: "80%" }} />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`kpi-card kpi-card--${color} ${onClick ? "kpi-card--clickable" : ""}`}
      onClick={onClick}
    >
      <div className="kpi-icon" style={{ fontSize: "24px" }}>{icon}</div>
      <div className="kpi-body">
        <span className="kpi-value">{value}</span>
        <span className="kpi-label">{label}</span>
        <span className="kpi-sub">{sub}</span>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════
const LeadDashboard = React.memo(function LeadDashboard() {
  const navigate = useNavigate();
  const { userProfile } = useAuth();
  const uid = userProfile?.uid || userProfile?.id;

  const {
    members,
    membersLoading,
    tasks,
    tasksLoading,
    allAttendance,
    attLoading,
    leaves = [],
    leavesLoading,
  } = useLeadData();
  const { data: announcements = [], loading: announcementsLoading } = useAnnouncements();
  const meeting = useMeeting();

  const todayStrISO = getTodayStr();

  const todayMeetings = React.useMemo(() => {
    const nowTime = new Date().getTime();
    return (meeting.todayMeetings || [])
      .filter((m) => {
        if (m.date !== todayStrISO) return false;
        const meetTime = new Date(`${m.date}T${m.endTime || m.time}`).getTime();
        return meetTime >= nowTime;
      })
      .sort((a, b) => a.time.localeCompare(b.time));
  }, [meeting.todayMeetings, todayStrISO]);



  const teamOnLeave = leaves.filter(
    (r) =>
      r.status === "approved" &&
      r.fromDate <= todayStrISO &&
      r.toDate >= todayStrISO,
  ).length;

  const pendingApprovals = leaves.filter(
    (r) => r.status === "pending_lead",
  ).length;

  // ── Team Stats ───────────────────────────────────────────
  const memberIds = new Set(members.map((m) => m.uid));
  const teamAtt = allAttendance.filter((a) => memberIds.has(a.userId));
  const presentDays = teamAtt.filter((a) => a.status === "present").length;
  const attendRate =
    members.length > 0 ? Math.round((presentDays / members.length) * 100) : 0;

  const pendingTasks = tasks.filter((t) => t.status !== "done").length;
  const completedTasks = tasks.filter((t) => t.status === "done").length;

  const navigateToAttendance = React.useCallback(
    () => navigate("/lead/attendance"),
    [navigate],
  );
  const navigateToTasks = React.useCallback(
    () => navigate("/lead/tasks"),
    [navigate],
  );
  const navigateToLeave = React.useCallback(
    () => navigate("/lead/leave"),
    [navigate],
  );

  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <Layout navItems={LEAD_NAV} panelLabel="Team Lead Panel">
      <div className="page-header">
        <div>
          <h1 className="page-title">Team Dashboard</h1>
          <p className="page-subtitle">{today}</p>
        </div>
        <div className="user-greeting">
          <span>Hello, {userProfile?.displayName?.split(" ")[0]} 👋</span>
        </div>
      </div>

      {/* ── KPI row ─────────────────────────── */}
      <div className="kpi-grid">
        <KpiCard
          label="Team Present"
          value={presentDays}
          sub="Today"
          icon="📅"
          color="blue"
          loading={attLoading}
          onClick={navigateToAttendance}
        />
        <KpiCard
          label="Attendance Rate"
          value={`${attendRate}%`}
          sub="Today"
          icon="📈"
          color="green"
          loading={membersLoading || attLoading}
          onClick={navigateToAttendance}
        />
        <KpiCard
          label="Team Pending Tasks"
          value={pendingTasks}
          sub={`${completedTasks} completed`}
          icon="✅"
          color="amber"
          loading={tasksLoading}
          onClick={navigateToTasks}
        />
        <KpiCard
          label="Pending Leaves"
          value={pendingApprovals}
          sub="Awaiting review"
          icon="⏳"
          color="purple"
          loading={leavesLoading}
          onClick={navigateToLeave}
        />
        <KpiCard
          label="Team on Leave"
          value={teamOnLeave}
          sub="Today"
          icon="🌴"
          color="blue"
          loading={leavesLoading}
          onClick={navigateToLeave}
        />
      </div>

      <div className="dashboard-grid">
        {/* ── Attendance widget (Shared Component) ── */}
        <AttendanceCard userId={uid} userProfile={userProfile} />

        {/* ── Team Today (Matches Employee UI structure) ── */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3 className="card-title">Team Today</h3>
          </div>
          {membersLoading || attLoading ? (
            <div className="attendance-list">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="attendance-row" style={{ opacity: 0.5 }}>
                  <div className="skeleton skeleton-icon" style={{ width: 32, height: 32 }} />
                  <div className="attendance-info" style={{ width: "100%" }}>
                    <div className="skeleton skeleton-title" style={{ width: "50%", height: 14 }} />
                    <div className="skeleton skeleton-text" style={{ width: "30%", height: 10 }} />
                  </div>
                </div>
              ))}
            </div>
          ) : members.length === 0 ? (
            <div className="card-empty">No team members.</div>
          ) : (
            <div
              style={{ display: "flex", flexDirection: "column", gap: "1rem" }}
            >
              {members.map((m) => {
                const att = teamAtt.find((a) => a.userId === m.uid);
                const tActiveBreak = att?.breaks?.find((b) => !b.endTime);
                const tLiveHours =
                  att?.checkIn && !att?.checkOut
                    ? calcHours(att.checkIn.toDate(), new Date())
                    : att?.hoursWorked || 0;
                return (
                  <div
                    key={m.uid}
                    style={{
                      borderBottom: "1px solid var(--border)",
                      paddingBottom: "0.75rem",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: "0.5rem",
                      }}
                    >
                      <strong>{m.displayName}</strong>
                      <span
                        style={{
                          textTransform: "capitalize",
                          fontSize: "0.85rem",
                          color: "var(--text-muted)",
                        }}
                      >
                        {att?.mode || "—"}
                      </span>
                    </div>
                    <div
                      className="attendance-status-grid"
                      style={{ marginBottom: tActiveBreak ? "0.5rem" : "0" }}
                    >
                      <div className="att-stat">
                        <span className="att-stat-label">Check In</span>
                        <span className="att-stat-value">
                          {att ? formatTime(att.checkIn) : "—"}
                        </span>
                      </div>
                      <div className="att-stat">
                        <span className="att-stat-label">Check Out</span>
                        <span className="att-stat-value">
                          {att?.checkOut ? formatTime(att.checkOut) : "—"}
                        </span>
                      </div>
                      <div className="att-stat">
                        <span className="att-stat-label">Hours</span>
                        <span className="att-stat-value">
                          {tLiveHours > 0 ? `${tLiveHours.toFixed(1)}h` : "—"}
                        </span>
                      </div>
                      <div className="att-stat">
                        <span className="att-stat-label">Status</span>
                        <span
                          className={`status-pill status-pill--${att?.status === "present" ? "green" : "gray"}`}
                        >
                          {att ? att.status : "absent"}
                        </span>
                      </div>
                    </div>
                    {tActiveBreak && (
                      <div
                        style={{
                          padding: "0.5rem",
                          backgroundColor: "#fff3cd",
                          borderRadius: "0.5rem",
                          fontSize: "0.8rem",
                          color: "#856404",
                          display: "flex",
                          justifyContent: "space-between",
                          marginTop: "0.5rem",
                        }}
                      >
                        <span>
                          ☕{" "}
                          {tActiveBreak.breakType === "tea1"
                            ? "Tea Break 1"
                            : tActiveBreak.breakType === "tea2"
                              ? "Tea Break 2"
                              : "Lunch Break"}
                        </span>
                        <span>Active</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Team tasks ──────────────────────── */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3 className="card-title">Team Tasks</h3>
            <a href="/lead/tasks" className="card-link">
              View all →
            </a>
          </div>
          {tasksLoading ? (
            <div className="task-list">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="task-row" style={{ opacity: 0.5 }}>
                  <div className="task-row-info" style={{ width: "100%" }}>
                    <div className="skeleton skeleton-title" style={{ width: "60%", height: 14 }} />
                    <div className="skeleton skeleton-text" style={{ width: "40%", height: 10 }} />
                  </div>
                </div>
              ))}
            </div>
          ) : tasks.length === 0 ? (
            <div className="card-empty">No team tasks assigned.</div>
          ) : (
            <div className="task-list">
              {tasks.slice(0, 4).map((t) => (
                <div key={t.id} className="task-row">
                  <div className="task-row-info">
                    <span className="task-row-title">{t.title}</span>
                    <span className="task-row-meta">
                      to {t.assignedToName} · due{" "}
                      {t.deadline?.toDate?.()?.toLocaleDateString?.("en-IN") ||
                        "—"}
                    </span>
                  </div>
                  <span
                    className={`status-pill status-pill--${
                      t.status === "done"
                        ? "green"
                        : t.status === "in_progress"
                          ? "blue"
                          : "gray"
                    }`}
                  >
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
          {meeting.todayMeetingsLoading ? (
            <div className="meetings-list">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="meeting-row" style={{ opacity: 0.5 }}>
                  <div className="skeleton skeleton-icon" style={{ width: 12, height: 12 }} />
                  <div className="meeting-info" style={{ width: "100%" }}>
                    <div className="skeleton skeleton-title" style={{ width: "40%", height: 14 }} />
                    <div className="skeleton skeleton-text" style={{ width: "20%", height: 10 }} />
                  </div>
                </div>
              ))}
            </div>
          ) : todayMeetings.length === 0 ? (
            <div className="card-empty">No more meetings today.</div>
          ) : (
            <div className="meetings-list">
              {todayMeetings.slice(0, 4).map((m) => (
                <div key={m.id} className="meeting-row">
                  <div className="meeting-dot" />
                  <div className="meeting-info">
                    <span className="meeting-title">{m.title}</span>
                    <span className="meeting-time">
                      {m.date} · {m.time}
                    </span>
                  </div>
                  {m.meetLink && (
                    <a
                      href={m.meetLink}
                      target="_blank"
                      rel="noreferrer"
                      className="meeting-join-btn"
                    >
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
          {announcementsLoading ? (
            <div className="announcements-list">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="announcement-row" style={{ opacity: 0.5 }}>
                  <div className="skeleton skeleton-icon" style={{ width: 8, height: 8 }} />
                  <div className="announcement-content" style={{ width: "100%" }}>
                    <div className="skeleton skeleton-title" style={{ width: "60%", height: 14 }} />
                    <div className="skeleton skeleton-text" style={{ width: "80%", height: 10 }} />
                  </div>
                </div>
              ))}
            </div>
          ) : announcements.length === 0 ? (
            <div className="card-empty">No announcements.</div>
          ) : (
            <div className="announcements-list">
              {announcements.slice(0, 3).map((a) => (
                <div
                  key={a.id}
                  className={`announcement-row priority-${a.priority}`}
                >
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
});

export default LeadDashboard;
