// src/pages/admin/AdminLeave.jsx
// FIX: Uses useAllLeaveRequests (no constraint args) instead of
//      useCollection with inline array (which caused remount loops)
import React, { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { doc, updateDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../../firebase/config.js";
import {
  useAllLeaveRequests,
  deductLeaveBalance,
} from "../../hooks/useFirestore";
import { ADMIN_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";

export default function AdminLeave() {
  const { userProfile } = useAuth();
  const { data: requests, loading } = useAllLeaveRequests();
  const [filterStatus, setFilterStatus] = useState("pending_admin");
  const [processing, setProcessing] = useState({});
  const [actionMsg, setActionMsg] = useState(""); // feedback message
  const [actionError, setActionError] = useState(""); // error message

  // 🔹 MIGRATION: Auto-fix incorrectly routed requests and backfill fields
  useEffect(() => {
    if (loading || !requests.length) return;

    requests.forEach(async (r) => {
      let needsUpdate = false;
      const updates = { updatedAt: serverTimestamp() };

      // 1. Correct Status logic
      if (r.status === "pending_lead") {
        const role = (r.role || "").toLowerCase();
        const hasNoLead = !r.teamLeadId && !r.teamId;
        const isLead =
          role === "lead" || role === "team_lead" || role === "admin";

        if (isLead || hasNoLead) {
          console.log("[Migration] Correcting status:", r.id);
          updates.status = "pending_admin";
          needsUpdate = true;
        }
      }

      // 2. Backfill missing fields for new routing standard
      if (!r.teamLeadId && r.teamId) {
        console.log("[Migration] Backfilling teamLeadId:", r.id);
        updates.teamLeadId = r.teamId;
        needsUpdate = true;
      }
      if (!r.employeeName && r.displayName) {
        updates.employeeName = r.displayName;
        needsUpdate = true;
      }
      if (!r.role) {
        updates.role = "employee"; // Default for old requests
        needsUpdate = true;
      }

      if (needsUpdate) {
        try {
          await updateDoc(doc(db, "leaveRequests", r.id), updates);
        } catch (err) {
          console.error("[Migration] Failed to update request:", r.id, err);
        }
      }
    });
  }, [requests, loading]);

  const filtered = requests.filter(
    (r) => filterStatus === "all" || r.status === filterStatus,
  );

  async function handleLeaveAction(request, action) {
    if (!userProfile?.uid) {
      setActionError(
        "User profile not ready. Please wait a moment and try again.",
      );
      return;
    }

    console.log("[AdminLeave] handleLeaveAction clicked", {
      requestId: request.id,
      action,
    });
    setActionMsg("");
    setActionError("");
    setProcessing((p) => ({ ...p, [request.id]: true }));

    try {
      const updates = {
        status: action,
        reviewedBy: userProfile.uid,
        updatedAt: serverTimestamp(),
      };

      if (action === "approved") {
        updates.approvedBy = userProfile.uid;
        updates.approvedAt = serverTimestamp();
        updates.rejectedBy = null;
        updates.rejectedAt = null;
      } else if (action === "rejected") {
        updates.rejectedBy = userProfile.uid;
        updates.rejectedAt = serverTimestamp();
        updates.approvedBy = null;
        updates.approvedAt = null;
      }

      await updateDoc(doc(db, "leaveRequests", request.id), updates);

      if (action === "approved") {
        await deductLeaveBalance(
          request.userId,
          request.leaveType,
          request.totalDays,
        );
      }

      console.log("[AdminLeave] review success", {
        requestId: request.id,
        action,
      });
      setActionMsg(
        `${request.displayName}'s leave request has been ${action}. ${
          filterStatus === "pending"
            ? 'Switch to "All" to see all records.'
            : ""
        }`,
      );
    } catch (err) {
      console.error("[AdminLeave] review error:", err);
      setActionError(
        `Failed to ${action} request: ${err.message || "Unknown error"}`,
      );
    }

    setProcessing((p) => ({ ...p, [request.id]: false }));
  }

  return (
    <Layout navItems={ADMIN_NAV} panelLabel="Admin Panel">
      <div className="page-header">
        <h1 className="page-title">Leave Requests</h1>
        <span className="status-pill status-pill--amber">
          {
            requests.filter(
              (r) => r.status === "pending" || r.status === "pending_admin" || r.status === "pending_lead",
            ).length
          }{" "}
          pending
        </span>
      </div>

      {/* Action feedback */}
      {actionMsg && (
        <div
          style={{
            background: "var(--green-bg)",
            color: "var(--green-text)",
            border: "1px solid var(--green)",
            borderRadius: "var(--radius)",
            padding: "0.65rem 1rem",
            fontSize: "0.85rem",
            marginBottom: "1rem",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>✅ {actionMsg}</span>
          <button
            onClick={() => setActionMsg("")}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              fontSize: "1rem",
              color: "var(--green-text)",
            }}
          >
            ✕
          </button>
        </div>
      )}
      {actionError && (
        <div
          style={{
            background: "var(--red-bg)",
            color: "var(--red-text)",
            border: "1px solid var(--red)",
            borderRadius: "var(--radius)",
            padding: "0.65rem 1rem",
            fontSize: "0.85rem",
            marginBottom: "1rem",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>❌ {actionError}</span>
          <button
            onClick={() => setActionError("")}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              fontSize: "1rem",
              color: "var(--red-text)",
            }}
          >
            ✕
          </button>
        </div>
      )}

      <div className="table-filters">
        <select
          className="filter-select"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
        >
          <option value="pending_admin">Pending Admin</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="all">All</option>
        </select>
      </div>

      {loading ? (
        <div className="card-loading">Loading leave requests…</div>
      ) : filtered.length === 0 ? (
        <div className="card-empty">
          No {filterStatus === "all" ? "" : filterStatus} leave requests.
        </div>
      ) : (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Type</th>
                <th>From</th>
                <th>To</th>
                <th>Days</th>
                <th>Reason</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div className="table-user-cell">
                      <div className="table-avatar">
                        {r.displayName?.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div>{r.displayName}</div>
                        <div
                          style={{
                            fontSize: "0.72rem",
                            color: "var(--text-muted)",
                          }}
                        >
                          {r.department}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td style={{ textTransform: "capitalize" }}>{r.leaveType}</td>
                  <td>{r.fromDate}</td>
                  <td>{r.toDate}</td>
                  <td>{r.totalDays}</td>
                  <td
                    style={{
                      maxWidth: "180px",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                    title={r.reason}
                  >
                    {r.reason}
                  </td>
                  <td>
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
                  </td>
                  <td>
                    {r.status === "pending_admin" ? (
                      <div className="action-btns">
                        <button
                          className="btn-success-sm"
                          onClick={() => handleLeaveAction(r, "approved")}
                          disabled={!!processing[r.id] || !userProfile?.uid}
                          style={{
                            cursor:
                              processing[r.id] || !userProfile?.uid
                                ? "not-allowed"
                                : "pointer",
                          }}
                        >
                          {processing[r.id] ? "…" : "✓ Approve"}
                        </button>
                        <button
                          className="btn-danger-sm"
                          onClick={() => handleLeaveAction(r, "rejected")}
                          disabled={!!processing[r.id] || !userProfile?.uid}
                          style={{
                            cursor:
                              processing[r.id] || !userProfile?.uid
                                ? "not-allowed"
                                : "pointer",
                          }}
                        >
                          {processing[r.id] ? "…" : "✗ Reject"}
                        </button>
                      </div>
                    ) : r.status === "approved" || r.status === "rejected" ? (
                      <span
                        style={{
                          fontSize: "0.8rem",
                          color: "var(--text-muted)",
                        }}
                      >
                        Reviewed
                      </span>
                    ) : (
                      <span
                        style={{
                          fontSize: "0.8rem",
                          color: "var(--text-muted)",
                        }}
                      >
                        Pending Lead
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Layout>
  );
}
