// src/pages/TaskBoard.jsx
import React, { useState, useMemo } from "react";
import { useAuth } from "../context/AuthContext";
import {
  useAllTasks,
  useTeamTasks,
  useMyTasks,
  updateTaskStatus,
} from "../hooks/useFirestore";
import Layout from "../components/common/Layout";
import { ADMIN_NAV, LEAD_NAV, EMPLOYEE_NAV } from "../utils/navigation";

const COLUMNS = [
  {
    id: "pending",
    label: "Todo",
    icon: "📋",
    accent: "#6b7280",
    accentBg: "#f3f4f6",
    emptyMsg: "No tasks queued",
  },
  {
    id: "in_progress",
    label: "In Progress",
    icon: "🔄",
    accent: "#3b82f6",
    accentBg: "#eff6ff",
    emptyMsg: "Nothing in progress",
  },
  {
    id: "done",
    label: "Completed",
    icon: "✅",
    accent: "#10b981",
    accentBg: "#ecfdf5",
    emptyMsg: "No completed tasks",
  },
  {
    id: "blocked",
    label: "Blocked",
    icon: "🚫",
    accent: "#ef4444",
    accentBg: "#fef2f2",
    emptyMsg: "Nothing blocked",
  },
];

const PRIORITY_STYLE = {
  high:   { bg: "#fef2f2", border: "#ef4444", text: "#991b1b" },
  medium: { bg: "#fffbeb", border: "#f59e0b", text: "#92400e" },
  low:    { bg: "#ecfdf5", border: "#10b981", text: "#065f46" },
};

function getTodayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

export default function TaskBoard() {
  const { userProfile } = useAuth();
  const role = userProfile?.role;

  // All hooks called unconditionally (React rules)
  const { data: allTasks,  loading: aLoad } = useAllTasks();
  const { data: teamTasks, loading: tLoad } = useTeamTasks(userProfile?.uid);
  const { data: myTasks,   loading: mLoad } = useMyTasks(userProfile?.uid);

  const tasks   = role === "admin" ? allTasks   : role === "lead" ? teamTasks : myTasks;
  const loading = role === "admin" ? aLoad      : role === "lead" ? tLoad     : mLoad;
  const nav     = role === "admin" ? ADMIN_NAV  : role === "lead" ? LEAD_NAV  : EMPLOYEE_NAV;
  const panel   = role === "admin" ? "Admin Panel" : role === "lead" ? "Team Lead Panel" : "My Portal";

  // Drag state
  const [draggedId,  setDraggedId]  = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);
  const [updating,   setUpdating]   = useState({});

  // Group tasks by status (blocked is a valid status stored in Firestore)
  const grouped = useMemo(() => {
    const map = { pending: [], in_progress: [], done: [], blocked: [] };
    for (const t of tasks) {
      if (map[t.status]) map[t.status].push(t);
      else map.pending.push(t);
    }
    return map;
  }, [tasks]);

  // Summary counts
  const total    = tasks.length;
  const doneCount = grouped.done.length;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  function onDragStart(e, id) {
    setDraggedId(id);
    e.dataTransfer.effectAllowed = "move";
  }

  function onDragEnd() {
    setDraggedId(null);
    setDragOverCol(null);
  }

  function onDragOver(e, colId) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverCol !== colId) setDragOverCol(colId);
  }

  async function onDrop(e, newStatus) {
    e.preventDefault();
    const id = draggedId;
    setDraggedId(null);
    setDragOverCol(null);
    if (!id) return;
    const task = tasks.find(t => t.id === id);
    if (!task || task.status === newStatus) return;
    setUpdating(u => ({ ...u, [id]: true }));
    try {
      await updateTaskStatus(id, newStatus);
    } catch (err) {
      console.error("[TaskBoard] update failed:", err);
    }
    setUpdating(u => ({ ...u, [id]: false }));
  }

  return (
    <Layout navItems={nav} panelLabel={panel}>
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">📌 Task Board</h1>
          <p className="page-subtitle">
            Drag cards between columns to update status · {doneCount}/{total} done
          </p>
        </div>
        {/* Progress bar */}
        <div style={{ alignSelf: "center", minWidth: 180 }}>
          <div style={{ fontSize: "0.72rem", color: "var(--text-muted)", marginBottom: 4, textAlign: "right" }}>
            {pct}% complete
          </div>
          <div style={{ height: 8, background: "var(--border)", borderRadius: 99, overflow: "hidden" }}>
            <div style={{
              height: "100%",
              width: `${pct}%`,
              background: pct === 100 ? "var(--green)" : "var(--brand-accent)",
              borderRadius: 99,
              transition: "width 0.4s ease",
            }} />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="card-loading">Loading tasks…</div>
      ) : (
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, minmax(200px, 1fr))",
          gap: "1rem",
          alignItems: "flex-start",
          overflowX: "auto",
          paddingBottom: "0.5rem",
        }}>
          {COLUMNS.map(col => {
            const colTasks  = grouped[col.id] || [];
            const isOver    = dragOverCol === col.id;

            return (
              <div
                key={col.id}
                onDragOver={e => onDragOver(e, col.id)}
                onDrop={e => onDrop(e, col.id)}
                onDragLeave={() => dragOverCol === col.id && setDragOverCol(null)}
                style={{
                  background: isOver ? col.accentBg : "var(--bg-input)",
                  border: `2px dashed ${isOver ? col.accent : "var(--border)"}`,
                  borderRadius: "var(--radius-lg)",
                  padding: "0.875rem",
                  minHeight: 320,
                  transition: "border-color 0.15s, background 0.15s",
                }}
              >
                {/* Column header */}
                <div style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: "0.875rem",
                  paddingBottom: "0.625rem",
                  borderBottom: `2px solid ${col.accent}30`,
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                    <span style={{ fontSize: 16 }}>{col.icon}</span>
                    <span style={{
                      fontWeight: 700,
                      fontSize: "0.875rem",
                      color: "var(--text-primary)",
                    }}>
                      {col.label}
                    </span>
                  </div>
                  <span style={{
                    background: col.accent + "20",
                    color: col.accent,
                    fontWeight: 700,
                    fontSize: "0.7rem",
                    padding: "0.15rem 0.5rem",
                    borderRadius: 99,
                    border: `1px solid ${col.accent}40`,
                    minWidth: 22,
                    textAlign: "center",
                  }}>
                    {colTasks.length}
                  </span>
                </div>

                {/* Cards */}
                <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                  {colTasks.length === 0 ? (
                    <div style={{
                      textAlign: "center",
                      padding: "2.5rem 1rem",
                      color: "var(--text-muted)",
                      fontSize: "0.78rem",
                      fontStyle: "italic",
                      border: "1px dashed var(--border)",
                      borderRadius: "var(--radius)",
                    }}>
                      {col.emptyMsg}
                    </div>
                  ) : (
                    colTasks.map(task => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        isDragging={draggedId === task.id}
                        isUpdating={!!updating[task.id]}
                        onDragStart={onDragStart}
                        onDragEnd={onDragEnd}
                        columns={COLUMNS}
                        onQuickMove={async (id, status) => {
                          setUpdating(u => ({ ...u, [id]: true }));
                          try { await updateTaskStatus(id, status); }
                          catch {}
                          setUpdating(u => ({ ...u, [id]: false }));
                        }}
                      />
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p style={{ marginTop: "0.75rem", fontSize: "0.72rem", color: "var(--text-muted)", textAlign: "center" }}>
        💡 Drag cards between columns · or use the ··· menu on each card to move quickly
      </p>
    </Layout>
  );
}

// ── Task card sub-component ──────────────────────────────
function TaskCard({ task, isDragging, isUpdating, onDragStart, onDragEnd, columns, onQuickMove }) {
  const [showMenu, setShowMenu] = useState(false);

  const deadline    = task.deadline?.toDate?.();
  const today       = new Date(); today.setHours(0,0,0,0);
  const isOverdue   = deadline && deadline < today && task.status !== "done";
  const pStyle      = PRIORITY_STYLE[task.priority] || PRIORITY_STYLE.medium;

  return (
    <div
      draggable={!isUpdating}
      onDragStart={e => onDragStart(e, task.id)}
      onDragEnd={onDragEnd}
      style={{
        background: "var(--bg-card)",
        border: `1px solid ${pStyle.border}60`,
        borderLeft: `3px solid ${pStyle.border}`,
        borderRadius: "var(--radius)",
        padding: "0.75rem",
        cursor: isUpdating ? "not-allowed" : "grab",
        opacity: isDragging ? 0.45 : isUpdating ? 0.7 : 1,
        boxShadow: isDragging ? "var(--shadow-lg)" : "var(--shadow-sm)",
        transition: "opacity 0.15s, box-shadow 0.15s",
        userSelect: "none",
        position: "relative",
      }}
    >
      {/* Top row: title + menu */}
      <div style={{ display: "flex", alignItems: "flex-start", gap: "0.375rem", marginBottom: "0.375rem" }}>
        <span style={{ fontWeight: 700, fontSize: "0.85rem", flex: 1, lineHeight: 1.35, color: "var(--text-primary)" }}>
          {task.title}
        </span>
        <div style={{ position: "relative", flexShrink: 0 }}>
          <button
            title="Move to…"
            onClick={e => { e.stopPropagation(); setShowMenu(m => !m); }}
            style={{
              background: "none", border: "none",
              cursor: "pointer", fontSize: "1rem",
              color: "var(--text-muted)", padding: "0 2px",
              lineHeight: 1,
            }}
          >
            ···
          </button>
          {showMenu && (
            <div
              style={{
                position: "absolute", right: 0, top: "120%",
                background: "var(--bg-card)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-sm)",
                boxShadow: "var(--shadow-lg)",
                zIndex: 50,
                minWidth: 140,
                overflow: "hidden",
              }}
            >
              <div style={{ fontSize: "0.68rem", fontWeight: 700, color: "var(--text-muted)", padding: "0.4rem 0.65rem 0.25rem", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Move to
              </div>
              {columns.filter(c => c.id !== task.status).map(c => (
                <button
                  key={c.id}
                  onClick={async e => {
                    e.stopPropagation();
                    setShowMenu(false);
                    await onQuickMove(task.id, c.id);
                  }}
                  style={{
                    display: "flex", alignItems: "center", gap: "0.4rem",
                    width: "100%", padding: "0.45rem 0.65rem",
                    background: "none", border: "none",
                    cursor: "pointer", fontSize: "0.8rem",
                    color: "var(--text-primary)", textAlign: "left",
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = "var(--bg-input)"}
                  onMouseLeave={e => e.currentTarget.style.background = "none"}
                >
                  <span style={{ fontSize: 14 }}>{c.icon}</span> {c.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Description preview */}
      {task.description && (
        <p style={{
          fontSize: "0.73rem",
          color: "var(--text-secondary)",
          marginBottom: "0.4rem",
          lineHeight: 1.4,
          overflow: "hidden",
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
        }}>
          {task.description}
        </p>
      )}

      {/* Meta row */}
      <div style={{ display: "flex", flexDirection: "column", gap: "0.2rem", marginBottom: "0.5rem" }}>
        {task.assignedToName && (
          <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
            👤 {task.assignedToName}
          </div>
        )}
        {deadline && (
          <div style={{
            fontSize: "0.7rem",
            color: isOverdue ? "var(--red)" : "var(--text-muted)",
            fontWeight: isOverdue ? 700 : 400,
          }}>
            📅 {deadline.toLocaleDateString("en-IN")}
            {isOverdue && " · ⚠️ Overdue"}
          </div>
        )}
      </div>

      {/* Footer: priority + updating indicator */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{
          fontSize: "0.65rem", fontWeight: 700,
          background: pStyle.bg, color: pStyle.text,
          padding: "0.15rem 0.5rem", borderRadius: 99,
          border: `1px solid ${pStyle.border}40`,
          textTransform: "capitalize",
        }}>
          {task.priority}
        </span>
        {isUpdating && (
          <span style={{ fontSize: "0.65rem", color: "var(--text-muted)", fontStyle: "italic" }}>
            updating…
          </span>
        )}
      </div>

      {/* Click outside to close menu */}
      {showMenu && (
        <div
          onClick={() => setShowMenu(false)}
          style={{ position: "fixed", inset: 0, zIndex: 49 }}
        />
      )}
    </div>
  );
}