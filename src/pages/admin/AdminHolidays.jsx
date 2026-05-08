// src/pages/admin/AdminHolidays.jsx
// ============================================================
// Admin page to define and manage company holidays.
// Holidays automatically reflect in attendance — employees
// marked as "Holiday" instead of "Absent" on those days.
// ============================================================

import React, { useState, useMemo } from "react";
import {
  useHolidays,
  createHoliday,
  updateHoliday,
  deleteHoliday,
} from "../../hooks/useFirestoreExtensions";
import { ADMIN_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";

const HOLIDAY_TYPES = [
  { value: "public", label: "Public Holiday", color: "green" },
  { value: "optional", label: "Optional Holiday", color: "blue" },
  { value: "restricted", label: "Restricted Holiday", color: "amber" },
];

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// ── Utility: today as YYYY-MM-DD ──────────────────────────
function getTodayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// ── Utility: get current year ─────────────────────────────
const CURRENT_YEAR = new Date().getFullYear();

export default function AdminHolidays() {
  const { data: holidays, loading } = useHolidays();

  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState({});
  const [error, setError] = useState("");

  // Filter state
  const [filterYear, setFilterYear] = useState(CURRENT_YEAR);
  const [filterMonth, setFilterMonth] = useState(0); // 0 = all months
  const [filterType, setFilterType] = useState("all");

  // Form state
  const emptyForm = { name: "", date: "", type: "public" };
  const [form, setForm] = useState(emptyForm);

  // Filtered list
  const filtered = useMemo(() => {
    return holidays.filter((h) => {
      const [y, m] = h.date.split("-").map(Number);
      if (y !== filterYear) return false;
      if (filterMonth && m !== filterMonth) return false;
      if (filterType !== "all" && h.type !== filterType) return false;
      return true;
    });
  }, [holidays, filterYear, filterMonth, filterType]);

  // Year options
  const yearOptions = useMemo(() => {
    const years = [];
    for (let y = CURRENT_YEAR + 1; y >= CURRENT_YEAR - 2; y--) years.push(y);
    return years;
  }, []);

  // Open add form
  function openAdd() {
    setEditItem(null);
    setForm(emptyForm);
    setError("");
    setShowForm(true);
  }

  // Open edit form
  function openEdit(holiday) {
    setEditItem(holiday);
    setForm({
      name: holiday.name,
      date: holiday.date,
      type: holiday.type || "public",
    });
    setError("");
    setShowForm(true);
  }

  // Submit
  async function handleSubmit() {
    if (!form.name.trim() || !form.date) {
      setError("Holiday name and date are required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (editItem) {
        await updateHoliday(editItem.id, {
          name: form.name.trim(),
          date: form.date,
          type: form.type,
        });
      } else {
        await createHoliday({
          name: form.name.trim(),
          date: form.date,
          type: form.type,
        });
      }
      setShowForm(false);
      setForm(emptyForm);
      setEditItem(null);
    } catch (err) {
      setError(err.message || "Failed to save holiday.");
    }
    setSaving(false);
  }

  // Delete
  async function handleDelete(id) {
    if (!window.confirm("Delete this holiday?")) return;
    setDeleting((d) => ({ ...d, [id]: true }));
    try {
      await deleteHoliday(id);
    } catch (err) {
      console.error("[AdminHolidays] delete:", err);
    }
    setDeleting((d) => ({ ...d, [id]: false }));
  }

  // Stats
  const totalThisYear = holidays.filter((h) =>
    h.date.startsWith(String(filterYear)),
  ).length;
  const publicCount = holidays.filter(
    (h) => h.date.startsWith(String(filterYear)) && h.type === "public",
  ).length;

  return (
    <Layout navItems={ADMIN_NAV} panelLabel="Admin Panel">
      <div className="page-header">
        <div>
          <h1 className="page-title">🎉 Holidays</h1>
          <p className="page-subtitle">
            Define company holidays — employees won't be marked absent on these
            days.
          </p>
        </div>
        <button className="btn-primary" onClick={openAdd}>
          + Add Holiday
        </button>
      </div>

      {/* KPI chips */}
      <div className="kpi-grid" style={{ marginBottom: "1.5rem" }}>
        <div className="kpi-card kpi-card--green">
          <div className="kpi-icon">📅</div>
          <div className="kpi-body">
            <span className="kpi-value">{totalThisYear}</span>
            <span className="kpi-label">Total {filterYear}</span>
          </div>
        </div>
        <div className="kpi-card kpi-card--blue">
          <div className="kpi-icon">🎉</div>
          <div className="kpi-body">
            <span className="kpi-value">{publicCount}</span>
            <span className="kpi-label">Public Holidays</span>
          </div>
        </div>
        <div className="kpi-card kpi-card--amber">
          <div className="kpi-icon">📋</div>
          <div className="kpi-body">
            <span className="kpi-value">{totalThisYear - publicCount}</span>
            <span className="kpi-label">Other Holidays</span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="table-filters" style={{ marginBottom: "1rem" }}>
        <select
          className="filter-select"
          value={filterYear}
          onChange={(e) => setFilterYear(Number(e.target.value))}
        >
          {yearOptions.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>

        <select
          className="filter-select"
          value={filterMonth}
          onChange={(e) => setFilterMonth(Number(e.target.value))}
        >
          <option value={0}>All Months</option>
          {MONTHS.map((m, i) => (
            <option key={m} value={i + 1}>
              {m}
            </option>
          ))}
        </select>

        <select
          className="filter-select"
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
        >
          <option value="all">All Types</option>
          {HOLIDAY_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      {/* Add / Edit Modal */}
      {showForm && (
        <div className="modal-overlay" onClick={() => setShowForm(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">
                {editItem ? "Edit Holiday" : "Add Holiday"}
              </h2>
              <button
                className="modal-close"
                onClick={() => setShowForm(false)}
              >
                ✕
              </button>
            </div>

            <div className="form-group">
              <label className="form-label">Holiday Name *</label>
              <input
                className="form-input"
                placeholder="e.g. Republic Day, Diwali…"
                value={form.name}
                onChange={(e) =>
                  setForm((f) => ({ ...f, name: e.target.value }))
                }
              />
            </div>

            <div className="form-group">
              <label className="form-label">Date *</label>
              <input
                type="date"
                className="form-input"
                value={form.date}
                onChange={(e) =>
                  setForm((f) => ({ ...f, date: e.target.value }))
                }
              />
            </div>

            <div className="form-group">
              <label className="form-label">Holiday Type</label>
              <select
                className="form-select"
                value={form.type}
                onChange={(e) =>
                  setForm((f) => ({ ...f, type: e.target.value }))
                }
              >
                {HOLIDAY_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              <p
                style={{
                  fontSize: "0.75rem",
                  color: "var(--text-muted)",
                  marginTop: "0.25rem",
                }}
              >
                Public: all employees off. Optional: employees may choose.
                Restricted: select employees.
              </p>
            </div>

            {error && <div className="form-error">{error}</div>}

            <div className="modal-actions">
              <button
                className="btn-secondary"
                onClick={() => setShowForm(false)}
              >
                Cancel
              </button>
              <button
                className="btn-primary"
                onClick={handleSubmit}
                disabled={saving}
              >
                {saving
                  ? "Saving…"
                  : editItem
                    ? "Update Holiday"
                    : "Add Holiday"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Table */}
      {loading ? (
        <div className="card-loading">Loading holidays…</div>
      ) : filtered.length === 0 ? (
        <div className="card-empty">
          No holidays found for the selected filters.
          <br />
          <button
            className="btn-primary"
            style={{ marginTop: "1rem" }}
            onClick={openAdd}
          >
            + Add First Holiday
          </button>
        </div>
      ) : (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Holiday Name</th>
                <th>Date</th>
                <th>Day</th>
                <th>Type</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((h, idx) => {
                const dt = new Date(h.date + "T12:00:00");
                const dayName = dt.toLocaleDateString("en-IN", {
                  weekday: "long",
                });
                const dateStr = dt.toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                });
                const typeInfo =
                  HOLIDAY_TYPES.find((t) => t.value === h.type) ||
                  HOLIDAY_TYPES[0];
                const isPast = h.date < getTodayStr();

                return (
                  <tr key={h.id} style={{ opacity: isPast ? 0.75 : 1 }}>
                    <td
                      style={{ color: "var(--text-muted)", fontSize: "0.8rem" }}
                    >
                      {idx + 1}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{h.name}</div>
                      {isPast && (
                        <div
                          style={{
                            fontSize: "0.7rem",
                            color: "var(--text-muted)",
                          }}
                        >
                          Past
                        </div>
                      )}
                    </td>
                    <td
                      style={{
                        fontFamily: "var(--font-mono)",
                        fontSize: "0.85rem",
                      }}
                    >
                      {dateStr}
                    </td>
                    <td style={{ color: "var(--text-secondary)" }}>
                      {dayName}
                    </td>
                    <td>
                      <span
                        className={`status-pill status-pill--${typeInfo.color}`}
                      >
                        {typeInfo.label}
                      </span>
                    </td>
                    <td>
                      <div className="action-btns">
                        <button
                          className="btn-secondary-sm"
                          onClick={() => openEdit(h)}
                        >
                          ✏ Edit
                        </button>
                        <button
                          className="btn-danger-sm"
                          onClick={() => handleDelete(h.id)}
                          disabled={deleting[h.id]}
                        >
                          {deleting[h.id] ? "…" : "🗑 Delete"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Upcoming holidays preview */}
      {!loading && filtered.length > 0 && (
        <div style={{ marginTop: "2rem" }}>
          <h3
            style={{
              fontSize: "0.9rem",
              fontWeight: 700,
              color: "var(--text-secondary)",
              marginBottom: "0.75rem",
              textTransform: "uppercase",
              letterSpacing: "0.05em",
            }}
          >
            Upcoming Holidays
          </h3>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
            {holidays
              .filter((h) => h.date >= getTodayStr())
              .slice(0, 6)
              .map((h) => {
                const dt = new Date(h.date + "T12:00:00");
                const typeInfo =
                  HOLIDAY_TYPES.find((t) => t.value === h.type) ||
                  HOLIDAY_TYPES[0];
                return (
                  <div
                    key={h.id}
                    style={{
                      background: "var(--surface)",
                      border: "1px solid var(--border)",
                      borderRadius: "var(--radius)",
                      padding: "0.75rem 1rem",
                      minWidth: "160px",
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: "0.9rem" }}>
                      {h.name}
                    </div>
                    <div
                      style={{
                        fontSize: "0.75rem",
                        color: "var(--text-muted)",
                        marginTop: "0.25rem",
                      }}
                    >
                      {dt.toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                      })}
                    </div>
                    <span
                      className={`status-pill status-pill--${typeInfo.color}`}
                      style={{ marginTop: "0.4rem", display: "inline-block" }}
                    >
                      {typeInfo.label}
                    </span>
                  </div>
                );
              })}
          </div>
        </div>
      )}
    </Layout>
  );
}
