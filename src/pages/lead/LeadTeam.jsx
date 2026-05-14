// src/pages/lead/LeadTeam.jsx
// Team Lead can VIEW their team and REMOVE a member (unassign from team).
// Adding members is an ADMIN-ONLY operation — that form has been removed.
// When a member is removed, their open tasks and pending leave requests
// for this team are also cleaned up to prevent orphan data.

import React, { useState } from "react";
import { useLeadData } from "../../context/LeadContext";
import { LEAD_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";
import {
  doc,
  updateDoc,
  writeBatch,
  collection,
  query,
  where,
  getDocs,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../../firebase/config";
import { useAuth } from "../../context/AuthContext";

export default function LeadTeam() {
  const { userProfile } = useAuth();
  const { members, membersLoading: loading } = useLeadData();
  const [removing, setRemoving] = useState({});
  const [msg, setMsg] = useState("");

  async function handleRemove(member) {
    if (
      !window.confirm(
        `Remove ${member.displayName} from your team?\n\nThis will also unassign their open tasks and cancel pending leave requests.`,
      )
    )
      return;

    setRemoving((p) => ({ ...p, [member.uid]: true }));
    setMsg("");

    try {
      const batch = writeBatch(db);

      // 1. Unassign user from team
      batch.update(doc(db, "users", member.uid), {
        teamId: null,
        teamLeadId: null,
        managerId: null,
        updatedAt: serverTimestamp(),
      });

      // 2. Cancel their pending leave requests for this team
      const leaveSnap = await getDocs(
        query(
          collection(db, "leaveRequests"),
          where("userId", "==", member.uid),
          where("status", "in", ["pending_lead", "pending_admin"]),
        ),
      );
      leaveSnap.forEach((d) => {
        batch.update(d.ref, {
          status: "rejected",
          rejectedBy: userProfile.uid,
          rejectedAt: serverTimestamp(),
          rejectedReason: "Employee transferred/removed from team",
          updatedAt: serverTimestamp(),
        });
      });

      // 3. Unassign open tasks (set assignedTo null so they don't become orphans)
      const taskSnap = await getDocs(
        query(
          collection(db, "tasks"),
          where("assignedTo", "==", member.uid),
          where("status", "in", ["pending", "in_progress"]),
        ),
      );
      taskSnap.forEach((d) => {
        batch.update(d.ref, {
          assignedTo: null,
          assignedToName: `[Removed] ${member.displayName}`,
          updatedAt: serverTimestamp(),
        });
      });

      await batch.commit();
      setMsg(`✅ ${member.displayName} removed from your team.`);
    } catch (err) {
      console.error("[LeadTeam] remove error:", err);
      setMsg(`❌ Failed to remove member: ${err.message}`);
    }

    setRemoving((p) => ({ ...p, [member.uid]: false }));
  }

  return (
    <Layout navItems={LEAD_NAV} panelLabel="Team Lead Panel">
      <div className="page-header">
        <div>
          <h1 className="page-title">My Team</h1>
          <p className="page-subtitle">
            {userProfile?.department} · {members.length} member
            {members.length !== 1 ? "s" : ""}
          </p>
        </div>
        {/* NOTE: Adding members is an Admin-only action.
            Ask your Admin to assign employees to your team. */}
      </div>

      {msg && (
        <div
          className={msg.startsWith("✅") ? "form-success" : "form-error"}
          style={{ marginBottom: "1rem" }}
        >
          {msg}
        </div>
      )}

      {loading ? (
        <div className="card-loading">Loading team…</div>
      ) : members.length === 0 ? (
        <div className="card-empty" style={{ marginTop: "2rem" }}>
          No team members yet. Contact your Admin to assign employees to your team.
        </div>
      ) : (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>ID</th>
                <th>Email</th>
                <th>Designation</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.uid}>
                  <td>
                    <div className="table-user-cell">
                      <div className="table-avatar">
                        {m.displayName?.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div>{m.displayName}</div>
                        <div
                          style={{
                            fontSize: "0.72rem",
                            color: "var(--text-muted)",
                          }}
                        >
                          {m.department}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td
                    style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: "0.8rem",
                    }}
                  >
                    {m.employeeId || "—"}
                  </td>
                  <td style={{ fontSize: "0.8rem" }}>{m.email}</td>
                  <td>{m.designation || "—"}</td>
                  <td>
                    <span
                      className={`status-pill status-pill--${m.isActive ? "green" : "red"}`}
                    >
                      {m.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td>
                    <button
                      className="btn-ghost-sm"
                      onClick={() => handleRemove(m)}
                      disabled={!!removing[m.uid]}
                      style={{ cursor: removing[m.uid] ? "not-allowed" : "pointer" }}
                    >
                      {removing[m.uid] ? "Removing…" : "Remove"}
                    </button>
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
