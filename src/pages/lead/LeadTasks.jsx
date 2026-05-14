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

  const [form, setForm] = useState({
    title: "",
    description: "",
    assignedTo: "",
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
    const assignee = members.find((m) => m.uid === form.assignedTo);
    if (!assignee) {
      setMsg("❌ Select a team member.");
      setSaving(false);
      return;
    }
    try {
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
      setMsg("✅ Task assigned!");
      setForm({ title: "", description: "", assignedTo: "", priority: "medium", deadline: "" });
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

      <div className="two-col-layout">
        <div className="form-card">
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
              <select
                name="assignedTo"
                value={form.assignedTo}
                onChange={handleChange}
                required
              >
                <option value="">— Select team member —</option>
                {members
                  .filter((m) => m.isActive)
                  .map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.displayName}
                    </option>
                  ))}
              </select>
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
              <option value="pending">Pending</option>
              <option value="in_progress">In Progress</option>
              <option value="done">Done</option>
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
                    <span>👤 {t.assignedToName}</span>
                    <span>
                      📅{" "}
                      {t.deadline?.toDate?.()?.toLocaleDateString?.("en-IN") || "—"}
                    </span>
                  </div>
                  <div style={{ marginTop: "0.5rem" }}>
                    <select
                      value={t.status}
                      onChange={(e) => handleStatusChange(t.id, e.target.value)}
                      className={`status-select status-select--${
                        t.status === "done"
                          ? "green"
                          : t.status === "in_progress"
                            ? "blue"
                            : "gray"
                      }`}
                    >
                      <option value="pending">Pending</option>
                      <option value="in_progress">In Progress</option>
                      <option value="done">Done</option>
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
