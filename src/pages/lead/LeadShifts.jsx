// src/pages/lead/LeadShifts.jsx
// ============================================================
// Team Lead page for Shift Management.
// Leads can view defined shifts and assign them to their
// team members (but cannot create/delete shifts).
// ============================================================

import React, { useEffect, useState, useMemo } from "react";
import { useAuth } from "../../context/AuthContext";
import {
  useShifts,
  useAllShiftAssignments,
  assignShift,
  removeShiftAssignment,
} from "../../hooks/useFirestoreExtensions";
import { useLeadData } from "../../context/LeadContext";
import { LEAD_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";

// ── Format 24h → 12h ─────────────────────────────────────
function fmt12(time24) {
  if (!time24) return "";
  const [h, m] = time24.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
}

function calcDuration(start, end) {
  if (!start || !end) return "";
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  let mins = eh * 60 + em - (sh * 60 + sm);
  if (mins < 0) mins += 1440;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h${m ? ` ${m}m` : ""}`;
}

const SHIFT_TYPE_COLORS = {
  morning: "amber",
  evening: "blue",
  night: "purple",
  custom: "gray",
};

const SHIFT_TYPE_ICONS = {
  morning: "🌅",
  evening: "🌆",
  night: "🌙",
  custom: "⚙️",
};

export default function LeadShifts() {
  const { userProfile } = useAuth();
  const { members, membersLoading: mLoad } = useLeadData();
  const { data: shifts, loading: sLoad } = useShifts();
  const { data: assignments, loading: aLoad } = useAllShiftAssignments();

  const [localAssignments, setLocalAssignments] = useState([]);
  const [assignState, setAssignState] = useState({});
  const [assigning, setAssigning] = useState({});
  const [assignMsg, setAssignMsg] = useState("");

  useEffect(() => {
    setLocalAssignments(assignments);
  }, [assignments]);

  // Filter assignments to only this lead's team
  const memberIds = useMemo(
    () => new Set(members.map((m) => m.uid)),
    [members],
  );

  const assignmentMap = useMemo(() => {
    const m = {};
    for (const a of localAssignments) {
      if (memberIds.has(a.userId) && a.shiftId) m[a.userId] = a;
    }
    return m;
  }, [localAssignments, memberIds]);

  const assignedCount = useMemo(
    () =>
      localAssignments.filter((a) => memberIds.has(a.userId) && a.shiftId)
        .length,
    [localAssignments, memberIds],
  );

  const unassignedCount = useMemo(
    () => Math.max(0, members.length - assignedCount),
    [members.length, assignedCount],
  );

  async function handleAssign(userId) {
    const shiftId = assignState[userId];
    console.log("[LeadShifts] handleAssign called", { userId, shiftId });

    if (!shiftId) {
      console.warn("[LeadShifts] No shift selected for", userId);
      return;
    }
    const shift = shifts.find((s) => s.id === shiftId);
    if (!shift) {
      console.warn("[LeadShifts] Shift not found for id", shiftId);
      return;
    }
    if (!userProfile?.uid) {
      console.warn("[LeadShifts] userProfile not ready");
      return;
    }

    setAssigning((a) => ({ ...a, [userId]: true }));
    try {
      const member = members.find(m => m.uid === userId);
      await assignShift({
        userId,
        employeeId: member?.employeeId || "",
        employeeName: member?.displayName || "",
        shiftId,
        shiftName: shift.name,
        shiftStart: shift.startTime,
        shiftEnd: shift.endTime,
        assignedBy: userProfile.uid,
        assignedByRole: "lead",
        teamLeadId: userProfile.uid,
        status: "PENDING_ADMIN",
      });
      console.log("[LeadShifts] request success", { userId, shiftId });
      setAssignState((s) => ({ ...s, [userId]: "" }));
      setAssignMsg(`Shift request for "${shift.name}" submitted to Admin.`);
      setTimeout(() => setAssignMsg(""), 4000);
    } catch (err) {
      console.error("[LeadShifts] assign:", err);
    }
    setAssigning((a) => ({ ...a, [userId]: false }));
  }

  async function handleUnassign(assignmentId) {
    if (!window.confirm("Remove shift assignment/request?")) return;
    setAssigning((a) => ({ ...a, [assignmentId]: true }));
    try {
      await removeShiftAssignment(assignmentId);
    } catch (err) {
      console.error(err);
    }
    setAssigning((a) => ({ ...a, [assignmentId]: false }));
  }

  const loading = mLoad || sLoad || aLoad;

  return (
    <Layout navItems={LEAD_NAV} panelLabel="Team Lead Panel">
      <div className="page-header">
        <div>
          <h1 className="page-title">🔄 Shift Assignment</h1>
          <p className="page-subtitle">
            Assign work shifts to your team members.
          </p>
        </div>
      </div>

      {/* Summary chips */}
      <div
        className="attendance-summary-row"
        style={{ marginBottom: "1.5rem" }}
      >
        <div className="summary-chip summary-chip--blue">
          <span className="summary-chip-count">{members.length}</span>
          <span className="summary-chip-label">Team Members</span>
        </div>
        <div className="summary-chip summary-chip--green">
          <span className="summary-chip-count">{assignedCount}</span>
          <span className="summary-chip-label">Assigned</span>
        </div>
        <div className="summary-chip summary-chip--amber">
          <span className="summary-chip-count">{unassignedCount}</span>
          <span className="summary-chip-label">Unassigned</span>
        </div>
        <div className="summary-chip summary-chip--green">
          <span className="summary-chip-count">{shifts.length}</span>
          <span className="summary-chip-label">Shifts Available</span>
        </div>
      </div>

      {/* Shift reference cards */}
      {!sLoad && shifts.length > 0 && (
        <div style={{ marginBottom: "1.5rem" }}>
          <h3
            style={{
              fontSize: "0.8rem",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              color: "var(--text-muted)",
              marginBottom: "0.75rem",
            }}
          >
            Available Shifts
          </h3>
          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
            {shifts.map((s) => {
              const color = SHIFT_TYPE_COLORS[s.type] || "gray";
              const icon = SHIFT_TYPE_ICONS[s.type] || "⚙️";
              return (
                <div
                  key={s.id}
                  style={{
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius)",
                    padding: "0.6rem 1rem",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.5rem",
                    fontSize: "0.82rem",
                  }}
                >
                  <span>{icon}</span>
                  <div>
                    <div style={{ fontWeight: 700 }}>{s.name}</div>
                    <div
                      style={{
                        color: "var(--text-muted)",
                        fontSize: "0.75rem",
                      }}
                    >
                      {fmt12(s.startTime)} → {fmt12(s.endTime)} (
                      {calcDuration(s.startTime, s.endTime)})
                    </div>
                  </div>
                  <span
                    className={`status-pill status-pill--${color}`}
                    style={{ marginLeft: "0.25rem" }}
                  >
                    {s.type}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Team member assignment table */}
      {loading ? (
        <div className="card-loading">Loading…</div>
      ) : members.length === 0 ? (
        <div className="card-empty">No team members found.</div>
      ) : (
        <>
          {assignMsg && (
            <div
              style={{
                background: "var(--green-bg)",
                color: "var(--green-text)",
                border: "1px solid var(--green)",
                borderRadius: "var(--radius)",
                padding: "0.65rem 1rem",
                fontSize: "0.85rem",
                marginBottom: "0.75rem",
              }}
            >
              ✅ {assignMsg}
            </div>
          )}
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Department</th>
                  <th>Current Shift</th>
                  <th>Assign Shift</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const selShift = assignState[m.uid] ?? "";
                  const isAssigning = assigning[m.uid];

                  return (
                    <tr key={m.uid}>
                      <td>
                        <div className="table-user-cell">
                          <div className="table-avatar">
                            {m.displayName?.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div style={{ fontWeight: 600 }}>
                              {m.displayName}
                            </div>
                            <div
                              style={{
                                fontSize: "0.72rem",
                                color: "var(--text-muted)",
                              }}
                            >
                              {m.employeeId}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>{m.department || "—"}</td>
                      <td>
                        {(() => {
                          const active = localAssignments.find(a => a.userId === m.uid && a.status === 'APPROVED');
                          const pending = localAssignments.find(a => a.userId === m.uid && a.status === 'PENDING_ADMIN');
                          
                          if (active) {
                            const activeShift = shifts.find(s => s.id === active.shiftId);
                            return (
                              <div>
                                <div style={{ fontWeight: 600, fontSize: "0.85rem" }}>
                                  {SHIFT_TYPE_ICONS[activeShift?.type] || "⚙️"} {active.shiftName}
                                </div>
                                {activeShift && (
                                  <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>
                                    {fmt12(activeShift.startTime)} → {fmt12(activeShift.endTime)}
                                  </div>
                                )}
                                <span className="status-pill status-pill--green" style={{fontSize: '0.65rem', marginTop: '4px'}}>Approved</span>
                              </div>
                            );
                          }
                          
                          if (pending) {
                            return (
                              <div>
                                <div style={{ fontWeight: 600, fontSize: "0.85rem", opacity: 0.6 }}>
                                  {pending.shiftName}
                                </div>
                                <span className="status-pill status-pill--amber" style={{fontSize: '0.65rem', marginTop: '4px'}}>Pending Admin</span>
                              </div>
                            );
                          }

                          return <span className="status-pill status-pill--gray">Not Assigned</span>;
                        })()}
                      </td>
                      <td>
                        <select
                          className="filter-select"
                          value={selShift}
                          onChange={(e) =>
                            setAssignState((s) => ({
                              ...s,
                              [m.uid]: e.target.value,
                            }))
                          }
                          style={{ minWidth: "180px" }}
                        >
                          <option value="">Select shift…</option>
                          {shifts.map((s) => (
                            <option key={s.id} value={s.id}>
                              {SHIFT_TYPE_ICONS[s.type]} {s.name} (
                              {fmt12(s.startTime)})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <div className="action-btns">
                          <button
                            className="btn-success-sm"
                            onClick={() => handleAssign(m.uid)}
                            disabled={!selShift || !!isAssigning}
                          >
                            {isAssigning ? "…" : "Request"}
                          </button>
                          {(() => {
                            const latest = localAssignments.find(a => a.userId === m.uid);
                            return latest ? (
                              <button
                                className="btn-danger-sm"
                                onClick={() => handleUnassign(latest.id)}
                                disabled={!!isAssigning}
                              >
                                ✕
                              </button>
                            ) : null;
                          })()}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Layout>
  );
}
