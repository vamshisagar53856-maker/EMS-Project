// src/pages/lead/LeadLeave.jsx
// Team Lead Leave Management: Team requests + My leaves

import React, { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import {
  useMyLeaveRequests,
  reviewLeaveRequest,
  submitLeaveRequest,
  useAllUsers,
  getTodayStr,
} from "../../hooks/useFirestore";
import { useLeadData } from "../../context/LeadContext";
import { LEAD_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";

export default function LeadLeave() {
  const { userProfile } = useAuth();
  const uid = userProfile?.uid;

  // Team leave requests (pending_lead status) from LeadContext
  const { leaves: teamRequests, leavesLoading: teamLoading } = useLeadData();

  // Lead's own leave requests
  const { data: myRequests, loading: myLoading } = useMyLeaveRequests(uid);

  // Users for handover selection
  const { data: users } = useAllUsers();

  const today = getTodayStr();

  // Form state for applying leave
  const [form, setForm] = useState({
    leaveType: "casual",
    fromDate: "",
    toDate: "",
    reason: "",
    handoverTo: "",
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  // Review state
  const [reviewing, setReviewing] = useState({});

  function handleChange(e) {
    setForm((p) => ({ ...p, [e.target.name]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setMsg("");

    if (form.fromDate < today) {
      setMsg("❌ Leave start date cannot be in the past.");
      return;
    }
    if (form.toDate < form.fromDate) {
      setMsg("❌ End date must be on or after the start date.");
      return;
    }

    setSaving(true);
    try {
      const handoverUser = users.find((u) => u.uid === form.handoverTo);
      await submitLeaveRequest(userProfile, {
        ...form,
        handoverToName: handoverUser?.displayName || "",
      });
      setMsg("✅ Leave request submitted!");
      setForm({
        leaveType: "casual",
        fromDate: "",
        toDate: "",
        reason: "",
        handoverTo: "",
      });
    } catch (err) {
      setMsg("❌ " + err.message);
    }
    setSaving(false);
  }

  async function handleReview(requestId, action) {
    setReviewing((p) => ({ ...p, [requestId]: true }));
    try {
      const newStatus = action === "approve" ? "pending_admin" : "rejected";
      await reviewLeaveRequest(requestId, newStatus, uid);
    } catch (err) {
      console.error("Review error:", err);
    }
    setReviewing((p) => ({ ...p, [requestId]: false }));
  }

  const myTeam = users.filter(
    (u) => u.teamId === userProfile?.teamId && u.uid !== uid,
  );

  const bal = userProfile?.leaveBalance || {};
  const ent = userProfile?.leaveEntitlement || {};

  return (
    <Layout navItems={LEAD_NAV} panelLabel="Team Lead Panel">
      <div className="page-header">
        <h1 className="page-title">Leave Management</h1>
      </div>

      {/* Leave balance cards (Matches Employee UI) */}
      <div className="leave-balance-row">
        {[
          { type: "casual", label: "Casual Leave", color: "blue" },
          { type: "sick", label: "Sick Leave", color: "green" },
          { type: "annual", label: "Annual Leave", color: "amber" },
        ].map(({ type, label, color }) => (
          <div
            key={type}
            className={`leave-balance-card leave-balance-card--${color}`}
          >
            <span className="lbc-label">{label}</span>
            <span className="lbc-balance">{bal[type] ?? "—"}</span>
            <span className="lbc-sub">
              {(ent[type] || 0) - (bal[type] || 0)} used of {ent[type] || 0}
            </span>
            <div className="lbc-bar">
              <div
                className="lbc-fill"
                style={{
                  width:
                    ent[type] > 0
                      ? `${Math.round(((ent[type] - bal[type]) / ent[type]) * 100)}%`
                      : "0%",
                }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="two-col-layout">
        {/* Team Leave Requests Panel */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3 className="card-title">Team Leave Requests</h3>
            <span className="status-pill status-pill--amber">
              {teamRequests.length} pending
            </span>
          </div>

          {teamLoading ? (
            <div className="card-loading">Loading…</div>
          ) : teamRequests.length === 0 ? (
            <div className="card-empty">
              No pending leave requests from your team.
            </div>
          ) : (
            <div className="leave-requests-list">
              {teamRequests.map((r) => (
                <div key={r.id} className="leave-request-item">
                  <div className="leave-request-header">
                    <span className="leave-request-name">{r.displayName}</span>
                    <span className={`status-pill status-pill--amber`}>
                      {r.status}
                    </span>
                  </div>
                  <div className="leave-request-type">
                    {r.leaveType.charAt(0).toUpperCase() + r.leaveType.slice(1)}{" "}
                    Leave
                  </div>
                  <div className="leave-request-dates">
                    📅 {r.fromDate} → {r.toDate} ({r.totalDays} day
                    {r.totalDays > 1 ? "s" : ""})
                  </div>
                  <div className="leave-request-reason">{r.reason}</div>
                  <div className="leave-request-actions">
                    <button
                      onClick={() => handleReview(r.id, "approve")}
                      disabled={reviewing[r.id]}
                      className="btn-success-sm"
                    >
                      {reviewing[r.id] ? "Approving..." : "Approve"}
                    </button>
                    <button
                      onClick={() => handleReview(r.id, "reject")}
                      disabled={reviewing[r.id]}
                      className="btn-danger-sm"
                    >
                      {reviewing[r.id] ? "Rejecting..." : "Reject"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Apply Leave Form */}
          <div className="form-card">
            <h3 className="form-card-title">Apply for Leave</h3>
            {msg && (
              <div
                className={msg.startsWith("✅") ? "form-success" : "form-error"}
              >
                {msg}
              </div>
            )}
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>Leave Type *</label>
                <select
                  name="leaveType"
                  value={form.leaveType}
                  onChange={handleChange}
                >
                  <option value="casual">Casual Leave</option>
                  <option value="sick">Sick Leave</option>
                  <option value="annual">Annual Leave</option>
                </select>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>From *</label>
                  <input
                    name="fromDate"
                    type="date"
                    value={form.fromDate}
                    onChange={handleChange}
                    required
                    min={today}
                  />
                </div>
                <div className="form-group">
                  <label>To *</label>
                  <input
                    name="toDate"
                    type="date"
                    value={form.toDate}
                    onChange={handleChange}
                    required
                    min={form.fromDate || today}
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Reason *</label>
                <textarea
                  name="reason"
                  value={form.reason}
                  onChange={handleChange}
                  required
                  rows={3}
                  placeholder="Reason for leave…"
                />
              </div>
              <div className="form-group">
                <label>Handover To</label>
                <select
                  name="handoverTo"
                  value={form.handoverTo}
                  onChange={handleChange}
                >
                  <option value="">— Select colleague —</option>
                  {myTeam.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.displayName}
                    </option>
                  ))}
                </select>
              </div>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? "Submitting…" : "Submit Request"}
              </button>
            </form>
          </div>

          {/* Leave History */}
          <div className="dashboard-card">
            <div className="card-header">
              <h3 className="card-title">Leave History</h3>
            </div>
            {myLoading ? (
              <div className="card-loading">Loading…</div>
            ) : myRequests.length === 0 ? (
              <div className="card-empty">No leave requests yet.</div>
            ) : (
              <div className="leave-history-list">
                {myRequests.map((r) => (
                  <div key={r.id} className="leave-history-item">
                    <div className="leave-history-header">
                      <span
                        className="leave-history-type"
                        style={{ textTransform: "capitalize" }}
                      >
                        {r.leaveType} Leave
                      </span>
                      <span
                        className={`status-pill status-pill--${
                          r.status === "approved"
                            ? "green"
                            : r.status === "rejected"
                              ? "red"
                              : "amber"
                        }`}
                      >
                        {r.status}
                      </span>
                    </div>
                    <div className="leave-history-dates">
                      📅 {r.fromDate} → {r.toDate} · {r.totalDays} day
                      {r.totalDays > 1 ? "s" : ""}
                    </div>
                    <div className="leave-history-reason">{r.reason}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
