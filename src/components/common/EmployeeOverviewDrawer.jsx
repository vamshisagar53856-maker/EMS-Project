// src/components/common/EmployeeOverviewDrawer.jsx


import React, { useState, useEffect, useMemo } from "react";
import {
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  limit,
} from "firebase/firestore";
import { db } from "../../firebase/config";

// ── Lazy data hooks (subscribe only when userId is set) ─────

function useEmployeeAttendance(userId) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) { setData([]); setLoading(false); return; }
    setLoading(true);
    const now = new Date();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const from = `${now.getFullYear()}-${mm}-01`;
    const to = `${now.getFullYear()}-${mm}-31`;

    const q = query(
      collection(db, "attendance"),
      where("userId", "==", userId),
      where("date", ">=", from),
      where("date", "<=", to),
      orderBy("date", "desc"),
    );
    const unsub = onSnapshot(q, (snap) => {
      setData(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });
    return unsub;
  }, [userId]);

  return { data, loading };
}

function useEmployeeTasks(userId) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) { setData([]); setLoading(false); return; }
    setLoading(true);
    const q = query(
      collection(db, "tasks"),
      where("assignedTo", "==", userId),
      orderBy("createdAt", "desc"),
      limit(20),
    );
    const unsub = onSnapshot(q, (snap) => {
      setData(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });
    return unsub;
  }, [userId]);

  return { data, loading };
}

function useEmployeeLeaves(userId) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) { setData([]); setLoading(false); return; }
    setLoading(true);
    const q = query(
      collection(db, "leaveRequests"),
      where("userId", "==", userId),
      orderBy("createdAt", "desc"),
      limit(20),
    );
    const unsub = onSnapshot(q, (snap) => {
      setData(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });
    return unsub;
  }, [userId]);

  return { data, loading };
}

function useEmployeeShiftAssignment(userId) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) { setData([]); setLoading(false); return; }
    setLoading(true);
    const q = query(
      collection(db, "shiftAssignments"),
      where("userId", "==", userId),
    );
    const unsub = onSnapshot(q, (snap) => {
      setData(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });
    return unsub;
  }, [userId]);

  return { data, loading };
}

// ── Helper: format Firestore Timestamp ──────────────────────
function localNormalizeStatus(status) {
  const s = String(status || "PENDING").toUpperCase();
  if (s === "TODO" || s === "PENDING" || s === "TO DO") return "PENDING";
  if (s === "IN_PROGRESS" || s === "IN-PROGRESS" || s === "IN PROGRESS" || s === "DOING") return "IN_PROGRESS";
  if (s === "DONE" || s === "COMPLETED" || s === "COMPLETE") return "COMPLETED";
  if (s === "BLOCKED") return "BLOCKED";
  return "PENDING";
}

function fmtTs(ts) {
  if (!ts) return "—";
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
}
function fmtDate(ts) {
  if (!ts) return "—";
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

// ── Main Component ──────────────────────────────────────────

export default function EmployeeOverviewDrawer({ user, shifts, allUsers, onClose }) {
  const uid = user?.uid;

  // Lazy-load data only when drawer is open
  const { data: attendance, loading: attLoad } = useEmployeeAttendance(uid);
  const { data: tasks, loading: taskLoad } = useEmployeeTasks(uid);
  const { data: leaves, loading: leaveLoad } = useEmployeeLeaves(uid);
  const { data: shiftAssignments, loading: shiftLoad } = useEmployeeShiftAssignment(uid);

  // ── Derived Stats ─────────────────────────────────────────

  const teamLead = useMemo(() => {
    if (!user?.teamLeadId && !user?.teamId) return null;
    const leadId = user.teamLeadId || user.teamId;
    return allUsers?.find((u) => u.uid === leadId) || null;
  }, [user, allUsers]);

  const currentAssignment = useMemo(() => {
    return shiftAssignments.find((a) => a.status === "APPROVED") || shiftAssignments[0] || null;
  }, [shiftAssignments]);

  const currentShift = useMemo(() => {
    if (!currentAssignment) return null;
    return shifts?.find((s) => s.id === currentAssignment.shiftId) || null;
  }, [currentAssignment, shifts]);

  const attStats = useMemo(() => {
    const present = attendance.filter((a) => a.status === "present" || a.status === "checked-out").length;
    const late = attendance.filter((a) => a.isLate).length;
    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const dayOfMonth = now.getDate();
    // Only count weekdays up to today
    let workDays = 0;
    for (let i = 1; i <= dayOfMonth; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), i);
      const dow = d.getDay();
      if (dow !== 0 && dow !== 6) workDays++;
    }
    const absent = Math.max(0, workDays - present);
    const pct = workDays > 0 ? Math.round((present / workDays) * 100) : 0;
    return { present, absent, late, pct, workDays };
  }, [attendance]);

  const taskStats = useMemo(() => {
    const total = tasks.length;
    const done = tasks.filter((t) => localNormalizeStatus(t.status) === "COMPLETED").length;
    const pending = tasks.filter((t) => localNormalizeStatus(t.status) === "PENDING").length;
    const inProgress = tasks.filter((t) => localNormalizeStatus(t.status) === "IN_PROGRESS").length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, pending, inProgress, pct };
  }, [tasks]);

  const leaveStats = useMemo(() => {
    const total = leaves.length;
    const approved = leaves.filter((l) => l.status === "approved").length;
    const pending = leaves.filter((l) => l.status === "pending_lead" || l.status === "pending_admin").length;
    const rejected = leaves.filter((l) => l.status === "rejected").length;
    return { total, approved, pending, rejected };
  }, [leaves]);

  const leaveBalance = user?.leaveBalance || {};

  if (!user) return null;

  const loading = attLoad || taskLoad || leaveLoad || shiftLoad;

  return (
    <>
      {/* Backdrop */}
      <div className="drawer-backdrop" onClick={onClose} />

      {/* Drawer */}
      <div className="employee-drawer">
        {/* Header */}
        <div className="drawer-header">
          <div className="drawer-header-info">
            <div className="drawer-avatar">
              {user.displayName?.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <h2 className="drawer-name">{user.displayName}</h2>
              <p className="drawer-meta">
                {user.designation || user.role} • {user.department}
              </p>
            </div>
          </div>
          <button className="drawer-close" onClick={onClose}>✕</button>
        </div>

        {/* Body */}
        <div className="drawer-body">

          {/* ── BASIC DETAILS ──────────────────────────── */}
          <Section
  title="Basic Details"
  icon={
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth="1.5"
      stroke="currentColor"
      width="18"
      height="18"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z"
      />
    </svg>
  }
>
            <InfoGrid>
              <InfoItem label="Employee ID" value={user.employeeId || "—"} mono />
              <InfoItem label="Email" value={user.email} />
              <InfoItem label="Department" value={user.department || "—"} />
              <InfoItem label="Role" value={
                <span className={`status-pill status-pill--${
                  user.role === "admin" ? "blue" : user.role === "lead" ? "purple" : "gray"
                }`}>
                  {user.role === "admin" ? "Admin" : user.role === "lead" ? "Team Lead" : "Employee"}
                </span>
              } />
              {user.role === "employee" && (
                <InfoItem label="Team Lead" value={teamLead ? teamLead.displayName : "Not assigned"} />
              )}
              <InfoItem label="Joined" value={
                user.joiningDate
                  ? new Date(user.joiningDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
                  : (user.createdAt ? fmtDate(user.createdAt) : "Not Available")
              } />
              <InfoItem label="Status" value={
                <span className={`status-pill status-pill--${user.isActive ? "green" : "red"}`}>
                  {user.isActive ? "Active" : "Inactive"}
                </span>
              } />
            </InfoGrid>
          </Section>

          {/* ── INTERNSHIP DETAILS (only for interns) ───── */}
          {(user.employmentType === "paid-intern" || user.employmentType === "unpaid-intern" || user.employmentType === "intern") && (() => {
            // Use joiningDate as the authoritative start; fall back to internshipStartDate
            const startStr = user.internshipStartDate || user.joiningDate || null;
            const start = startStr ? new Date(startStr) : null;
            const end = user.internshipEndDate ? new Date(user.internshipEndDate) : null;
            const now = new Date();
            const duration = user.internshipDuration || 3;
            const totalDays = start && end ? Math.ceil((end - start) / 86400000) : (duration * 30);
            const elapsed = start ? Math.ceil((now - start) / 86400000) : 0;
            const remaining = end ? Math.max(0, Math.ceil((end - now) / 86400000)) : 0;
            const pct = totalDays > 0 ? Math.min(100, Math.round((elapsed / totalDays) * 100)) : 0;
            const remainLabel = remaining <= 0 ? "Completed"
              : remaining <= 30 ? `${remaining} Days`
              : `${Math.floor(remaining / 30)} Months ${remaining % 30} Days`;
            const status = user.internshipStatus === "converted" ? "Converted"
              : remaining <= 0 ? "Completed"
              : remaining <= 15 ? "Completing Soon"
              : "Active";
            const statusColor = status === "Converted" ? "blue"
              : status === "Completed" ? "green"
              : status === "Completing Soon" ? "amber"
              : "green";
            const internTypeName = user.employmentType === "unpaid-intern" ? "Unpaid Intern" : "Paid Intern";
            return (
              <Section
  title="Internship Details"
  icon={
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth="1.5"
      stroke="currentColor"
      width="18"
      height="18"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4.26 10.147a60.438 60.438 0 0 0-.491 6.347A48.62 48.62 0 0 1 12 20.904a48.62 48.62 0 0 1 8.232-4.41 60.46 60.46 0 0 0-.491-6.347m-15.482 0a50.636 50.636 0 0 0-2.658-.813A59.906 59.906 0 0 1 12 3.493a59.903 59.903 0 0 1 10.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.717 50.717 0 0 1 12 13.489a50.702 50.702 0 0 1 7.74-3.342M6.75 15a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm0 0v-3.675A55.378 55.378 0 0 1 12 8.443m-7.007 11.55A5.981 5.981 0 0 0 6.75 15.75v-1.5"
      />
    </svg>
  }
>
                <InfoGrid>
                  <InfoItem label="Type" value={internTypeName} />
                  <InfoItem label="Duration" value={`${duration} month${duration !== 1 ? "s" : ""}`} />
                  <InfoItem label="Started" value={startStr || "—"} mono />
                  <InfoItem label="Ends" value={user.internshipEndDate || "—"} mono />
                  <InfoItem label="Remaining" value={remainLabel} />
                  <InfoItem label="Status" value={
                    <span className={`status-pill status-pill--${statusColor}`}>{status}</span>
                  } />
                </InfoGrid>
                <div style={{ marginTop: "0.625rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.68rem", color: "var(--text-muted)", marginBottom: "0.25rem" }}>
                    <span>Progress</span>
                    <span style={{ fontWeight: 700 }}>{pct}%</span>
                  </div>
                  <div className="att-progress-wrap">
                    <div className="att-progress-bar" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </Section>
            );
          })()}

          {/* ── SHIFT DETAILS ──────────────────────────── */}
          <Section
  title="Shift Details"
  icon={
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth="1.5"
      stroke="currentColor"
      width="18"
      height="18"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99"
      />
    </svg>
  }
>
            {shiftLoad ? <MiniLoader /> : currentShift ? (
              <InfoGrid>
                <InfoItem label="Current Shift" value={
                  <span style={{ fontWeight: 700 }}>{currentShift.name}</span>
                } />
                <InfoItem label="Timing" value={`${currentShift.startTime} — ${currentShift.endTime}`} mono />
                <InfoItem label="Status" value={
                  <ShiftStatusPill status={currentAssignment?.status} />
                } />
                <InfoItem label="Assigned By" value={
                  currentAssignment?.assignedByRole === "admin" ? "Admin" : "Team Lead"
                } />
              </InfoGrid>
            ) : (
              <p className="drawer-empty">No shift assigned</p>
            )}
          </Section>

          {/* ── ATTENDANCE DETAILS ──────────────────────── */}
          <Section
  title="Attendance (This Month)"
  icon={
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth="1.5"
      stroke="currentColor"
      width="18"
      height="18"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M7.5 14.25v2.25m3-4.5v4.5m3-6.75v6.75m3-9v9M6 20.25h12A2.25 2.25 0 0 0 20.25 18V6A2.25 2.25 0 0 0 18 3.75H6A2.25 2.25 0 0 0 3.75 6v12A2.25 2.25 0 0 0 6 20.25Z"
      />
    </svg>
  }
>
            {attLoad ? <MiniLoader /> : (
              <>
                <div className="stat-row">
                  <StatBox label="Present" value={attStats.present} color="var(--green)" />
                  <StatBox label="Absent" value={attStats.absent} color="var(--red, #ef4444)" />
                  <StatBox label="Late" value={attStats.late} color="var(--amber)" />
                  <StatBox label="Attendance" value={`${attStats.pct}%`} color="var(--brand-accent)" />
                </div>
                <div className="att-progress-wrap">
                  <div className="att-progress-bar" style={{ width: `${attStats.pct}%` }} />
                </div>
                {/* Recent 5 records */}
                {attendance.length > 0 && (
                  <div className="recent-att">
                    <p className="recent-att-title">Recent Activity</p>
                    {attendance.slice(0, 5).map((a) => (
                      <div key={a.id} className="recent-att-row">
                        <span className="recent-att-date">{a.date}</span>
                        <span className={`status-pill status-pill--${
                          a.status === "present" || a.status === "checked-out" ? "green" : "red"
                        }`} style={{ fontSize: "0.65rem" }}>
                          {a.status === "checked-out" ? "Done" : a.status}
                        </span>
                        <span className="recent-att-time">
                          {fmtTs(a.checkIn)}{a.checkOut ? ` — ${fmtTs(a.checkOut)}` : ""}
                        </span>
                        {a.isLate && <span className="late-badge">LATE</span>}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </Section>

          {/* ── TASK DETAILS ────────────────────────────── */}
          <Section
  title="Tasks"
  icon={
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="18"
      height="18"
      fill="currentColor"
      viewBox="0 0 16 16"
    >
      <path d="M3 14.5A1.5 1.5 0 0 1 1.5 13V3A1.5 1.5 0 0 1 3 1.5h8a.5.5 0 0 1 0 1H3a.5.5 0 0 0-.5.5v10a.5.5 0 0 0 .5.5h10a.5.5 0 0 0 .5-.5V8a.5.5 0 0 1 1 0v5a1.5 1.5 0 0 1-1.5 1.5H3z" />
      <path d="m8.354 10.354 7-7a.5.5 0 0 0-.708-.708L8 9.293 5.354 6.646a.5.5 0 1 0-.708.708l3 3a.5.5 0 0 0 .708 0z" />
    </svg>
  }
>
            {taskLoad ? <MiniLoader /> : (
              <>
                <div className="stat-row">
                  <StatBox label="Total" value={taskStats.total} color="var(--text-primary)" />
                  <StatBox label="Done" value={taskStats.done} color="var(--green)" />
                  <StatBox label="Pending" value={taskStats.pending} color="var(--amber)" />
                  <StatBox label="In Progress" value={taskStats.inProgress} color="var(--blue, #3b82f6)" />
                </div>
                {taskStats.total > 0 && (
                  <div className="att-progress-wrap">
                    <div className="att-progress-bar att-progress-bar--blue" style={{ width: `${taskStats.pct}%` }} />
                  </div>
                )}
                <p className="drawer-stat-note">{taskStats.pct}% completion rate</p>
              </>
            )}
          </Section>

          {/* ── LEAVE DETAILS ──────────────────────────── */}
          <Section
  title="Leaves"
  icon={
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth="1.5"
      stroke="currentColor"
      width="18"
      height="18"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"
      />
    </svg>
  }
>
            {leaveLoad ? <MiniLoader /> : (
              <>
                <div className="stat-row">
                  <StatBox label="Total" value={leaveStats.total} color="var(--text-primary)" />
                  <StatBox label="Approved" value={leaveStats.approved} color="var(--green)" />
                  <StatBox label="Pending" value={leaveStats.pending} color="var(--amber)" />
                  <StatBox label="Rejected" value={leaveStats.rejected} color="var(--red, #ef4444)" />
                </div>
                {/* Leave Balance */}
                {Object.keys(leaveBalance).length > 0 && (
                  <div className="leave-bal-grid">
                    <p className="recent-att-title">Leave Balance</p>
                    <div className="stat-row">
                      {Object.entries(leaveBalance).map(([type, bal]) => (
                        <StatBox key={type} label={type} value={bal} color="var(--brand-accent)" />
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </Section>

        </div>
      </div>
    </>
  );
}

// ── Sub-components ──────────────────────────────────────────

function Section({ title, icon, children }) {
  return (
    <div className="drawer-section">
      <h3 className="drawer-section-title">{icon} {title}</h3>
      {children}
    </div>
  );
}

function InfoGrid({ children }) {
  return <div className="drawer-info-grid">{children}</div>;
}

function InfoItem({ label, value, mono }) {
  return (
    <div className="drawer-info-item">
      <span className="drawer-info-label">{label}</span>
      <span className={`drawer-info-value${mono ? " mono" : ""}`}>
        {value}
      </span>
    </div>
  );
}

function StatBox({ label, value, color }) {
  return (
    <div className="drawer-stat-box">
      <span className="drawer-stat-value" style={{ color }}>{value}</span>
      <span className="drawer-stat-label">{label}</span>
    </div>
  );
}

function ShiftStatusPill({ status }) {
  if (!status) return <span className="status-pill status-pill--gray">NONE</span>;
  let color = "gray";
  if (status === "APPROVED") color = "green";
  if (status.includes("PENDING")) color = "amber";
  if (status === "REJECTED") color = "red";
  return (
    <span className={`status-pill status-pill--${color}`}>
      {status.replace(/_/g, " ")}
    </span>
  );
}

function MiniLoader() {
  return <div className="drawer-mini-loader">Loading…</div>;
}
