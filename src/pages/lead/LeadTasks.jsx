// src/pages/lead/LeadTasks.jsx
import React, { useState, useCallback } from "react";
import { useAuth } from "../../context/AuthContext";
import { createTask, updateTaskStatus, getTodayStr } from "../../hooks/useFirestore";
import { useLeadData } from "../../context/LeadContext";
import { LEAD_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";

export default function LeadTasks() {
  const { userProfile } = useAuth();
  const leadId = userProfile?.uid;
  const { tasks, members, tasksLoading: tLoad } = useLeadData();
  const [showMembers, setShowMembers] = useState(false);

  const [form, setForm] = useState({
    title: "",
    description: "",
    assignedTo: [],
    priority: "medium",
    deadline: "",
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");

  // Optimistic task status — maps taskId → overridden status while saving
  const [pendingStatus, setPendingStatus] = useState({});

  function handleChange(e) {
    setForm((p) => ({ ...p, [e.target.name]: e.target.value }));
  }

  async function handleAssign(e) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    const assignees = members.filter((m) =>
  form.assignedTo.includes(m.uid)
);

if (assignees.length === 0) {
  setMsg("❌ Select at least one team member.");
  setSaving(false);
  return;
}
    if (!assignees) {
      setMsg("❌ Select a team member.");
      setSaving(false);
      return;
    }
    try {
      for (const assignee of assignees) {
      await createTask({
        title: form.title,
        description: form.description,
        assignedTo: assignee.uid,
        assignedToName: assignee.displayName,
        assignedBy: userProfile.uid,
        assignedByName: userProfile.displayName,
        teamId: leadId,
        department: userProfile.department,
        priority: form.priority,
        deadline: form.deadline,
      });
    }
      setMsg("✅ Task assigned!");
      setForm({ title: "", description: "", assignedTo: [], priority: "medium", deadline: "" });
    } catch (err) {
      setMsg("❌ " + err.message);
    }
    setSaving(false);
  }

  // Optimistic status change — updates UI immediately, then persists
  const handleStatusChange = useCallback(
    async (taskId, newStatus) => {
      setPendingStatus((p) => ({ ...p, [taskId]: newStatus }));
      try {
        await updateTaskStatus(taskId, newStatus);
      } catch (err) {
        console.error("[LeadTasks] status update failed:", err);
        // Rollback on error — Firestore onSnapshot will restore real value
        setPendingStatus((p) => {
          const next = { ...p };
          delete next[taskId];
          return next;
        });
      } finally {
        // Clean up override once Firestore snapshot arrives (short delay)
        setTimeout(() => {
          setPendingStatus((p) => {
            const next = { ...p };
            delete next[taskId];
            return next;
          });
        }, 3000);
      }
    },
    [],
  );

  const filtered = tasks
    .map((t) => ({
      ...t,
      // Apply optimistic override if present
      status: pendingStatus[t.id] ?? t.status,
    }))
    .filter((t) => filterStatus === "all" || t.status === filterStatus);

  return (
    <Layout navItems={LEAD_NAV} panelLabel="Team Lead Panel">
      <div className="page-header">
        <h1 className="page-title">Tasks</h1>
      </div>

      <div
  className="two-col-layout"
  style={{
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "1.5rem",
    alignItems: "start",
  }}
>
        <div
  className="form-card"
  style={{
    position: "sticky",
    top: "1.5rem",
    alignSelf: "start",
    height: "fit-content",
  }}
>
          <h3 className="form-card-title">Assign Task</h3>
          {msg && (
            <div className={msg.startsWith("✅") ? "form-success" : "form-error"}>
              {msg}
            </div>
          )}
          <form onSubmit={handleAssign}>
            <div className="form-group">
              <label>Title *</label>
              <input
                name="title"
                value={form.title}
                onChange={handleChange}
                required
                placeholder="Task title"
              />
            </div>

            <div className="form-group">
  <label>Assign To *</label>

  <div
    onClick={() => setShowMembers(!showMembers)}
    style={{
      border: "1px solid #ddd",
      borderRadius: "8px",
      padding: "10px",
      cursor: "pointer",
      background: "#fff",
      
    }}
  >
    ▼ Select Team Members
  </div>

  {showMembers && (
    <div
      style={{
        border: "1px solid #ddd",
        borderRadius: "8px",
        padding: "10px",
        marginTop: "5px",
        display: "inline-block",
      }}
    >
      {members
        .filter((m) => m.isActive)
        .map((m) => (
          <div
            key={m.uid}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              marginBottom: "8px",
             
            }}
          >
            <input
              type="checkbox"
               style={{
      width: "16px",
      height: "16px",
      margin: 0,
      flex: "none",
    }}
              checked={form.assignedTo.includes(m.uid)}
              onChange={(e) => {
                if (e.target.checked) {
                  setForm((p) => ({
                    ...p,
                    assignedTo: [...p.assignedTo, m.uid],
                  }));
                } else {
                  setForm((p) => ({
                    ...p,
                    assignedTo: p.assignedTo.filter(
                      (id) => id !== m.uid
                    ),
                  }));
                }
              }}
            />

            <span style={{ margin: 0 }}>{m.displayName}</span>
          </div>
        ))}
    </div>
  )}
</div>
            <div className="form-row">
              <div className="form-group">
                <label>Priority</label>
                <select name="priority" value={form.priority} onChange={handleChange}>
                  <option value="high">🔴 High</option>
                  <option value="medium">🟡 Medium</option>
                  <option value="low">🟢 Low</option>
                </select>
              </div>
              <div className="form-group">
                <label>Deadline *</label>
                <input
                  name="deadline"
                  type="date"
                  value={form.deadline}
                  onChange={handleChange}
                  required
                  min={getTodayStr()}
                />
              </div>
            </div>
            <div className="form-group">
              <label>Description</label>
              <textarea
                name="description"
                value={form.description}
                onChange={handleChange}
                rows={3}
                placeholder="Details…"
              />
            </div>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Assigning…" : "Assign Task"}
            </button>
          </form>
        </div>

        <div className="dashboard-card">
          <div className="card-header">
            <h3 className="card-title">Team Tasks</h3>
            <select
              className="filter-select-sm"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
            >
              <option value="all">All</option>
              <option value="PENDING">Todo</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
              <option value="BLOCKED">Blocked</option>
            </select>
          </div>
          {tLoad ? (
            <div className="card-loading">Loading…</div>
          ) : filtered.length === 0 ? (
            <div className="card-empty">No tasks.</div>
          ) : (
            <div className="task-list">
              {filtered.map((t) => (
                <div key={t.id} className="task-card">
                  <div className="task-card-header">
                    <span className="task-title">{t.title}</span>
                    <span
                      className={`status-pill status-pill--${
                        t.priority === "high"
                          ? "red"
                          : t.priority === "medium"
                            ? "amber"
                            : "green"
                      }`}
                    >
                      {t.priority}
                    </span>
                  </div>
                  <div className="task-card-meta">
  <span
    style={{
      display: "flex",
      alignItems: "center",
      gap: "5px",
    }}
  >
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      width="15"
      height="15"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z"
      />
    </svg>

    {t.assignedToName}
  </span>

  <span
    style={{
      display: "flex",
      alignItems: "center",
      gap: "5px",
    }}
  >
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      width="15"
      height="15"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"
      />
    </svg>

    {t.deadline?.toDate?.()?.toLocaleDateString?.("en-IN") || "—"}
  </span>
</div>
                  <div style={{ marginTop: "0.5rem" }}>
                    <select
                      value={t.status}
                      onChange={(e) => handleStatusChange(t.id, e.target.value)}
                      className={`status-select status-select--${
                        t.status === "COMPLETED"
                          ? "green"
                          : t.status === "IN_PROGRESS"
                            ? "blue"
                            : t.status === "BLOCKED"
                              ? "red"
                              : "gray"
                      }`}
                    >
                      <option value="PENDING">Todo</option>
                      <option value="IN_PROGRESS">In Progress</option>
                      <option value="COMPLETED">Completed</option>
                      <option value="BLOCKED">Blocked</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
