// src/pages/admin/AdminShifts.jsx
// ============================================================
// Admin page for Shift Management.
// - Define shifts (morning, evening, night, custom)
// - Assign shifts to employees
// - View all employee shift assignments
// ============================================================

import React, { useEffect, useState, useMemo } from "react";
import { useAuth } from "../../context/AuthContext";
import {
  useShifts,
  useAllShiftAssignments,
  createShift,
  updateShift,
  deleteShift,
  assignShift,
  removeShiftAssignment,
} from "../../hooks/useFirestoreExtensions";
import { useAllUsers } from "../../hooks/useFirestore";
import { ADMIN_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";

const SHIFT_TYPES = [
  { value: "morning", label: "Morning", icon: "🌅", color: "amber" },
  { value: "evening", label: "Evening", icon: "🌆", color: "blue" },
  { value: "night", label: "Night", icon: "🌙", color: "purple" },
  { value: "custom", label: "Custom", icon: "⚙️", color: "gray" },
];

// Default times for each type
const DEFAULT_TIMES = {
  morning: { start: "09:00", end: "18:00" },
  evening: { start: "14:00", end: "23:00" },
  night: { start: "22:00", end: "07:00" },
  custom: { start: "09:00", end: "18:00" },
};

// ── Duration calculation ──────────────────────────────────
function calcDuration(start, end) {
  if (!start || !end) return "";
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  let mins = eh * 60 + em - (sh * 60 + sm);
  if (mins < 0) mins += 1440; // overnight
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h${m ? ` ${m}m` : ""}`;
}

// ── Format 24h → 12h ─────────────────────────────────────
function fmt12(time24) {
  if (!time24) return "";
  const [h, m] = time24.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
}

export default function AdminShifts() {
  const { userProfile } = useAuth();
  const { data: shifts, loading: sLoad } = useShifts();
  const { data: assignments, loading: aLoad } = useAllShiftAssignments();
  const { data: users, loading: uLoad } = useAllUsers();

  const [localAssignments, setLocalAssignments] = useState([]);
  const [activeTab, setActiveTab] = useState("shifts"); // "shifts" | "assign"

  // Shift form
  const [showShiftForm, setShowShiftForm] = useState(false);
  const [editShift, setEditShift] = useState(null);
  const [shiftForm, setShiftForm] = useState({
    name: "",
    type: "morning",
    startTime: "09:00",
    endTime: "18:00",
    description: "",
  });
  const [shiftError, setShiftError] = useState("");
  const [shiftSaving, setShiftSaving] = useState(false);
  const [deletingShift, setDeletingShift] = useState({});

  // Assign form
  const [assignState, setAssignState] = useState({}); // { userId: shiftId }
  const [assigning, setAssigning] = useState({});
  const [assignMsg, setAssignMsg] = useState(""); // success feedback

  useEffect(() => {
    setLocalAssignments(assignments);
  }, [assignments]);

  // Employees only
  const employees = useMemo(
    () => users.filter((u) => u.role === "employee" || u.role === "lead"),
    [users],
  );

  // Assignment map: userId → assignment doc
  const assignmentMap = useMemo(() => {
    const m = {};
    for (const a of localAssignments) {
      if (a.shiftId) m[a.userId] = a;
    }
    return m;
  }, [localAssignments]);

  const assignedCount = useMemo(
    () => localAssignments.filter((a) => a.shiftId).length,
    [localAssignments],
  );

  const unassignedCount = useMemo(
    () => Math.max(0, employees.length - assignedCount),
    [employees.length, assignedCount],
  );

  // ── Shift form handlers ─────────────────────────────────
  function openAddShift() {
    setEditShift(null);
    setShiftForm({
      name: "",
      type: "morning",
      startTime: "09:00",
      endTime: "18:00",
      description: "",
    });
    setShiftError("");
    setShowShiftForm(true);
  }

  function openEditShift(shift) {
    setEditShift(shift);
    setShiftForm({
      name: shift.name,
      type: shift.type || "custom",
      startTime: shift.startTime,
      endTime: shift.endTime,
      description: shift.description || "",
    });
    setShiftError("");
    setShowShiftForm(true);
  }

  function handleTypeChange(type) {
    const times = DEFAULT_TIMES[type] || DEFAULT_TIMES.custom;
    setShiftForm((f) => ({
      ...f,
      type,
      startTime: times.start,
      endTime: times.end,
      name:
        f.name || SHIFT_TYPES.find((t) => t.value === type)?.label + " Shift",
    }));
  }

  async function handleShiftSubmit() {
    if (!shiftForm.name.trim() || !shiftForm.startTime || !shiftForm.endTime) {
      setShiftError("Name, start time and end time are required.");
      return;
    }
    setShiftSaving(true);
    setShiftError("");
    try {
      if (editShift) {
        await updateShift(editShift.id, {
          name: shiftForm.name.trim(),
          type: shiftForm.type,
          startTime: shiftForm.startTime,
          endTime: shiftForm.endTime,
          description: shiftForm.description,
        });
      } else {
        await createShift({
          name: shiftForm.name.trim(),
          type: shiftForm.type,
          startTime: shiftForm.startTime,
          endTime: shiftForm.endTime,
          description: shiftForm.description,
          createdBy: userProfile?.uid,
        });
      }
      setShowShiftForm(false);
    } catch (err) {
      setShiftError(err.message || "Failed to save shift.");
    }
    setShiftSaving(false);
  }

  async function handleDeleteShift(id) {
    if (
      !window.confirm(
        "Delete this shift? Existing assignments will show 'Unknown Shift'.",
      )
    )
      return;
    setDeletingShift((d) => ({ ...d, [id]: true }));
    try {
      await deleteShift(id);
    } catch (err) {
      console.error(err);
    }
    setDeletingShift((d) => ({ ...d, [id]: false }));
  }

  // ── Assign handler ──────────────────────────────────────
  async function handleAssign(userId, userName) {
    const shiftId = assignState[userId];
    console.log("[AdminShifts] handleAssign called", { userId, shiftId });

    if (!shiftId) {
      console.warn("[AdminShifts] No shift selected for", userId);
      return;
    }
    const shift = shifts.find((s) => s.id === shiftId);
    if (!shift) {
      console.warn("[AdminShifts] Shift not found for id", shiftId);
      return;
    }
    if (!userProfile?.uid) {
      console.warn("[AdminShifts] userProfile not ready");
      return;
    }

    setAssigning((a) => ({ ...a, [userId]: true }));
    try {
      await assignShift({
        userId,
        shiftId,
        shiftName: shift.name,
        assignedBy: userProfile.uid,
      });
      console.log("[AdminShifts] assign success", { userId, shiftId });
      setLocalAssignments((prev) => [
        ...prev.filter((a) => a.userId !== userId),
        {
          id: userId,
          userId,
          shiftId,
          shiftName: shift.name,
          assignedBy: userProfile.uid,
          assignedAt: new Date(),
          updatedAt: new Date(),
        },
      ]);
      setAssignState((s) => ({ ...s, [userId]: "" }));
      setAssignMsg(`Shift "${shift.name}" assigned successfully.`);
      setTimeout(() => setAssignMsg(""), 4000);
    } catch (err) {
      console.error("[AdminShifts] assign error:", err);
    }
    setAssigning((a) => ({ ...a, [userId]: false }));
  }

  async function handleUnassign(userId) {
    if (!window.confirm("Remove shift assignment for this employee?")) return;
    setAssigning((a) => ({ ...a, [userId]: true }));
    try {
      await removeShiftAssignment(userId);
      setLocalAssignments((prev) => prev.filter((a) => a.userId !== userId));
    } catch (err) {
      console.error(err);
    }
    setAssigning((a) => ({ ...a, [userId]: false }));
  }

  // ── Stats ────────────────────────────────────────────────

  return (
    <Layout navItems={ADMIN_NAV} panelLabel="Admin Panel">
      <div className="page-header">
        <div>
          <h1 className="page-title">🔄 Shift Management</h1>
          <p className="page-subtitle">
            Define work shifts and assign them to employees.
          </p>
        </div>
        {activeTab === "shifts" && (
          <button className="btn-primary" onClick={openAddShift}>
            + Add Shift
          </button>
        )}
      </div>

      {/* KPI row */}
      <div className="kpi-grid" style={{ marginBottom: "1.5rem" }}>
        <div className="kpi-card kpi-card--blue">
          <div className="kpi-icon">🔄</div>
          <div className="kpi-body">
            <span className="kpi-value">{shifts.length}</span>
            <span className="kpi-label">Shifts Defined</span>
          </div>
        </div>
        <div className="kpi-card kpi-card--green">
          <div className="kpi-icon">✅</div>
          <div className="kpi-body">
            <span className="kpi-value">{assignedCount}</span>
            <span className="kpi-label">Employees Assigned</span>
          </div>
        </div>
        <div className="kpi-card kpi-card--amber">
          <div className="kpi-icon">⚠️</div>
          <div className="kpi-body">
            <span className="kpi-value">{unassignedCount}</span>
            <span className="kpi-label">Not Assigned</span>
          </div>
        </div>
      </div>

      {/* Tab bar */}
      <div className="att-tab-bar">
        {[
          { key: "shifts", label: "📋 Shift Definitions" },
          { key: "assign", label: "👤 Assign to Employees" },
        ].map(({ key, label }) => (
          <button
            key={key}
            className={`att-tab-btn ${activeTab === key ? "att-tab-btn--active" : ""}`}
            onClick={() => setActiveTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ── TAB: SHIFT DEFINITIONS ── */}
      {activeTab === "shifts" && (
        <>
          {/* Add/Edit Modal */}
          {showShiftForm && (
            <div
              className="modal-overlay"
              onClick={() => setShowShiftForm(false)}
            >
              <div className="modal-box" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                  <h2 className="modal-title">
                    {editShift ? "Edit Shift" : "Create New Shift"}
                  </h2>
                  <button
                    className="modal-close"
                    onClick={() => setShowShiftForm(false)}
                  >
                    ✕
                  </button>
                </div>

                {/* Type selector */}
                <div className="form-group">
                  <label className="form-label">Shift Type</label>
                  <div
                    style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}
                  >
                    {SHIFT_TYPES.map((t) => (
                      <button
                        key={t.value}
                        onClick={() => handleTypeChange(t.value)}
                        style={{
                          padding: "0.4rem 0.9rem",
                          borderRadius: "var(--radius)",
                          border: `2px solid ${shiftForm.type === t.value ? "var(--primary)" : "var(--border)"}`,
                          background:
                            shiftForm.type === t.value
                              ? "var(--primary-muted)"
                              : "var(--surface)",
                          cursor: "pointer",
                          fontSize: "0.82rem",
                          fontWeight: 600,
                          color: "var(--text-primary)",
                        }}
                      >
                        {t.icon} {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Shift Name *</label>
                  <input
                    className="form-input"
                    placeholder="e.g. Morning Shift, Night Shift A…"
                    value={shiftForm.name}
                    onChange={(e) =>
                      setShiftForm((f) => ({ ...f, name: e.target.value }))
                    }
                  />
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "1rem",
                  }}
                >
                  <div className="form-group">
                    <label className="form-label">Start Time *</label>
                    <input
                      type="time"
                      className="form-input"
                      value={shiftForm.startTime}
                      onChange={(e) =>
                        setShiftForm((f) => ({
                          ...f,
                          startTime: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">End Time *</label>
                    <input
                      type="time"
                      className="form-input"
                      value={shiftForm.endTime}
                      onChange={(e) =>
                        setShiftForm((f) => ({ ...f, endTime: e.target.value }))
                      }
                    />
                  </div>
                </div>

                {shiftForm.startTime && shiftForm.endTime && (
                  <div
                    style={{
                      background: "var(--primary-muted)",
                      borderRadius: "var(--radius)",
                      padding: "0.5rem 0.75rem",
                      fontSize: "0.82rem",
                      marginBottom: "0.75rem",
                      color: "var(--primary)",
                    }}
                  >
                    ⏱ Duration:{" "}
                    {calcDuration(shiftForm.startTime, shiftForm.endTime)}
                    &nbsp;|&nbsp;
                    {fmt12(shiftForm.startTime)} → {fmt12(shiftForm.endTime)}
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">Description (optional)</label>
                  <textarea
                    className="form-input"
                    rows={2}
                    placeholder="Any notes about this shift…"
                    value={shiftForm.description}
                    onChange={(e) =>
                      setShiftForm((f) => ({
                        ...f,
                        description: e.target.value,
                      }))
                    }
                  />
                </div>

                {shiftError && <div className="form-error">{shiftError}</div>}

                <div className="modal-actions">
                  <button
                    className="btn-secondary"
                    onClick={() => setShowShiftForm(false)}
                  >
                    Cancel
                  </button>
                  <button
                    className="btn-primary"
                    onClick={handleShiftSubmit}
                    disabled={shiftSaving}
                  >
                    {shiftSaving
                      ? "Saving…"
                      : editShift
                        ? "Update Shift"
                        : "Create Shift"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {sLoad ? (
            <div className="card-loading">Loading shifts…</div>
          ) : shifts.length === 0 ? (
            <div className="card-empty">
              No shifts defined yet.
              <br />
              <button
                className="btn-primary"
                style={{ marginTop: "1rem" }}
                onClick={openAddShift}
              >
                + Create First Shift
              </button>
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                gap: "1rem",
                marginTop: "1rem",
              }}
            >
              {shifts.map((s) => {
                const typeInfo =
                  SHIFT_TYPES.find((t) => t.value === s.type) || SHIFT_TYPES[3];
                const assignedTo = assignments.filter(
                  (a) => a.shiftId === s.id,
                ).length;
                return (
                  <div
                    key={s.id}
                    style={{
                      background: "var(--surface)",
                      border: "1px solid var(--border)",
                      borderRadius: "var(--radius-lg)",
                      padding: "1.25rem",
                      boxShadow: "var(--shadow-sm)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                      }}
                    >
                      <div>
                        <div style={{ fontSize: "1.5rem" }}>
                          {typeInfo.icon}
                        </div>
                        <div
                          style={{
                            fontWeight: 700,
                            fontSize: "1rem",
                            marginTop: "0.25rem",
                          }}
                        >
                          {s.name}
                        </div>
                        <span
                          className={`status-pill status-pill--${typeInfo.color}`}
                          style={{ marginTop: "0.25rem" }}
                        >
                          {typeInfo.label}
                        </span>
                      </div>
                      <div
                        className="action-btns"
                        style={{ flexDirection: "column", gap: "0.25rem" }}
                      >
                        <button
                          className="btn-secondary-sm"
                          onClick={() => openEditShift(s)}
                        >
                          ✏ Edit
                        </button>
                        <button
                          className="btn-danger-sm"
                          onClick={() => handleDeleteShift(s.id)}
                          disabled={deletingShift[s.id]}
                        >
                          {deletingShift[s.id] ? "…" : "🗑"}
                        </button>
                      </div>
                    </div>

                    <div
                      style={{
                        marginTop: "1rem",
                        fontSize: "0.85rem",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                        }}
                      >
                        <span>
                          🕐 {fmt12(s.startTime)} → {fmt12(s.endTime)}
                        </span>
                        <span
                          style={{
                            fontFamily: "var(--font-mono)",
                            fontWeight: 600,
                          }}
                        >
                          {calcDuration(s.startTime, s.endTime)}
                        </span>
                      </div>
                      {s.description && (
                        <div
                          style={{
                            marginTop: "0.5rem",
                            color: "var(--text-muted)",
                            fontSize: "0.8rem",
                          }}
                        >
                          {s.description}
                        </div>
                      )}
                      <div
                        style={{
                          marginTop: "0.75rem",
                          paddingTop: "0.75rem",
                          borderTop: "1px solid var(--border)",
                        }}
                      >
                        <span className="status-pill status-pill--blue">
                          {assignedTo} assigned
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ── TAB: ASSIGN TO EMPLOYEES ── */}
      {activeTab === "assign" && (
        <>
          {/* Success feedback */}
          {assignMsg && (
            <div
              style={{
                background: "var(--green-bg)",
                color: "var(--green-text)",
                border: "1px solid var(--green)",
                borderRadius: "var(--radius)",
                padding: "0.65rem 1rem",
                fontSize: "0.85rem",
                marginTop: "1rem",
                marginBottom: "0.5rem",
              }}
            >
              ✅ {assignMsg}
            </div>
          )}
          {uLoad || aLoad || sLoad ? (
            <div className="card-loading">Loading…</div>
          ) : employees.length === 0 ? (
            <div className="card-empty">No employees found.</div>
          ) : (
            <div className="data-table-wrap" style={{ marginTop: "1rem" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Department</th>
                    <th>Role</th>
                    <th>Current Shift</th>
                    <th>Assign New Shift</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((emp) => {
                    const current = assignmentMap[emp.uid];
                    const selShift = assignState[emp.uid] ?? "";
                    const isAssigning = assigning[emp.uid];

                    return (
                      <tr key={emp.uid}>
                        <td>
                          <div className="table-user-cell">
                            <div className="table-avatar">
                              {emp.displayName?.slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div style={{ fontWeight: 600 }}>
                                {emp.displayName}
                              </div>
                              <div
                                style={{
                                  fontSize: "0.72rem",
                                  color: "var(--text-muted)",
                                }}
                              >
                                {emp.employeeId}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>{emp.department || "—"}</td>
                        <td>
                          <span
                            className={`status-pill status-pill--${emp.role === "lead" ? "blue" : "gray"}`}
                          >
                            {emp.role}
                          </span>
                        </td>
                        <td>
                          {current ? (
                            <div>
                              <div
                                style={{ fontWeight: 600, fontSize: "0.85rem" }}
                              >
                                {current.shiftName}
                              </div>
                              {(() => {
                                const sh = shifts.find(
                                  (s) => s.id === current.shiftId,
                                );
                                return sh ? (
                                  <div
                                    style={{
                                      fontSize: "0.72rem",
                                      color: "var(--text-muted)",
                                    }}
                                  >
                                    {fmt12(sh.startTime)} → {fmt12(sh.endTime)}
                                  </div>
                                ) : null;
                              })()}
                            </div>
                          ) : (
                            <span
                              style={{
                                color: "var(--text-muted)",
                                fontSize: "0.82rem",
                              }}
                            >
                              Not assigned
                            </span>
                          )}
                        </td>
                        <td>
                          <select
                            className="filter-select"
                            value={selShift}
                            onChange={(e) =>
                              setAssignState((s) => ({
                                ...s,
                                [emp.uid]: e.target.value,
                              }))
                            }
                            style={{ minWidth: "160px" }}
                          >
                            <option value="">Select shift…</option>
                            {shifts.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} ({fmt12(s.startTime)}-
                                {fmt12(s.endTime)})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <div className="action-btns">
                            <button
                              className="btn-success-sm"
                              onClick={() =>
                                handleAssign(emp.uid, emp.displayName)
                              }
                              disabled={!selShift || !!isAssigning}
                              style={{
                                cursor:
                                  !selShift || isAssigning
                                    ? "not-allowed"
                                    : "pointer",
                              }}
                            >
                              {isAssigning ? "Assigning…" : "✓ Assign"}
                            </button>
                            {current && (
                              <button
                                className="btn-danger-sm"
                                onClick={() => handleUnassign(emp.uid)}
                                disabled={!!isAssigning}
                                style={{
                                  cursor: isAssigning
                                    ? "not-allowed"
                                    : "pointer",
                                }}
                              >
                                ✕ Remove
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Layout>
  );
}
