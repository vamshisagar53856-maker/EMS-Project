// src/pages/lead/LeadAttendance.jsx
// LeadAttendance now includes Team Lead's own attendance controls
// with check-in/check-out and breaks, plus team attendance view.
// Enhanced: Supports filtering via URL params for dashboard navigation.

import React from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import {
  formatTime,
} from "../../hooks/useFirestore";
import { useLeadData } from "../../context/LeadContext";
import { LEAD_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";
import { isPresent, isWorking, isCheckedOut } from "../../utils/attendanceStatus";

// ── Shared attachment helpers (same as AdminAnnouncements) ──
// ──────────────────────────────────────────────────────────────
// LeadAttendance (ENHANCED: Team Lead's own attendance + team view)
// ──────────────────────────────────────────────────────────────
export function LeadAttendance() {
  const { userProfile } = useAuth();
  const [searchParams] = useSearchParams();
  const uid = userProfile?.uid;

  // Get filter from URL params
  const filter = searchParams.get("filter");

  // Team & Other data from LeadContext
  const { 
    members, 
    allAttendance: allAtt, 
    attLoading: loading,
  } = useLeadData();


  // Team attendance processing (existing logic)
  const memberIds = new Set(members.map((m) => m.uid));
  const teamAtt = allAtt.filter(
    (a) => memberIds.has(a.userId) && a.userId !== uid,
  );
  const presentIds = new Set(teamAtt.map((a) => a.userId));

  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const rows = [
    ...teamAtt,
    ...members
      .filter((m) => !presentIds.has(m.uid))
      .map((m) => ({
        userId: m.uid,
        displayName: m.displayName,
        department: m.department,
        employeeId: m.employeeId,
        status: "absent",
        checkIn: null,
        checkOut: null,
        hoursWorked: 0,
        mode: "—",
        isLate: false,
      })),
  ];

  // Apply filtering based on URL param
  const filteredRows = rows.filter((row) => {
    if (!filter) return true;

    switch (filter) {
      case "present":
        return (
          isPresent(row) &&
          !(row.breaks || []).find((b) => !b.endTime)
        );
      case "absent":
        return !isPresent(row);
      case "onleave":
        return false; // Would need leave data integration
      default:
        return true;
    }
  });

  return (
    <Layout navItems={LEAD_NAV} panelLabel="Team Lead Panel">
      <div className="page-header">
        <h1 className="page-title">Team Attendance</h1>
        <p className="page-subtitle">{today}</p>
      </div>

      {/* Team Attendance Summary */}
      <div className="attendance-summary-row">
        <div className="summary-chip summary-chip--green">
          <span className="summary-chip-count">
            {
              teamAtt.filter(
                (a) =>
                  isPresent(a) &&
                  !(a.breaks || []).find((b) => !b.endTime),
              ).length
            }
          </span>
          <span className="summary-chip-label">Working</span>
        </div>
        <div className="summary-chip summary-chip--amber">
          <span className="summary-chip-count">
            {
              teamAtt.filter((a) => (a.breaks || []).find((b) => !b.endTime))
                .length
            }
          </span>
          <span className="summary-chip-label">On Break</span>
        </div>
        <div className="summary-chip summary-chip--red">
          <span className="summary-chip-count">
            {members.length - presentIds.size}
          </span>
          <span className="summary-chip-label">Absent</span>
        </div>
        <div className="summary-chip summary-chip--blue">
          <span className="summary-chip-count">
            {teamAtt.filter((a) => a.mode === "remote").length}
          </span>
          <span className="summary-chip-label">Remote</span>
        </div>
      </div>

      {loading ? (
        <div className="card-loading">Loading…</div>
      ) : (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Status</th>
                <th>Check-In</th>
                <th>Check-Out</th>
                <th>Hours</th>
                <th>Mode</th>
                <th>Breaks</th>
                <th>Late?</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((r, i) => {
                const activeBreak = (r.breaks || []).find((b) => !b.endTime);
                const statusLabel = activeBreak
                  ? activeBreak.breakType === "lunch"
                    ? "On Lunch"
                    : activeBreak.breakType === "tea1"
                      ? "On Tea 1"
                      : "On Tea 2"
                  : isWorking(r)
                    ? "Working"
                    : isCheckedOut(r)
                      ? (r.status === "AUTO-CHECKED-OUT" || r.status === "auto-checked-out" ? "Auto Checked-Out" : "Completed")
                      : r.status;
                const statusColor = activeBreak
                  ? "amber"
                  : isWorking(r)
                    ? "green"
                    : !isPresent(r)
                      ? "red"
                      : isCheckedOut(r)
                        ? "blue"
                        : "gray";
                return (
                  <tr key={r.userId + i}>
                    <td>
                      <div className="table-user-cell">
                        <div className="table-avatar">
                          {r.displayName?.slice(0, 2).toUpperCase()}
                        </div>
                        {r.displayName}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`status-pill status-pill--${statusColor}`}
                      >
                        {statusLabel}
                      </span>
                    </td>
                    <td>{formatTime(r.checkIn)}</td>
                    <td>{formatTime(r.checkOut)}</td>
                    <td>{r.hoursWorked > 0 ? `${r.hoursWorked}h` : "—"}</td>
                    <td style={{ textTransform: "capitalize" }}>{r.mode}</td>
                    <td>
                      {(r.breaks || []).length === 0 ? (
                        "—"
                      ) : (
                        <div style={{ fontSize: "0.75rem", lineHeight: 1.6 }}>
                          {(r.breaks || []).map((b, bi) => (
                            <div key={bi} style={{ whiteSpace: "nowrap" }}>
                              <span style={{ fontWeight: 600 }}>
                                {b.breakType === "tea1"
                                  ? "Tea1"
                                  : b.breakType === "tea2"
                                    ? "Tea2"
                                    : "Lunch"}
                              </span>{" "}
                              {formatTime(b.startTime)}
                              {b.endTime ? (
                                <span style={{ color: "#6c757d" }}>
                                  {" → "}
                                  {formatTime(b.endTime)}{" "}
                                  <span
                                    style={{
                                      color:
                                        b.duration >
                                        (b.breakType === "lunch" ? 45 : 30)
                                          ? "#e74c3c"
                                          : "#2ecc71",
                                    }}
                                  >
                                    ({b.duration}m)
                                  </span>
                                </span>
                              ) : (
                                <span
                                  style={{ color: "#f39c12", fontWeight: 700 }}
                                >
                                  {" "}
                                  (Active)
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                    <td>
                      {r.isLate ? (
                        <span className="status-pill status-pill--red">
                          +{r.lateByMinutes}m
                        </span>
                      ) : r.checkIn ? (
                        <span className="status-pill status-pill--green">
                          On time
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Layout>
  );
}
