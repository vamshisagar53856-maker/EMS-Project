// src/pages/common/MyAttendance.jsx
import React, { useState, useMemo } from "react";
import { useAuth } from "../../context/AuthContext";
import {
  useCollection,
  formatDate,
  formatTime,
} from "../../hooks/useFirestore";
import { useHolidays } from "../../hooks/useFirestoreExtensions";
import { where, orderBy } from "firebase/firestore";
import Layout from "../../components/common/Layout";
import { ADMIN_NAV, LEAD_NAV, EMPLOYEE_NAV } from "../../utils/navigation";

export default function MyAttendance() {
  const { userProfile } = useAuth();
  const uid = userProfile?.uid;
  const role = userProfile?.role;

  // Navigation based on role
  const navItems = role === "admin" ? ADMIN_NAV : role === "lead" ? LEAD_NAV : EMPLOYEE_NAV;
  const panelLabel = role === "admin" ? "Admin Panel" : role === "lead" ? "Team Lead Panel" : "Employee Portal";

  // ── Filters State ─────────────────────────────────────────
  const [dateRange, setDateRange] = useState("month"); // today, week, month, custom
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // ── Data Fetching ────────────────────────────────────────
  const attendanceConstraints = useMemo(() => [
    where("userId", "==", uid || "none"),
    orderBy("date", "desc")
  ], [uid]);

  const { data: attendance, loading: attLoading } = useCollection("attendance", attendanceConstraints);

  const leaveConstraints = useMemo(() => [
    where("userId", "==", uid || "none"),
    orderBy("fromDate", "desc")
  ], [uid]);

  const { data: leaves, loading: leaveLoading } = useCollection("leaveRequests", leaveConstraints);
  const { data: holidays, loading: holLoading } = useHolidays();

  // ── Filtering Logic ──────────────────────────────────────
  const filteredData = useMemo(() => {
    let start, end;
    const now = new Date();
    
    if (dateRange === "today") {
      const today = new Date().toISOString().split('T')[0];
      start = today;
      end = today;
    } else if (dateRange === "week") {
      const day = now.getDay();
      const diff = now.getDate() - day + (day === 0 ? -6 : 1); // adjust when day is sunday
      const monday = new Date(now.setDate(diff));
      start = monday.toISOString().split('T')[0];
      end = new Date().toISOString().split('T')[0];
    } else if (dateRange === "month") {
      start = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      end = new Date().toISOString().split('T')[0];
    } else {
      start = customStart;
      end = customEnd;
    }

    if (!start) return { attendance: [], leaves: [], holidays: [] };

    const att = attendance.filter(a => a.date >= start && (!end || a.date <= end));
    const lv = leaves.filter(l => (l.fromDate >= start && l.fromDate <= (end || '9999')) || (l.toDate >= start && l.toDate <= (end || '9999')));
    const hol = holidays.filter(h => h.date >= start && (!end || h.date <= end));

    return { attendance: att, leaves: lv, holidays: hol, start, end };
  }, [attendance, leaves, holidays, dateRange, customStart, customEnd]);

  // ── Analytics ────────────────────────────────────────────
  const stats = useMemo(() => {
    const { attendance: att, leaves: lv, start, end } = filteredData;
    if (!start || !end) return { present: 0, absent: 0, leaves: 0, rate: 0 };

    const presentDays = att.filter(a => a.status === "present" || a.status === "checked-out").length;
    const approvedLeaves = lv.filter(l => l.status === "approved").length;

    // Calculate total possible working days (weekdays only)
    let workingDays = 0;
    let curr = new Date(start);
    const stop = new Date(end);
    while (curr <= stop) {
      const day = curr.getDay();
      if (day !== 0 && day !== 6) {
        // Check if it's a holiday
        const dateStr = curr.toISOString().split('T')[0];
        if (!holidays.find(h => h.date === dateStr)) {
          workingDays++;
        }
      }
      curr.setDate(curr.getDate() + 1);
    }

    const absentDays = Math.max(0, workingDays - presentDays - approvedLeaves);
    const rate = workingDays > 0 ? Math.round((presentDays / workingDays) * 100) : 0;

    return {
      present: presentDays,
      absent: absentDays,
      leaves: approvedLeaves,
      rate
    };
  }, [filteredData, holidays]);

  // ── CSV Export ───────────────────────────────────────────
  const exportCSV = () => {
    const headers = ["Date", "Check-In", "Check-Out", "Hours", "Mode", "Status"];
    const rows = filteredData.attendance.map(a => [
      a.date,
      formatTime(a.checkIn),
      formatTime(a.checkOut),
      a.hoursWorked || 0,
      a.mode,
      a.status
    ]);
    
    const csvContent = [headers, ...rows].map(e => e.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `attendance_history_${uid}.csv`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const loading = attLoading || leaveLoading || holLoading;

  return (
    <Layout navItems={navItems} panelLabel={panelLabel}>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Attendance</h1>
          <p className="page-subtitle">Track your personal attendance history and analytics</p>
        </div>
        <button className="btn-primary" onClick={exportCSV}>
          📥 Download CSV
        </button>
      </div>

      {/* ── Summary Cards ───────────────────────────── */}
      <div className="kpi-grid">
        <div className="kpi-card kpi-card--blue">
          <div className="kpi-icon">📅</div>
          <div className="kpi-body">
            <span className="kpi-value">{stats.present}</span>
            <span className="kpi-label">Days Present</span>
            <span className="kpi-sub">Selected Period</span>
          </div>
        </div>
        <div className="kpi-card kpi-card--red">
          <div className="kpi-icon">❌</div>
          <div className="kpi-body">
            <span className="kpi-value">{stats.absent}</span>
            <span className="kpi-label">Days Absent</span>
            <span className="kpi-sub">Selected Period</span>
          </div>
        </div>
        <div className="kpi-card kpi-card--amber">
          <div className="kpi-icon">🌴</div>
          <div className="kpi-body">
            <span className="kpi-value">{stats.leaves}</span>
            <span className="kpi-label">Leaves Taken</span>
            <span className="kpi-sub">Selected Period</span>
          </div>
        </div>
        <div className="kpi-card kpi-card--green">
          <div className="kpi-icon">📈</div>
          <div className="kpi-body">
            <span className="kpi-value">{stats.rate}%</span>
            <span className="kpi-label">Attendance Rate</span>
            <span className="kpi-sub">Selected Period</span>
          </div>
        </div>
      </div>

      {/* ── Filters ─────────────────────────────────── */}
      <div className="dashboard-card" style={{ marginBottom: "1.5rem" }}>
        <div className="card-header">
          <h3 className="card-title">Filters</h3>
        </div>
        <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", alignItems: "flex-end" }}>
          <div className="form-group">
            <label className="form-label">Range</label>
            <select 
              className="form-input" 
              value={dateRange} 
              onChange={(e) => setDateRange(e.target.value)}
            >
              <option value="today">Today</option>
              <option value="week">This Week</option>
              <option value="month">This Month</option>
              <option value="custom">Custom Range</option>
            </select>
          </div>
          {dateRange === "custom" && (
            <>
              <div className="form-group">
                <label className="form-label">From</label>
                <input 
                  type="date" 
                  className="form-input" 
                  value={customStart} 
                  onChange={(e) => setCustomStart(e.target.value)} 
                />
              </div>
              <div className="form-group">
                <label className="form-label">To</label>
                <input 
                  type="date" 
                  className="form-input" 
                  value={customEnd} 
                  onChange={(e) => setCustomEnd(e.target.value)} 
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Attendance History ─────────────────────── */}
      <div className="dashboard-card" style={{ marginBottom: "1.5rem" }}>
        <div className="card-header">
          <h3 className="card-title">Attendance History</h3>
        </div>
        {loading ? (
          <div className="card-loading">Loading records...</div>
        ) : filteredData.attendance.length === 0 ? (
          <div className="card-empty">No records found for this period.</div>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Check-In</th>
                  <th>Check-Out</th>
                  <th>Hours</th>
                  <th>Mode</th>
                  <th>Breaks</th>
                  <th>Status</th>
                  <th>Late?</th>
                </tr>
              </thead>
              <tbody>
                {filteredData.attendance.map((a) => (
                  <tr key={a.id}>
                    <td>{formatDate(a.date)}</td>
                    <td>{formatTime(a.checkIn)}</td>
                    <td>{formatTime(a.checkOut)}</td>
                    <td>{a.hoursWorked ? `${a.hoursWorked.toFixed(1)}h` : "—"}</td>
                    <td style={{ textTransform: "capitalize" }}>{a.mode}</td>
                    <td>{(a.breaks || []).length}</td>
                    <td>
                      <span className={`status-pill status-pill--${a.status === "present" || a.status === "checked-out" ? "green" : "gray"}`}>
                        {a.status === "checked-out" ? "Completed" : a.status}
                      </span>
                    </td>
                    <td>
                      {a.isLate ? (
                        <span className="status-pill status-pill--red">
                          +{a.lateByMinutes}m
                        </span>
                      ) : a.checkIn ? (
                        <span className="status-pill status-pill--green">On time</span>
                      ) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Bottom Section: Leaves & Holidays ────────── */}
      <div className="dashboard-grid">
        {/* Leave History */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3 className="card-title">Leave History</h3>
          </div>
          {loading ? (
            <div className="card-loading">Loading...</div>
          ) : filteredData.leaves.length === 0 ? (
            <div className="card-empty">No leave requests in this period.</div>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>From</th>
                    <th>Status</th>
                    <th>By</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredData.leaves.map((l) => (
                    <tr key={l.id}>
                      <td style={{ textTransform: "capitalize" }}>{l.leaveType}</td>
                      <td>{formatDate(l.fromDate)}</td>
                      <td>
                        <span className={`status-pill status-pill--${
                          l.status === "approved" ? "green" : l.status === "rejected" ? "red" : "amber"
                        }`}>
                          {l.status}
                        </span>
                      </td>
                      <td>{l.reviewedBy || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Holiday History */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3 className="card-title">Holidays & Weekends</h3>
          </div>
          {loading ? (
            <div className="card-loading">Loading...</div>
          ) : filteredData.holidays.length === 0 ? (
            <div className="card-empty">No holidays in this period.</div>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Holiday</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredData.holidays.map((h) => (
                    <tr key={h.id}>
                      <td>{h.name}</td>
                      <td>{formatDate(h.date)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
