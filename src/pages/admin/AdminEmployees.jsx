// src/pages/admin/AdminEmployees.jsx
// ============================================================
// Admin creates / manages employees.
// Handles removal requests from Team Leads (requiring Admin approval).
// ============================================================

import React, { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useAllUsers, useDepartments, useCollection } from "../../hooks/useFirestore";
import {
  useShifts,
  usePendingRemovalRequests,
  approveRemovalRequest,
  rejectRemovalRequest,
} from "../../hooks/useFirestoreExtensions";
import { ADMIN_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";
import EmployeeOverviewDrawer from "../../components/common/EmployeeOverviewDrawer";
import {
  doc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { db } from "../../firebase/config";

export default function AdminEmployees() {
  const { signup, userProfile } = useAuth();
  const { data: shifts } = useShifts();
  const { data: users, loading } = useAllUsers();
  const { departments } = useDepartments();
  
  const activeDepts = departments && departments.length > 0
    ? departments.filter((d) => d.active).map((d) => d.name)
    : ["Engineering", "Design", "QA", "HR", "Finance", "Operations", "Administration"];

  const { data: pendingRemovalRequests, loading: removalReqsLoading } =
    usePendingRemovalRequests();
  const leads = users.filter((u) => u.role === "lead");

  const [showForm, setShowForm] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [viewUser, setViewUser] = useState(null);
  const [approvingRemoval, setApprovingRemoval] = useState({});
  const [rejectingRemoval, setRejectingRemoval] = useState({});
  const [removalMsg, setRemovalMsg] = useState("");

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
    joiningDate: "",
    internshipDuration: "3",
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
    joiningDate: "",
    internshipDuration: "3",
    isActive: true,
  });

  // Admin must re-enter their own password so we can restore their session
  const [adminPassword, setAdminPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [createErr, setCreateErr] = useState("");
  const [createOk, setCreateOk] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [searchQ, setSearchQ] = useState("");
  const [filterRole, setFilterRole] = useState("all");
  const [filterIntern, setFilterIntern] = useState("all");

  const [sortBy, setSortBy] = useState("newest");
  const [autoGenerateId, setAutoGenerateId] = useState(true);
  const { data: archivedUsers } = useCollection("archived_users");

  const filtered = users.filter((u) => {
    const matchQ =
      u.displayName.toLowerCase().includes(searchQ.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQ.toLowerCase()) ||
      (u.employeeId || "").toLowerCase().includes(searchQ.toLowerCase());
    const matchRole = filterRole === "all" || u.role === filterRole;
    // Employment type filter
    let matchIntern = true;
    const isInternEmp = (type) => type === "paid-intern" || type === "unpaid-intern" || type === "intern";
    if (filterIntern === "intern") matchIntern = isInternEmp(u.employmentType);
    else if (filterIntern === "full-time")
      matchIntern = !isInternEmp(u.employmentType);
    else if (filterIntern === "paid-intern")
      matchIntern = u.employmentType === "paid-intern" || u.employmentType === "intern";
    else if (filterIntern === "unpaid-intern")
      matchIntern = u.employmentType === "unpaid-intern";
    else if (filterIntern === "completing") {
      if (!isInternEmp(u.employmentType) || !u.internshipEndDate) {
        matchIntern = false;
      } else {
        const daysLeft = Math.ceil(
          (new Date(u.internshipEndDate) - new Date()) / 86400000,
        );
        matchIntern = daysLeft > 0 && daysLeft <= 30;
      }
    } else if (filterIntern === "completed") {
      matchIntern =
        u.internshipStatus === "completed" ||
        u.internshipStatus === "converted";
    }
    return matchQ && matchRole && matchIntern;
  });

  const sortedAndFiltered = [...filtered].sort((a, b) => {
    if (sortBy === "newest") {
      const t1 = a.createdAt?.toMillis?.() || (a.createdAt?.seconds ? a.createdAt.seconds * 1000 : (a.createdAt ? new Date(a.createdAt).getTime() : 0));
      const t2 = b.createdAt?.toMillis?.() || (b.createdAt?.seconds ? b.createdAt.seconds * 1000 : (b.createdAt ? new Date(b.createdAt).getTime() : 0));
      return t2 - t1;
    } else if (sortBy === "oldest") {
      const t1 = a.createdAt?.toMillis?.() || (a.createdAt?.seconds ? a.createdAt.seconds * 1000 : (a.createdAt ? new Date(a.createdAt).getTime() : 0));
      const t2 = b.createdAt?.toMillis?.() || (b.createdAt?.seconds ? b.createdAt.seconds * 1000 : (b.createdAt ? new Date(b.createdAt).getTime() : 0));
      return t1 - t2;
    } else if (sortBy === "a-z") {
      return (a.displayName || "").localeCompare(b.displayName || "");
    } else if (sortBy === "z-a") {
      return (b.displayName || "").localeCompare(a.displayName || "");
    }
    return 0;
  });

  function handleChange(e) {
    setFormData((p) => ({ ...p, [e.target.name]: e.target.value }));
  }
  function validateForm() {
    const errors = {};
    setCreateErr("");

    const isInternForm = formData.employmentType === "paid-intern" || formData.employmentType === "unpaid-intern";

    const hasEmptyField = 
      !formData.displayName.trim() || 
      !formData.email.trim() || 
      !formData.password.trim() || 
      !formData.department.trim() || 
      !formData.designation.trim() || 
      !formData.joiningDate.trim() ||
      !adminPassword.trim();

    if (hasEmptyField) {
      setCreateErr("All required fields must be filled");
    }

    // Full Name
    if (!formData.displayName.trim()) {
      errors.displayName = "Full name is required";
    } else if (!/^[A-Za-z ]+$/.test(formData.displayName)) {
      errors.displayName = "Name should contain only letters and spaces";
    }

    // Email
    if (!formData.email.trim()) {
      errors.email = "Email is required";
    } else {
      const emailRegex = /^[A-Za-z0-9][A-Za-z0-9._%+-]*@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
      if (!emailRegex.test(formData.email.trim())) {
        errors.email = "Please enter a valid email address";
      }
    }

    // Password
    if (!formData.password.trim()) {
      errors.password = "Password is required";
    } else if (formData.password.length < 6) {
      errors.password = "Password must be at least 6 characters";
    }

    // Department
    if (!formData.department.trim()) {
      errors.department = "Missing department";
    }

    // Designation
    if (!formData.designation.trim()) {
      errors.designation = "Missing designation";
    }

    // Date of Joining — required, no future dates
    if (!formData.joiningDate.trim()) {
      errors.joiningDate = "Date of Joining is required";
    } else {
      const jd = new Date(formData.joiningDate);
      const today = new Date();
      today.setHours(23, 59, 59, 999);
      if (isNaN(jd.getTime())) {
        errors.joiningDate = "Invalid date";
      } else if (jd > today) {
        errors.joiningDate = "Joining date cannot be in the future";
      }
    }

    // Internship duration — required for intern types
    if (isInternForm) {
      const dur = parseInt(formData.internshipDuration, 10);
      if (!formData.internshipDuration || isNaN(dur) || dur < 1 || dur > 24) {
        errors.internshipDuration = "Internship duration must be between 1 and 24 months";
      }
    }

    setFieldErrors(errors);

    return Object.keys(errors).length === 0 && !hasEmptyField;
  }

  async function handleCreate(e) {
    e.preventDefault();

    if (!validateForm()) return;
    setCreateErr("");
    setCreateOk("");
    if (!adminPassword) {
      setCreateErr("Admin password is incorrect");
      return;
    }
    setCreating(true);
    try {
      await signup({
        email: formData.email,
        password: formData.password,
        displayName: formData.displayName,
        role: (formData.employmentType === "paid-intern" || formData.employmentType === "unpaid-intern") ? "employee" : formData.role,
        department: formData.department,
        designation: formData.designation,
        employeeId: autoGenerateId ? "" : formData.employeeId,
        teamId: formData.role === "employee" ? formData.teamId || null : null,
        employmentType: formData.employmentType,
        joiningDate: formData.joiningDate,
        internshipDuration: formData.internshipDuration,
        adminEmail: userProfile.email,
        adminPassword,
      });
      setCreateOk("Employee account created successfully");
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
        joiningDate: "",
        internshipDuration: "3",
      });
      setAdminPassword("");
      setShowForm(false);
    } catch (err) {
      setCreateErr(err.message || "Failed to create user.");
    }
    setCreating(false);
  }

  async function toggleActive(user) {
  const actionText = user.isActive ? "remove" : "activate";

  const confirmAction = window.confirm(
    `Are you sure you want to ${actionText} ${user.displayName}?`
  );

  if (!confirmAction) return;

  try {
    await updateDoc(doc(db, "users", user.uid), {
      isActive: !user.isActive,
      updatedAt: serverTimestamp(),
    });

    setCreateOk(
      `✅ ${user.displayName} ${
        user.isActive ? "removed" : "activated"
      } successfully.`
    );

    setTimeout(() => {
      setCreateOk("");
    }, 3000);
  } catch (err) {
    setCreateErr(
      err.message || "Failed to update employee status."
    );

    setTimeout(() => {
      setCreateErr("");
    }, 3000);
  }
}
async function removeEmployee(user) {
  if (user.uid === userProfile?.uid) {
    setCreateErr("You cannot remove your own account.");
    return;
  }

  const confirmDelete = window.confirm(
    `Are you sure you want to permanently remove ${user.displayName}?`
  );

  if (!confirmDelete) return;

  try {
    const archiveData = {
      uid: user.uid,
      displayName: user.displayName || "",
      employeeId: user.employeeId || "",
      email: user.email || "",
      department: user.department || "",
      role: user.role || "",
      removedBy: userProfile?.displayName || userProfile?.email || "Admin",
      removedAt: new Date().toISOString(),
      previousTeamLead: user.teamLeadName || "None",
      status: "archived",
      originalUserData: { ...user, isActive: false },
    };

    await setDoc(doc(db, "archived_users", user.uid), archiveData);
    await deleteDoc(doc(db, "users", user.uid));

    setCreateOk(`✅ ${user.displayName} removed successfully.`);

    setTimeout(() => {
      setCreateOk("");
    }, 3000);
  } catch (err) {
    setCreateErr(err.message || "Failed to remove employee.");

    setTimeout(() => {
      setCreateErr("");
    }, 3000);
  }
}

async function restoreEmployee(archivedUser) {
  const confirmRestore = window.confirm(
    `Are you sure you want to restore ${archivedUser.displayName}'s account?`
  );
  if (!confirmRestore) return;

  try {
    const original = archivedUser.originalUserData || {
      uid: archivedUser.uid,
      displayName: archivedUser.displayName,
      employeeId: archivedUser.employeeId,
      email: archivedUser.email,
      department: archivedUser.department,
      role: archivedUser.role,
      isActive: true,
    };

    original.isActive = true;
    original.updatedAt = serverTimestamp();

    await setDoc(doc(db, "users", archivedUser.uid), original);
    await deleteDoc(doc(db, "archived_users", archivedUser.uid));

    setCreateOk(`✅ ${archivedUser.displayName} restored successfully.`);
    setTimeout(() => {
      setCreateOk("");
    }, 3000);
  } catch (err) {
    setCreateErr(err.message || "Failed to restore employee.");
    setTimeout(() => {
      setCreateErr("");
    }, 3000);
  }
}

async function deletePermanently(archivedUser) {
  const confirmDelete = window.confirm(
    `Are you sure you want to PERMANENTLY delete ${archivedUser.displayName}? This action cannot be undone.`
  );
  if (!confirmDelete) return;

  try {
    await deleteDoc(doc(db, "archived_users", archivedUser.uid));
    setCreateOk(`✅ ${archivedUser.displayName} permanently deleted.`);
    setTimeout(() => {
      setCreateOk("");
    }, 3000);
  } catch (err) {
    setCreateErr(err.message || "Failed to delete employee permanently.");
    setTimeout(() => {
      setCreateErr("");
    }, 3000);
  }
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
      employmentType: user.employmentType === "intern" ? "paid-intern" : (user.employmentType || "full-time"),
      joiningDate: user.joiningDate || "",
      internshipDuration: user.internshipDuration ? String(user.internshipDuration) : "3",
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
      const normalizedType = editData.employmentType === "intern" ? "paid-intern" : (editData.employmentType || "full-time");
      const isInternEdit = normalizedType === "paid-intern" || normalizedType === "unpaid-intern";

      // Recalculate internship end date if joiningDate or duration changed
      let internFields = {};
      if (isInternEdit && editData.joiningDate) {
        const dur = parseInt(editData.internshipDuration, 10) || 3;
        const jd = new Date(editData.joiningDate);
        const internEnd = new Date(jd);
        internEnd.setMonth(internEnd.getMonth() + dur);
        internFields = {
          internshipStartDate: editData.joiningDate,
          internshipEndDate: internEnd.toISOString().split("T")[0],
          internshipDuration: dur,
        };
      }

      const updates = {
        displayName: editData.displayName,
        email: editData.email,
        role: editData.role,
        department: editData.department,
        designation: editData.designation,
        employeeId: editData.employeeId,
        teamId: editData.role === "employee" ? editData.teamId || null : null,
        managerId:
          editData.role === "employee" ? editData.teamId || null : null,
        teamLeadId:
          editData.role === "employee" ? editData.teamId || null : null,
        teamLeadName:
          editData.role === "employee" ? lead?.displayName || "" : "",
        shiftId: editData.shiftId || null,
        employmentType: normalizedType,
        ...(editData.joiningDate ? { joiningDate: editData.joiningDate } : {}),
        ...internFields,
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

  // ─────────────────────────────────────────
  // REMOVAL REQUEST HANDLERS
  // ─────────────────────────────────────────

  async function handleApproveRemoval(requestId, employeeUid) {
    if (
      !window.confirm(
        `Approve this removal request? The employee will be removed from their team.`,
      )
    )
      return;

    setApprovingRemoval((p) => ({ ...p, [requestId]: true }));
    setRemovalMsg("");

    try {
      await approveRemovalRequest(requestId, userProfile.uid);
      setRemovalMsg(`✅ Employee removed successfully.`);
      // Auto-clear message after 3 seconds
      setTimeout(() => setRemovalMsg(""), 3000);
    } catch (err) {
      console.error("[AdminEmployees] approve removal error:", err);
      setRemovalMsg(`❌ Failed to approve removal: ${err.message}`);
    }

    setApprovingRemoval((p) => ({ ...p, [requestId]: false }));
  }

  async function handleRejectRemoval(requestId) {
    const reason = prompt("Why are you rejecting this removal request?");
    if (reason === null) return;

    setRejectingRemoval((p) => ({ ...p, [requestId]: true }));
    setRemovalMsg("");

    try {
      await rejectRemovalRequest(
        requestId,
        userProfile.uid,
        reason || "Rejected by Admin",
      );
      setRemovalMsg(`✅ Removal request rejected.`);
      // Auto-clear message after 3 seconds
      setTimeout(() => setRemovalMsg(""), 3000);
    } catch (err) {
      console.error("[AdminEmployees] reject removal error:", err);
      setRemovalMsg(`❌ Failed to reject removal: ${err.message}`);
    }

    setRejectingRemoval((p) => ({ ...p, [requestId]: false }));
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
      {removalMsg && (
        <div
          className={
            removalMsg.startsWith("✅") ? "form-success" : "form-error"
          }
          style={{ marginBottom: "1rem" }}
        >
          {removalMsg}
        </div>
      )}

      {/* Pending Removal Requests Section */}
      {pendingRemovalRequests.length > 0 && (
        <div className="form-card" style={{ marginBottom: "1.5rem" }}>
          <h3 className="form-card-title">
            Pending Removal Requests ({pendingRemovalRequests.length})
          </h3>
          <p className="text-muted mt-1" style={{ marginBottom: "1rem" }}>
            Team Leads have requested removal of these employees. Review and
            approve or reject each request.
          </p>

          {removalReqsLoading ? (
            <div style={{ padding: "1rem" }}>Loading requests…</div>
          ) : (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "0.75rem",
              }}
            >
              {pendingRemovalRequests.map((req) => (
                <div
                  key={req.id}
                  style={{
                    padding: "0.875rem",
                    border: "1px solid var(--border)",
                    borderRadius: "6px",
                    backgroundColor: "var(--bg-secondary)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "1rem",
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div
                      style={{
                        fontWeight: "500",
                        marginBottom: "0.25rem",
                      }}
                    >
                      {req.employeeName}
                      {req.employeeId && (
                        <span
                          style={{
                            fontSize: "0.75rem",
                            color: "var(--text-muted)",
                            marginLeft: "0.5rem",
                          }}
                        >
                          ({req.employeeId})
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        fontSize: "0.8rem",
                        color: "var(--text-muted)",
                        marginBottom: "0.25rem",
                      }}
                    >
                      Requested by {req.teamLeadName}
                    </div>
                    {req.reason && (
                      <div
                        style={{
                          fontSize: "0.75rem",
                          color: "var(--text-muted)",
                        }}
                      >
                        Reason: {req.reason}
                      </div>
                    )}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      gap: "0.5rem",
                    }}
                  >
                    <button
                      className="btn-ghost-sm"
                      style={{ color: "var(--green)" }}
                      onClick={() =>
                        handleApproveRemoval(req.id, req.employeeUid)
                      }
                      disabled={approvingRemoval[req.id]}
                    >
                      {approvingRemoval[req.id] ? "Approving…" : "✓ Approve"}
                    </button>
                    <button
                      className="btn-ghost-sm"
                      style={{ color: "var(--red)" }}
                      onClick={() => handleRejectRemoval(req.id)}
                      disabled={rejectingRemoval[req.id]}
                    >
                      {rejectingRemoval[req.id] ? "Rejecting…" : "✕ Reject"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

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
                onChange={(e) => {
                  const value = e.target.value.replace(/[^A-Za-z ]/g, "");

                  setFormData((p) => ({
                    ...p,
                    displayName: value,
                  }));
                }}
                required
                placeholder="Rahul Kumar"
                className={fieldErrors.displayName ? "input-error" : ""}
              />

              {fieldErrors.displayName && (
                <span className="form-error">{fieldErrors.displayName}</span>
              )}
            </div>
            <div className="form-group">
              <label>Email *</label>
              <input
                name="email"
                type="text"
                value={formData.email}
                onChange={(e) => {
                  setFormData((p) => ({
                    ...p,
                    email: e.target.value,
                  }));
                }}
                placeholder="abcd@gmail.com"
                className={fieldErrors.email ? "input-error" : ""}
              />
              {fieldErrors.email && (
                <span className="form-error">{fieldErrors.email}</span>
              )}
            </div>

            <div className="form-group">
              <label>Password for new user * (min 6 chars)</label>

              <div className="input-with-icon">
                <input
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={formData.password}
                  onChange={handleChange}
                  required
                  minLength={6}
                  placeholder="New user's login password"
                  className={fieldErrors.password ? "input-error" : ""}
                />

                <button
                  type="button"
                  className="input-icon-btn"
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="20"
                      height="20"
                      fill="currentColor"
                      viewBox="0 0 16 16"
                    >
                      <path d="M13.359 11.238C15.06 9.72 16 8 16 8s-3-5.5-8-5.5a7.028 7.028 0 0 0-2.79.588l.77.771A5.944 5.944 0 0 1 8 3.5c2.12 0 3.879 1.168 5.168 2.457A13.134 13.134 0 0 1 14.828 8c-.058.087-.122.183-.195.288-.335.48-.83 1.12-1.465 1.755-.165.165-.337.328-.517.486l.708.709z" />
                      <path d="M3.35 5.47c-.18.16-.353.322-.518.487A13.134 13.134 0 0 0 1.172 8l.195.288c.335.48.83 1.12 1.465 1.755C4.121 11.332 5.881 12.5 8 12.5c.716 0 1.39-.133 2.02-.36l.77.772A7.029 7.029 0 0 1 8 13.5C3 13.5 0 8 0 8s.939-1.721 2.641-3.238l.708.709zm10.296 8.884-12-12 .708-.708 12 12-.708.708z" />
                    </svg>
                  ) : (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 576 512"
                      width="20"
                      height="20"
                      fill="currentColor"
                    >
                      <path d="M288 32c-80.8 0-145.5 36.8-192.6 80.6C48.6 156 17.3 208 2.5 243.7c-3.3 7.9-3.3 16.7 0 24.6C17.3 304 48.6 356 95.4 399.4C142.5 443.2 207.2 480 288 480s145.5-36.8 192.6-80.6c46.8-43.5 78.1-95.4 93-131.1c3.3-7.9 3.3-16.7 0-24.6c-14.9-35.7-46.2-87.7-93-131.1C433.5 68.8 368.8 32 288 32z" />
                    </svg>
                  )}
                </button>
              </div>

              {fieldErrors.password && (
                <span className="form-error">{fieldErrors.password}</span>
              )}
            </div>
            <div className="form-group">
              <label style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <input
                  type="checkbox"
                  checked={autoGenerateId}
                  onChange={(e) => setAutoGenerateId(e.target.checked)}
                  style={{ width: "auto" }}
                />
                Auto-generate Employee ID
              </label>
              {!autoGenerateId && (
                <input
                  name="employeeId"
                  value={formData.employeeId}
                  onChange={handleChange}
                  placeholder="e.g. EMP-099"
                  style={{ marginTop: "0.5rem" }}
                />
              )}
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
              <select
                name="employmentType"
                value={formData.employmentType}
                onChange={handleChange}
              >
                <option value="full-time">Full Time Employee</option>
                <option value="paid-intern">Paid Intern</option>
                <option value="unpaid-intern">Unpaid Intern</option>
              </select>
            </div>
            <div className="form-group">
              <label>Date of Joining *</label>
              <input
                name="joiningDate"
                type="date"
                value={formData.joiningDate}
                onChange={handleChange}
                max={new Date().toISOString().split("T")[0]}
                className={fieldErrors.joiningDate ? "input-error" : ""}
              />
              {fieldErrors.joiningDate && (
                <span className="form-error">{fieldErrors.joiningDate}</span>
              )}
            </div>
            {(formData.employmentType === "paid-intern" || formData.employmentType === "unpaid-intern") && (
              <div className="form-group">
                <label>Internship Duration (months) *</label>
                <select
                  name="internshipDuration"
                  value={formData.internshipDuration}
                  onChange={handleChange}
                  className={fieldErrors.internshipDuration ? "input-error" : ""}
                >
                  <option value="1">1 month</option>
                  <option value="2">2 months</option>
                  <option value="3">3 months</option>
                  <option value="4">4 months</option>
                  <option value="5">5 months</option>
                  <option value="6">6 months</option>
                  <option value="12">12 months</option>
                </select>
                {fieldErrors.internshipDuration && (
                  <span className="form-error">{fieldErrors.internshipDuration}</span>
                )}
              </div>
            )}
            <div className="form-group">
              <label>Department *</label>
              <select
                name="department"
                value={formData.department}
                onChange={handleChange}
                className={fieldErrors.department ? "input-error" : ""}
              >
                {activeDepts.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
              {fieldErrors.department && (
                <span className="form-error">{fieldErrors.department}</span>
              )}
            </div>
            <div className="form-group">
              <label>Designation *</label>
              <input
                name="designation"
                value={formData.designation}
                onChange={handleChange}
                placeholder="e.g. Senior Developer"
                className={fieldErrors.designation ? "input-error" : ""}
              />
              {fieldErrors.designation && (
                <span className="form-error">{fieldErrors.designation}</span>
              )}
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
              <div className="input-with-icon">
                <input
                  type={showAdminPassword ? "text" : "password"}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  required
                  placeholder="Your login password"
                />

                <button
                  type="button"
                  className="input-icon-btn"
                  onClick={() => setShowAdminPassword((v) => !v)}
                >
                  {showAdminPassword ? (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={1.5}
                      stroke="currentColor"
                      width="18"
                      height="18"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88"
                      />
                    </svg>
                  ) : (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={1.5}
                      stroke="currentColor"
                      width="18"
                      height="18"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
                      />
                    </svg>
                  )}
                </button>
              </div>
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
                {activeDepts.map((d) => (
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
                <option value="full-time">Full Time Employee</option>
                <option value="paid-intern">Paid Intern</option>
                <option value="unpaid-intern">Unpaid Intern</option>
              </select>
            </div>
            <div className="form-group">
              <label>Date of Joining</label>
              <input
                name="joiningDate"
                type="date"
                value={editData.joiningDate}
                onChange={handleEditChange}
                max={new Date().toISOString().split("T")[0]}
              />
              {!editData.joiningDate && (
                <span className="form-error" style={{ color: "var(--text-muted)", fontStyle: "italic" }}>
                  Not set — enter the correct joining date
                </span>
              )}
            </div>
            {(editData.employmentType === "paid-intern" || editData.employmentType === "unpaid-intern") && (
              <div className="form-group">
                <label>Internship Duration (months)</label>
                <select
                  name="internshipDuration"
                  value={editData.internshipDuration}
                  onChange={handleEditChange}
                >
                  <option value="1">1 month</option>
                  <option value="2">2 months</option>
                  <option value="3">3 months</option>
                  <option value="4">4 months</option>
                  <option value="5">5 months</option>
                  <option value="6">6 months</option>
                  <option value="12">12 months</option>
                </select>
              </div>
            )}
            <div className="form-group">
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  marginTop: "1.5rem",
                }}
              >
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
            {(editingUser?.employmentType === "paid-intern" || editingUser?.employmentType === "unpaid-intern" || editingUser?.employmentType === "intern") &&
              editingUser?.internshipStatus !== "converted" && (
                <div className="form-group form-group--full">
                  <button
                    type="button"
                    className="btn-success-sm"
                    style={{ padding: "0.5rem 1rem", fontSize: "0.82rem" }}
                    onClick={async () => {
                      if (
                        !window.confirm(
                          `Convert ${editingUser.displayName} from Intern to Full-Time?`,
                        )
                      )
                        return;
                      setUpdating(true);
                      try {
                        await updateDoc(doc(db, "users", editingUser.uid), {
                          employmentType: "full-time",
                          internshipStatus: "converted",
                          leaveBalance: { casual: 12, sick: 12, annual: 21 },
                          leaveEntitlement: {
                            casual: 12,
                            sick: 12,
                            annual: 21,
                          },
                          updatedAt: serverTimestamp(),
                        });
                        setCreateOk(
                          `✅ ${editingUser.displayName} converted to Full-Time!`,
                        );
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
              <button type="submit" className="btn-primary" disabled={updating}>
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
          <option value="full-time">Full Time Employee</option>
          <option value="paid-intern">Paid Intern</option>
          <option value="unpaid-intern">Unpaid Intern</option>
          <option value="completing">Completing Soon</option>
          <option value="completed">Completed</option>
        </select>
        <select
          className="filter-select"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
        >
          <option value="newest">Newly Added First</option>
          <option value="oldest">Oldest First</option>
          <option value="a-z">A-Z</option>
          <option value="z-a">Z-A</option>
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
              {sortedAndFiltered.map((u) => (
                <tr key={u.uid}>
                  <td>
                    <div className="table-user-cell">
                      <div className="table-avatar">
                        {u.displayName?.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "0.375rem",
                          }}
                        >
                          {u.displayName}
                          {(u.employmentType === "paid-intern" || u.employmentType === "unpaid-intern" || u.employmentType === "intern") && (
                            <span className="intern-badge">
                              {(() => {
                                const end = u.internshipEndDate
                                  ? new Date(u.internshipEndDate)
                                  : null;
                                const days = end
                                  ? Math.ceil((end - new Date()) / 86400000)
                                  : 0;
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
  className="btn-danger-sm"
  onClick={() => removeEmployee(u)}
  disabled={u.uid === userProfile?.uid}
  title={
    u.uid === userProfile?.uid
      ? "Cannot remove yourself"
      : ""
  }
>
  Remove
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
              {sortedAndFiltered.length === 0 && (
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

      {/* Archived / Deleted Employees Section */}
      {archivedUsers && archivedUsers.length > 0 && (
        <div className="form-card" style={{ marginTop: "2rem" }}>
          <h3 className="form-card-title">Past Members / Deleted Accounts</h3>
          <p className="text-muted mt-1" style={{ marginBottom: "1.5rem" }}>
            History of removed employees. You can restore their accounts or permanently delete them.
          </p>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>ID</th>
                  <th>Email</th>
                  <th>Department</th>
                  <th>Role</th>
                  <th>Removed By</th>
                  <th>Removed At</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {archivedUsers.map((au) => (
                  <tr key={au.uid || au.id}>
                    <td>{au.displayName}</td>
                    <td style={{ fontFamily: "var(--font-mono)", fontSize: "0.8rem" }}>
                      {au.employeeId}
                    </td>
                    <td style={{ fontSize: "0.8rem" }}>{au.email}</td>
                    <td>{au.department}</td>
                    <td>
                      <RolePill role={au.role} />
                    </td>
                    <td>{au.removedBy}</td>
                    <td style={{ fontSize: "0.8rem" }}>
                      {au.removedAt?.toDate
                        ? au.removedAt.toDate().toLocaleDateString()
                        : au.removedAt
                        ? new Date(au.removedAt).toLocaleDateString()
                        : "—"}
                    </td>
                    <td>
                      <div className="action-btns">
                        <button
                          className="btn-ghost-sm"
                          style={{ color: "var(--green)" }}
                          onClick={() => restoreEmployee(au)}
                        >
                          Restore
                        </button>
                        <button
                          className="btn-danger-sm"
                          onClick={() => deletePermanently(au)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
