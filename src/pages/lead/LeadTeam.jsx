// src/pages/lead/LeadTeam.jsx
import React, { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useTeamMembers } from "../../hooks/useFirestore";
import { LEAD_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";
import { doc, updateDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../../firebase/config";

export default function LeadTeam() {
  const { userProfile, signup } = useAuth();
  const { data: members, loading } = useTeamMembers(userProfile?.uid);

  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    displayName: "",
    email: "",
    password: "",
    designation: "",
    employeeId: "",
  });
  const [adminPassword, setAdminPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [createErr, setCreateErr] = useState("");
  const [createOk, setCreateOk] = useState("");

  function handleChange(e) {
    setFormData((p) => ({ ...p, [e.target.name]: e.target.value }));
  }

  async function handleCreate(e) {
    e.preventDefault();
    setCreateErr("");
    setCreateOk("");
    if (!adminPassword) {
      setCreateErr("Enter your own password to confirm this action.");
      return;
    }
    if (!userProfile?.uid) {
      setCreateErr("Your profile is still loading. Please try again.");
      return;
    }
    setCreating(true);
    try {
      await signup({
        email: formData.email,
        password: formData.password,
        displayName: formData.displayName,
        role: "employee",
        department: userProfile.department || "General",
        designation: formData.designation,
        employeeId: formData.employeeId,
        teamId: userProfile.uid,
        adminEmail: userProfile.email,
        adminPassword,
      });
      setCreateOk(`✅ ${formData.displayName} added to your team!`);
      setFormData({
        displayName: "",
        email: "",
        password: "",
        designation: "",
        employeeId: "",
      });
      setAdminPassword("");
      setShowForm(false);
    } catch (err) {
      setCreateErr(err.message || "Failed to create user.");
    }
    setCreating(false);
  }

  async function handleRemove(member) {
    if (!window.confirm(`Remove ${member.displayName} from your team?`)) return;
    await updateDoc(doc(db, "users", member.uid), {
      teamId: null,
      managerId: null,
      updatedAt: serverTimestamp(),
    });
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
        <button
          className="btn-primary"
          onClick={() => {
            setShowForm(!showForm);
            setCreateErr("");
            setCreateOk("");
          }}
        >
          {showForm ? "✕ Cancel" : "+ Add Member"}
        </button>
      </div>

      {/* Success message */}
      {createOk && (
        <div className="form-success" style={{ marginBottom: "1rem" }}>
          {createOk}
        </div>
      )}

      {/* Create form */}
      {showForm && (
        <div className="form-card" style={{ marginBottom: "1.5rem" }}>
          <h3 className="form-card-title">Add New Team Member</h3>
          <p className="text-muted" style={{ marginBottom: "1rem" }}>
            This will create a new employee account directly under your team in
            the <strong>{userProfile?.department}</strong> department.
          </p>
          {createErr && <div className="form-error">{createErr}</div>}
          <form onSubmit={handleCreate} className="form-grid">
            <div className="form-group">
              <label>Full Name *</label>
              <input
                name="displayName"
                value={formData.displayName}
                onChange={handleChange}
                required
                placeholder="Ravi Kumar"
              />
            </div>
            <div className="form-group">
              <label>Email *</label>
              <input
                name="email"
                type="email"
                value={formData.email}
                onChange={handleChange}
                required
                placeholder="ravi@company.in"
              />
            </div>
            <div className="form-group">
              <label>Password for new user * (min 6 chars)</label>
              <input
                name="password"
                type="password"
                value={formData.password}
                onChange={handleChange}
                required
                minLength={6}
                placeholder="New user's login password"
              />
            </div>
            <div className="form-group">
              <label>Employee ID (leave blank to auto-generate)</label>
              <input
                name="employeeId"
                value={formData.employeeId}
                onChange={handleChange}
                placeholder="e.g. EMP-099"
              />
            </div>
            <div className="form-group">
              <label>Designation</label>
              <input
                name="designation"
                value={formData.designation}
                onChange={handleChange}
                placeholder="e.g. Junior Developer"
              />
            </div>
            <div className="form-group">
              <label>Department</label>
              <input
                value={userProfile?.department || ""}
                disabled
                style={{ opacity: 0.6 }}
              />
            </div>
            <div
              className="form-group form-group--full"
              style={{
                borderTop: "1px solid var(--border)",
                paddingTop: "1rem",
              }}
            >
              <label>
                Your Password * — required to confirm account creation
              </label>
              <input
                type="password"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                required
                placeholder="Your login password"
              />
            </div>
            <div className="form-group form-group--full">
              <button type="submit" className="btn-primary" disabled={creating}>
                {creating ? "Creating account…" : "Add to My Team"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Team members table */}
      {loading ? (
        <div className="card-loading">Loading team…</div>
      ) : members.length === 0 ? (
        <div className="card-empty" style={{ marginTop: "2rem" }}>
          No team members yet. Click "+ Add Member" to get started.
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
                    >
                      Remove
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
