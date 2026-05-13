// src/pages/admin/AdminDashboard.jsx
import React, { useState, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useAttendance } from "../../context/AttendanceContext";
import { useLeave } from "../../context/LeaveContext";
import { useMeeting } from "../../context/MeetingContext";
import { useEmployee } from "../../context/EmployeeContext";
import { useAnnouncements, formatTime, useAllUsers } from "../../hooks/useFirestore";
import { usePendingShiftRequests } from "../../hooks/useFirestoreExtensions";
import { ADMIN_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";
import AttendanceCard from "../../components/attendance/AttendanceCard";

/** Returns today's date as "YYYY-MM-DD" in local time. */
function getTodayStr() {
  const d = new Date();
  const yy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/**
 * Counts how many approved leave requests cover today's date.
 * A leave request covers today if: fromDate <= today <= toDate
 */
function countOnLeaveToday(leaveRequests) {
  const today = getTodayStr();
  return leaveRequests.filter(
    (r) => r.status === "approved" && r.fromDate <= today && r.toDate >= today,
  ).length;
}

const AdminDashboard = React.memo(function AdminDashboard() {
  const { userProfile } = useAuth();
  const navigate = useNavigate();
  const attendance = useAttendance();
  const leave = useLeave();
  const meeting = useMeeting();
  const employee = useEmployee();
  const { data: announcements = [] } = useAnnouncements();

  // ── Memoized Stats Calculation ──
  const stats = useMemo(() => {
    const employeeCount = employee.activeEmployeesCount;
    const internCount = employee.activeInternCount;
    const completingSoonCount = employee.internsCompletingSoonCount;
    const todayAttendance = attendance.todayAttendance || [];
    const onLeaveCount = leave.todayApprovedLeavesCount || 0;

    const present = todayAttendance.filter((a) => a.status === "present");
    const absent = Math.max(0, employeeCount - present.length - onLeaveCount);

    const attendRate =
      employeeCount > 0
        ? Math.round((present.length / employeeCount) * 100)
        : 0;

    const todayStrISO = getTodayStr();
    const nowTime = new Date().getTime();

    const todayMeetings = (meeting.todayMeetings || [])
      .filter((m) => {
        if (m.date !== todayStrISO) return false;
        const meetTime = new Date(`${m.date}T${m.endTime || m.time}`).getTime();
        return meetTime >= nowTime;
      })
      .sort((a, b) => a.time.localeCompare(b.time));

    return {
      employeeCount,
      internCount,
      completingSoonCount,
      present,
      absent,
      attendRate,
      todayMeetings,
      onLeaveCount,
    };
  }, [
    employee.activeEmployeesCount,
    employee.activeInternCount,
    employee.internsCompletingSoonCount,
    attendance.todayAttendance,
    leave.todayApprovedLeavesCount,
    meeting.todayMeetings,
  ]);

  const {
    employeeCount,
    internCount,
    completingSoonCount,
    present,
    absent,
    attendRate,
    todayMeetings,
    onLeaveCount,
  } = stats;

  const { data: employees = [] } = useAllUsers();

  const todayStr = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const uid = userProfile?.uid || userProfile?.id;

  // Navigation callbacks
  const navigateToEmployees = useCallback(() => navigate("/admin/employees"), [navigate]);
  const navigateToInterns = useCallback(() => navigate("/admin/employees?filter=interns"), [navigate]);

  const [previewState, setPreviewState] = useState({
    isOpen: false,
    title: "",
    users: [],
    actionLabel: "",
    actionPath: "",
  });

  const closePreview = useCallback(() => setPreviewState((p) => ({ ...p, isOpen: false })), []);
  const openPreview = useCallback((title, users, actionLabel, actionPath) => {
    setPreviewState({ isOpen: true, title, users, actionLabel, actionPath });
  }, []);

  return (
    <Layout navItems={ADMIN_NAV} panelLabel="Admin Portal">
      <div className="page-header">
        <div>
          <h1 className="page-title">Workspace Overview</h1>
          <p className="page-subtitle">Real-time metrics and daily operations</p>
        </div>
        <div className="user-greeting">
          <span>Hello, {userProfile?.displayName?.split(" ")[0]} 👋</span>
        </div>
      </div>

      {/* ── KPI Cards ─────────────────────────── */}
      <div className="kpi-grid">
        <KpiCard
          label="Total Employees"
          value={employeeCount}
          sub="Active headcount"
          loading={employee.employeesLoading}
          onClick={() => navigateToEmployees()}
          icon={
            <div
              style={{
                width: "45px",
                height: "45px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#1B4B31",
              }}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.8}
                stroke="currentColor"
                style={{
                  width: "32px",
                  height: "32px",
                }}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z"
                />
              </svg>
            </div>
          }
          color="blue"
        />
        <KpiCard
          label="Present Today"
          value={present.length}
          sub={`${attendRate}% attendance`}
          loading={employee.employeesLoading || attendance.todayLoading}
          onClick={() =>
            openPreview(
              "Present Today",
              present,
              "View Full Attendance",
              "/admin/attendance",
            )
          }
          icon={
            <div
              style={{
                width: "45px",
                height: "45px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#1b4b31",
              }}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                style={{
                  width: "30px",
                  height: "30px",
                }}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m4.5 12.75 6 6 9-13.5"
                />
              </svg>
            </div>
          }
          color="green"
        />
        <KpiCard
          label="Absent Today"
          value={absent}
          sub={`${employeeCount > 0 ? Math.round((absent / employeeCount) * 100) : 0
            }% absence`}
          loading={employee.employeesLoading || attendance.todayLoading || leave.todayApprovedLeavesLoading}
          onClick={() =>
            openPreview(
              "Absent Today",
              employees.filter(
                (emp) =>
                  emp.isActive &&
                  emp.role !== "admin" &&
                  !present.find((p) => p.userId === emp.uid),
              ),
              "View Full Attendance",
              "/admin/attendance",
            )
          }
          icon={
            <div
              style={{
                width: "45px",
                height: "45px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#1B4B31",
              }}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                style={{
                  width: "30px",
                  height: "30px",
                }}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18 18 6M6 6l12 12"
                />
              </svg>
            </div>
          }
          color="red"
        />
        {/* ── FIXED: uses leaveRequests to count on-leave employees ── */}
        <KpiCard
          label="On Leave Today"
          value={onLeaveCount}
          sub="Approved leaves"
          loading={leave.todayApprovedLeavesLoading}
          onClick={() =>
            openPreview(
              "On Leave Today",
              leave.allRequests
                .filter(
                  (r) =>
                    r.status === "approved" &&
                    r.fromDate <= getTodayStr() &&
                    r.toDate >= getTodayStr(),
                )
                .map((r) => ({ ...r, displayName: r.employeeName })),
              "Manage Leaves",
              "/admin/leave",
            )
          }
          icon={
            <div
              style={{
                width: "45px",
                height: "45px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#1B4B31",
              }}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                style={{
                  width: "30px",
                  height: "30px",
                }}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9"
                />
              </svg>
            </div>
          }
          color="amber"
        />
        <KpiCard
          label="Active Interns"
          value={internCount}
          sub={
            completingSoonCount > 0
              ? `${completingSoonCount} completing soon`
              : "All on track"
          }
          loading={employee.employeesLoading}
          onClick={() => navigateToInterns()}
          icon={
            <div
              style={{
                width: "45px",
                height: "45px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#1B4B31",
              }}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                style={{
                  width: "30px",
                  height: "30px",
                }}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4.26 10.147a60.438 60.438 0 0 0-.491 6.347A48.62 48.62 0 0 1 12 20.904a48.62 48.62 0 0 1 8.232-4.41 60.46 60.46 0 0 0-.491-6.347m-15.482 0a50.636 50.636 0 0 0-2.658-.813A59.906 59.906 0 0 1 12 3.493a59.903 59.903 0 0 1 10.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.717 50.717 0 0 1 12 13.489a50.702 50.702 0 0 1 7.74-3.342M6.75 15a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm0 0v-3.675A55.378 55.378 0 0 1 12 8.443m-7.007 11.55A5.981 5.981 0 0 0 6.75 15.75v-1.5"
                />
              </svg>
            </div>
          }
          color="purple"
        />
      </div>

      {/* ── Bottom grid ───────────────────────── */}
      <div className="dashboard-grid">
        {/* ── My Attendance Today (Shared Component) ── */}
        <AttendanceCard userId={uid} userProfile={userProfile} />

        {/* Today's check-ins */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3 className="card-title">Today's Attendance</h3>
            <span className="card-badge">{present.length} present</span>
          </div>
          {attendance.todayLoading ? (
            <div className="attendance-list">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className="attendance-row"
                  style={{ opacity: 0.5 }}
                >
                  <div
                    className="attendance-avatar"
                    style={{ background: "#e0e0e0", borderRadius: "50%" }}
                  ></div>
                  <div className="attendance-info">
                    <div
                      style={{
                        height: "16px",
                        background: "#e0e0e0",
                        marginBottom: "4px",
                        borderRadius: "4px",
                      }}
                    ></div>
                    <div
                      style={{
                        height: "12px",
                        background: "#e0e0e0",
                        width: "60%",
                        borderRadius: "4px",
                      }}
                    ></div>
                  </div>
                  <div className="attendance-time">
                    <div
                      style={{
                        height: "14px",
                        background: "#e0e0e0",
                        width: "80px",
                        borderRadius: "4px",
                      }}
                    ></div>
                    <div
                      style={{
                        height: "20px",
                        background: "#e0e0e0",
                        width: "60px",
                        borderRadius: "10px",
                        marginTop: "4px",
                      }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>
          ) : attendance.todayAttendance.length === 0 ? (
            <div className="card-empty">No check-ins yet today.</div>
          ) : (
            <div className="attendance-list">
              {attendance.todayAttendance.slice(0, 8).map((a) => (
                <div key={a.id} className="attendance-row">
                  <div className="attendance-avatar">
                    {a.displayName?.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="attendance-info">
                    <span className="attendance-name">{a.displayName}</span>
                    <span className="attendance-dept">{a.department}</span>
                  </div>
                  <div className="attendance-time">
                    <span className="attendance-checkin">
                      {formatTime(a.checkIn)}
                    </span>
                    <StatusPill status={a.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming meetings */}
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
              {todayMeetings.slice(0, 5).map((m) => (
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

        {/* Recent announcements */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3 className="card-title">Recent Announcements</h3>
          </div>
          {announcements.length === 0 ? (
            <div className="card-empty">No announcements yet.</div>
          ) : (
            <div className="announcements-list">
              {announcements.slice(0, 4).map((a) => (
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

        {/* Dept breakdown */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3 className="card-title">Department Breakdown</h3>
          </div>
          <DeptBreakdown users={employees} />
        </div>
      </div>

      {previewState.isOpen && (
        <PreviewModal
          state={previewState}
          onClose={closePreview}
          onAction={() => navigate(previewState.actionPath)}
        />
      )}
    </Layout>
  );
});

export default AdminDashboard;

// ── Sub-components ─────────────────────────────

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
      <div className="kpi-icon">{icon}</div>
      <div className="kpi-body">
        <span className="kpi-value">{value}</span>
        <span className="kpi-label">{label}</span>
        <span className="kpi-sub">{sub}</span>
      </div>
    </div>
  );
}

function PreviewModal({ state, onClose, onAction }) {
  const { title, users, actionLabel } = state;
  return (
    <div className="preview-modal-overlay" onClick={onClose}>
      <div
        className="preview-modal-content"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="preview-modal-header">
          <h3 className="preview-modal-title">{title}</h3>
          <button className="preview-modal-close" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="preview-modal-body">
          {users.length === 0 ? (
            <div className="card-empty">No records found.</div>
          ) : (
            <div className="attendance-list">
              {users.map((u, i) => (
                <div key={u.id || u.uid || i} className="attendance-row">
                  <div className="attendance-avatar">
                    {(u.displayName || u.name || "U").slice(0, 2).toUpperCase()}
                  </div>
                  <div className="attendance-info">
                    <span className="attendance-name">
                      {u.displayName || u.name}
                    </span>
                    <span className="attendance-dept">
                      {u.department || u.role}
                    </span>
                  </div>
                  <div className="attendance-time">
                    {u.checkIn && (
                      <span className="attendance-checkin">
                        {formatTime(u.checkIn)}
                      </span>
                    )}
                    <StatusPill status={u.status || "—"} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="preview-modal-footer">
          <button className="btn-primary" onClick={onAction}>
            {actionLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function StatusPill({ status }) {
  const map = {
    present: { label: "Present", cls: "green" },
    absent: { label: "Absent", cls: "red" },
    wfh: { label: "WFH", cls: "blue" },
    leave: { label: "Leave", cls: "amber" },
  };
  const s = map[status] || { label: status, cls: "gray" };
  return <span className={`status-pill status-pill--${s.cls}`}>{s.label}</span>;
}

function DeptBreakdown({ users }) {
  const depts = {};
  users.forEach((u) => {
    depts[u.department] = (depts[u.department] || 0) + 1;
  });
  const sorted = Object.entries(depts).sort((a, b) => b[1] - a[1]);
  const max = sorted[0]?.[1] || 1;

  if (sorted.length === 0) return <div className="card-empty">No data.</div>;

  return (
    <div className="dept-breakdown">
      {sorted.map(([dept, count]) => (
        <div key={dept} className="dept-row">
          <span className="dept-name">{dept}</span>
          <div className="dept-bar-wrap">
            <div
              className="dept-bar"
              style={{ width: `${(count / max) * 100}%` }}
            />
          </div>
          <span className="dept-count">{count}</span>
        </div>
      ))}
    </div>
  );
}
