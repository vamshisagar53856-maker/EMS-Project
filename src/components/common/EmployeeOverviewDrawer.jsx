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
          <Section title="Basic Details" icon="👤">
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
              <Section title="Internship Details" icon="🎓">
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
          <Section title="Shift Details" icon="🕐">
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
          <Section title="Attendance (This Month)" icon="📊">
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
          <Section title="Tasks" icon="📋">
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
          <Section title="Leaves" icon="🌴">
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
