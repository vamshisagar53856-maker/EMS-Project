// src/pages/admin/AdminEmployees.jsx
// ============================================================
// Admin creates / manages employees.
// FIX: Passes adminEmail + adminPassword to signup() so the
//      admin session is restored after creating a new user.
// ============================================================

import React, { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useAllUsers } from "../../hooks/useFirestore";
import { ADMIN_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";
import { doc, updateDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../../firebase/config";

const DEPTS = [
  "Engineering",
  "Design",
  "QA",
  "HR",
  "Finance",
  "Operations",
  "Administration",
];

export default function AdminEmployees() {
  const { signup, userProfile } = useAuth();
  const { data: users, loading } = useAllUsers();

  const leads = users.filter((u) => u.role === "lead");

  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    displayName: "",
    email: "",
    password: "",
    role: "employee",
    department: "Engineering",
    designation: "",
    employeeId: "",
    teamId: "",
  });
  // Admin must re-enter their own password so we can restore their session
  const [adminPassword, setAdminPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [createErr, setCreateErr] = useState("");
  const [createOk, setCreateOk] = useState("");
  const [searchQ, setSearchQ] = useState("");
  const [filterRole, setFilterRole] = useState("all");

  const filtered = users.filter((u) => {
    const matchQ =
      u.displayName.toLowerCase().includes(searchQ.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQ.toLowerCase()) ||
      (u.employeeId || "").toLowerCase().includes(searchQ.toLowerCase());
    const matchRole = filterRole === "all" || u.role === filterRole;
    return matchQ && matchRole;
  });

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
    setCreating(true);
    try {
      await signup({
        email: formData.email,
        password: formData.password,
        displayName: formData.displayName,
        role: formData.role,
        department: formData.department,
        designation: formData.designation,
        employeeId: formData.employeeId,
        teamId: formData.role === "employee" ? formData.teamId || null : null,
        // Restore admin session after creating the sub-account
        adminEmail: userProfile.email,
        adminPassword,
      });
      setCreateOk(`✅ ${formData.displayName} created! They can now log in.`);
      setFormData({
        displayName: "",
        email: "",
        password: "",
        role: "employee",
        department: "Engineering",
        designation: "",
        employeeId: "",
        teamId: "",
      });
      setAdminPassword("");
      setShowForm(false);
    } catch (err) {
      setCreateErr(err.message || "Failed to create user.");
    }
    setCreating(false);
  }

  async function toggleActive(user) {
    await updateDoc(doc(db, "users", user.uid), {
      isActive: !user.isActive,
      updatedAt: serverTimestamp(),
    });
  }

  return (
    <Layout navItems={ADMIN_NAV} panelLabel="Admin Panel">
      <div className="page-header">
        <div>
          <h1 className="page-title">Employees</h1>
          <p className="page-subtitle">
            {users.length} total users in the system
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
          {showForm ? "✕ Cancel" : "+ Add Employee"}
        </button>
      </div>

      {/* Success message */}
      {createOk && <div className="form-success">{createOk}</div>}

      {/* Create form */}
      {showForm && (
        <div className="form-card" style={{ marginBottom: "1.5rem" }}>
          <h3 className="form-card-title">Create New User</h3>
          <p className="text-muted mt-1" style={{ marginBottom: "1rem" }}>
            After creation, the user can log in immediately with the email and
            password you set.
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
                placeholder="Rahul Kumar"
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
                placeholder="rahul@company.in"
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
              <label>Role *</label>
              <select name="role" value={formData.role} onChange={handleChange}>
                <option value="employee">Employee</option>
                <option value="lead">Team Lead</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div className="form-group">
              <label>Department *</label>
              <select
                name="department"
                value={formData.department}
                onChange={handleChange}
              >
                {DEPTS.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Designation</label>
              <input
                name="designation"
                value={formData.designation}
                onChange={handleChange}
                placeholder="e.g. Senior Developer"
              />
            </div>
            {formData.role === "employee" && (
              <div className="form-group">
                <label>Assign to Team Lead</label>
                <select
                  name="teamId"
                  value={formData.teamId}
                  onChange={handleChange}
                >
                  <option value="">— No team lead assigned —</option>
                  {leads.map((l) => (
                    <option key={l.uid} value={l.uid}>
                      {l.displayName} ({l.department})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div
              className="form-group form-group--full"
              style={{
                borderTop: "1px solid var(--border)",
                paddingTop: "1rem",
                marginTop: "0.25rem",
              }}
            >
              <label>
                Your (Admin) Password * — required to confirm account creation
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
                {creating ? "Creating account…" : "Create User"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Filters */}
      <div className="table-filters">
        <input
          className="filter-search"
          placeholder="Search by name, email, or ID…"
          value={searchQ}
          onChange={(e) => setSearchQ(e.target.value)}
        />
        <select
          className="filter-select"
          value={filterRole}
          onChange={(e) => setFilterRole(e.target.value)}
        >
          <option value="all">All Roles</option>
          <option value="admin">Admin</option>
          <option value="lead">Team Lead</option>
          <option value="employee">Employee</option>
        </select>
      </div>

      {/* Table */}
      {loading ? (
        <div className="card-loading">Loading employees…</div>
      ) : (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>ID</th>
                <th>Email</th>
                <th>Department</th>
                <th>Role</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr key={u.uid}>
                  <td>
                    <div className="table-user-cell">
                      <div className="table-avatar">
                        {u.displayName?.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div>{u.displayName}</div>
                        <div
                          style={{
                            fontSize: "0.72rem",
                            color: "var(--text-muted)",
                          }}
                        >
                          {u.designation || "—"}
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
                    {u.employeeId}
                  </td>
                  <td style={{ fontSize: "0.8rem" }}>{u.email}</td>
                  <td>{u.department}</td>
                  <td>
                    <RolePill role={u.role} />
                  </td>
                  <td>
                    <span
                      className={`status-pill status-pill--${u.isActive ? "green" : "red"}`}
                    >
                      {u.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td>
                    <button
                      className="btn-ghost-sm"
                      onClick={() => toggleActive(u)}
                      disabled={u.uid === userProfile?.uid}
                      title={
                        u.uid === userProfile?.uid
                          ? "Cannot deactivate yourself"
                          : ""
                      }
                    >
                      {u.isActive ? "Deactivate" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="table-empty">
                    No employees match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </Layout>
  );
}

function RolePill({ role }) {
  const map = { admin: "blue", lead: "purple", employee: "gray" };
  const labels = { admin: "Admin", lead: "Team Lead", employee: "Employee" };
  return (
    <span className={`status-pill status-pill--${map[role] || "gray"}`}>
      {labels[role] || role}
    </span>
  );
}
