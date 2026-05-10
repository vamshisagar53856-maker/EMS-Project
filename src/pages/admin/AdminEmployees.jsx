// src/pages/admin/AdminEmployees.jsx
// ============================================================
// Admin creates / manages employees.
// FIX: Passes adminEmail + adminPassword to signup() so the
//      admin session is restored after creating a new user.
// ============================================================

import React, { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useAllUsers } from "../../hooks/useFirestore";
import { useShifts } from "../../hooks/useFirestoreExtensions";
import { ADMIN_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";
import EmployeeOverviewDrawer from "../../components/common/EmployeeOverviewDrawer";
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
  const { data: shifts } = useShifts();
  const { data: users, loading } = useAllUsers();
  const leads = users.filter((u) => u.role === "lead");

  const [showForm, setShowForm] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [viewUser, setViewUser] = useState(null);

  const [formData, setFormData] = useState({
    displayName: "",
    email: "",
    password: "",
    role: "employee",
    department: "Engineering",
    designation: "",
    employeeId: "",
    teamId: "",
    employmentType: "full-time",
  });

  const [editData, setEditData] = useState({
    displayName: "",
    email: "",
    role: "employee",
    department: "Engineering",
    designation: "",
    employeeId: "",
    teamId: "",
    shiftId: "",
    employmentType: "full-time",
    isActive: true,
  });

  // Admin must re-enter their own password so we can restore their session
  const [adminPassword, setAdminPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [createErr, setCreateErr] = useState("");
  const [createOk, setCreateOk] = useState("");
  const [searchQ, setSearchQ] = useState("");
  const [filterRole, setFilterRole] = useState("all");

  const [filterIntern, setFilterIntern] = useState("all");

  const filtered = users.filter((u) => {
    const matchQ =
      u.displayName.toLowerCase().includes(searchQ.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQ.toLowerCase()) ||
      (u.employeeId || "").toLowerCase().includes(searchQ.toLowerCase());
    const matchRole = filterRole === "all" || u.role === filterRole;
    // Intern filter
    let matchIntern = true;
    if (filterIntern === "intern") matchIntern = u.employmentType === "intern";
    else if (filterIntern === "full-time") matchIntern = u.employmentType !== "intern";
    else if (filterIntern === "completing") {
      if (u.employmentType !== "intern" || !u.internshipEndDate) { matchIntern = false; }
      else {
        const daysLeft = Math.ceil((new Date(u.internshipEndDate) - new Date()) / 86400000);
        matchIntern = daysLeft > 0 && daysLeft <= 30;
      }
    } else if (filterIntern === "completed") {
      matchIntern = u.internshipStatus === "completed" || u.internshipStatus === "converted";
    }
    return matchQ && matchRole && matchIntern;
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
        role: formData.employmentType === "intern" ? "employee" : formData.role,
        department: formData.department,
        designation: formData.designation,
        employeeId: formData.employeeId,
        teamId: formData.role === "employee" ? formData.teamId || null : null,
        employmentType: formData.employmentType,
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
        employmentType: "full-time",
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

  function openEdit(user) {
    setEditingUser(user);
    setEditData({
      displayName: user.displayName || "",
      email: user.email || "",
      role: user.role || "employee",
      department: user.department || "Engineering",
      designation: user.designation || "",
      employeeId: user.employeeId || "",
      teamId: user.teamId || "",
      shiftId: user.shiftId || "",
      employmentType: user.employmentType || "full-time",
      isActive: user.isActive !== undefined ? user.isActive : true,
    });
    setShowEdit(true);
    setShowForm(false);
    setCreateErr("");
    setCreateOk("");
  }

  function handleEditChange(e) {
    const { name, value, type, checked } = e.target;
    setEditData((p) => ({
      ...p,
      [name]: type === "checkbox" ? checked : value,
    }));
  }

  async function handleUpdate(e) {
    e.preventDefault();
    setCreateErr("");
    setCreateOk("");
    setUpdating(true);

    try {
      const lead = leads.find((l) => l.uid === editData.teamId);
      const updates = {
        displayName: editData.displayName,
        email: editData.email,
        role: editData.role,
        department: editData.department,
        designation: editData.designation,
        employeeId: editData.employeeId,
        teamId: editData.role === "employee" ? editData.teamId || null : null,
        managerId: editData.role === "employee" ? editData.teamId || null : null,
        teamLeadId: editData.role === "employee" ? editData.teamId || null : null,
        teamLeadName: editData.role === "employee" ? lead?.displayName || "" : "",
        shiftId: editData.shiftId || null,
        employmentType: editData.employmentType || "full-time",
        isActive: editData.isActive,
        updatedAt: serverTimestamp(),
      };

      await updateDoc(doc(db, "users", editingUser.uid), updates);
      setCreateOk(`✅ ${editData.displayName} updated successfully.`);
      setShowEdit(false);
      setEditingUser(null);
    } catch (err) {
      setCreateErr(err.message || "Failed to update user.");
    }
    setUpdating(false);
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
            setShowEdit(false);
            setCreateErr("");
            setCreateOk("");
          }}
        >
          {showForm ? "✕ Cancel" : "+ Add Employee"}
        </button>
      </div>

      {/* Success message */}
      {createOk && <div className="form-success">{createOk}</div>}
      {createErr && <div className="form-error">{createErr}</div>}

      {/* Create form */}
      {showForm && (
        <div className="form-card" style={{ marginBottom: "1.5rem" }}>
          <h3 className="form-card-title">Create New User</h3>
          <p className="text-muted mt-1" style={{ marginBottom: "1rem" }}>
            After creation, the user can log in immediately with the email and
            password you set.
          </p>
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
              <label>Employment Type *</label>
              <select name="employmentType" value={formData.employmentType} onChange={handleChange}>
                <option value="full-time">Full-Time</option>
                <option value="intern">Intern (3 months)</option>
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

      {/* Edit Form */}
      {showEdit && (
        <div className="form-card" style={{ marginBottom: "1.5rem" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "1rem",
            }}
          >
            <h3 className="form-card-title">Edit Employee</h3>
            <button
              className="btn-ghost-sm"
              onClick={() => setShowEdit(false)}
              style={{ color: "var(--red)" }}
            >
              ✕ Close
            </button>
          </div>
          <form onSubmit={handleUpdate} className="form-grid">
            <div className="form-group">
              <label>Full Name *</label>
              <input
                name="displayName"
                value={editData.displayName}
                onChange={handleEditChange}
                required
              />
            </div>
            <div className="form-group">
              <label>Email *</label>
              <input
                name="email"
                type="email"
                value={editData.email}
                onChange={handleEditChange}
                required
              />
            </div>
            <div className="form-group">
              <label>Employee ID *</label>
              <input
                name="employeeId"
                value={editData.employeeId}
                onChange={handleEditChange}
                required
              />
            </div>
            <div className="form-group">
              <label>Role *</label>
              <select
                name="role"
                value={editData.role}
                onChange={handleEditChange}
              >
                <option value="employee">Employee</option>
                <option value="lead">Team Lead</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div className="form-group">
              <label>Department *</label>
              <select
                name="department"
                value={editData.department}
                onChange={handleEditChange}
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
                value={editData.designation}
                onChange={handleEditChange}
              />
            </div>
            <div className="form-group">
              <label>Shift Assignment</label>
              <select
                name="shiftId"
                value={editData.shiftId}
                onChange={handleEditChange}
              >
                <option value="">— No shift assigned —</option>
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.startTime} - {s.endTime})
                  </option>
                ))}
              </select>
            </div>
            {editData.role === "employee" && (
              <div className="form-group">
                <label>Team Lead</label>
                <select
                  name="teamId"
                  value={editData.teamId}
                  onChange={handleEditChange}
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
            <div className="form-group">
              <label>Employment Type</label>
              <select
                name="employmentType"
                value={editData.employmentType}
                onChange={handleEditChange}
              >
                <option value="full-time">Full-Time</option>
                <option value="intern">Intern</option>
              </select>
            </div>
            <div className="form-group">
              <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginTop: "1.5rem" }}>
                <input
                  type="checkbox"
                  name="isActive"
                  checked={editData.isActive}
                  onChange={handleEditChange}
                  style={{ width: "auto" }}
                />
                Account Active
              </label>
            </div>
            {editingUser?.employmentType === "intern" && editingUser?.internshipStatus !== "converted" && (
              <div className="form-group form-group--full">
                <button
                  type="button"
                  className="btn-success-sm"
                  style={{ padding: "0.5rem 1rem", fontSize: "0.82rem" }}
                  onClick={async () => {
                    if (!window.confirm(`Convert ${editingUser.displayName} from Intern to Full-Time?`)) return;
                    setUpdating(true);
                    try {
                      await updateDoc(doc(db, "users", editingUser.uid), {
                        employmentType: "full-time",
                        internshipStatus: "converted",
                        leaveBalance: { casual: 12, sick: 12, annual: 21 },
                        leaveEntitlement: { casual: 12, sick: 12, annual: 21 },
                        updatedAt: serverTimestamp(),
                      });
                      setCreateOk(`✅ ${editingUser.displayName} converted to Full-Time!`);
                      setShowEdit(false);
                      setEditingUser(null);
                    } catch (err) {
                      setCreateErr(err.message);
                    }
                    setUpdating(false);
                  }}
                  disabled={updating}
                >
                  🚀 Convert to Full-Time
                </button>
              </div>
            )}
            <div className="form-group form-group--full">
              <button
                type="submit"
                className="btn-primary"
                disabled={updating}
              >
                {updating ? "Saving changes…" : "Save Changes"}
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
        <select
          className="filter-select"
          value={filterIntern}
          onChange={(e) => setFilterIntern(e.target.value)}
        >
          <option value="all">All Types</option>
          <option value="full-time">Full-Time Only</option>
          <option value="intern">Interns Only</option>
          <option value="completing">Completing Soon</option>
          <option value="completed">Completed</option>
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
                <th>Actions</th>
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
                        <div style={{ display: "flex", alignItems: "center", gap: "0.375rem" }}>
                          {u.displayName}
                          {u.employmentType === "intern" && (
                            <span className="intern-badge">
                              {(() => {
                                const end = u.internshipEndDate ? new Date(u.internshipEndDate) : null;
                                const days = end ? Math.ceil((end - new Date()) / 86400000) : 0;
                                if (days <= 0) return "Completed";
                                if (days <= 30) return `${days}d left`;
                                const m = Math.floor(days / 30);
                                const d = days % 30;
                                return `${m}M ${d}D left`;
                              })()}
                            </span>
                          )}
                        </div>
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
                    <div className="action-btns">
                      <button
                        className="btn-ghost-sm"
                        onClick={() => setViewUser(u)}
                      >
                        View
                      </button>
                      <button
                        className="btn-ghost-sm"
                        onClick={() => openEdit(u)}
                      >
                        Edit
                      </button>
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
                    </div>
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

      {/* Employee Overview Drawer */}
      {viewUser && (
        <EmployeeOverviewDrawer
          user={viewUser}
          shifts={shifts}
          allUsers={users}
          onClose={() => setViewUser(null)}
        />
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
