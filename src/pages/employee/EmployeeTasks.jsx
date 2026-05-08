// src/pages/employee/EmployeeTasks.jsx
import React, { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useMyTasks, updateTaskStatus } from "../../hooks/useFirestore";
import { EMPLOYEE_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";

export default function EmployeeTasks() {
  const { userProfile } = useAuth();
  const { data: tasks, loading } = useMyTasks(userProfile?.uid);
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterPriority, setFilterPriority] = useState("all");
  const [updating, setUpdating] = useState({});

  const filtered = tasks.filter((t) => {
    const ms = filterStatus === "all" || t.status === filterStatus;
    const mp = filterPriority === "all" || t.priority === filterPriority;
    return ms && mp;
  });

  async function handleStatusChange(taskId, newStatus) {
    setUpdating((p) => ({ ...p, [taskId]: true }));
    await updateTaskStatus(taskId, newStatus);
    setUpdating((p) => ({ ...p, [taskId]: false }));
  }

  return (
    <Layout navItems={EMPLOYEE_NAV} panelLabel="My Portal">
      <div className="page-header">
        <h1 className="page-title">My Tasks</h1>
      </div>

      <div className="table-filters">
        <select
          className="filter-select"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
        >
          <option value="all">All Status</option>
          <option value="pending">Pending</option>
          <option value="in_progress">In Progress</option>
          <option value="done">Done</option>
        </select>
        <select
          className="filter-select"
          value={filterPriority}
          onChange={(e) => setFilterPriority(e.target.value)}
        >
          <option value="all">All Priority</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
      </div>

      {loading ? (
        <div className="card-empty">No tasks found.</div>
      ) : (
        <div className="task-cards-grid">
          {filtered.map((t) => (
            <div
              key={t.id}
              className={`task-detail-card priority-border-${t.priority}`}
            >
              <div className="task-detail-header">
                <span className="task-detail-title">{t.title}</span>
                <span
                  className={`status-pill status-pill--${t.priority === "high" ? "red" : t.priority === "medium" ? "amber" : "green"}`}
                >
                  {t.priority}
                </span>
              </div>
              {t.description && (
                <p className="task-detail-desc">{t.description}</p>
              )}
              <div className="task-detail-meta">
                <span>📋 Assigned by: {t.assignedByName}</span>
                <span>
                  📅 Due:{" "}
                  {t.deadline?.toDate?.()?.toLocaleDateString?.("en-IN") || "—"}
                </span>
                {t.completedAt && (
                  <span>
                    ✅ Done:{" "}
                    {t.completedAt?.toDate?.()?.toLocaleDateString?.("en-IN")}
                  </span>
                )}
              </div>
              <div className="task-detail-actions">
                <span>Status:</span>
                <select
                  value={t.status}
                  onChange={(e) => handleStatusChange(t.id, e.target.value)}
                  disabled={updating[t.id]}
                  className={`status-select status-select--${t.status === "done" ? "green" : t.status === "in_progress" ? "blue" : "gray"}`}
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
    </Layout>
  );
}
