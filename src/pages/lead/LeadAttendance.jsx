// src/pages/lead/LeadAttendance.jsx
// LeadAttendance now includes Team Lead's own attendance controls
// with check-in/check-out and breaks, plus team attendance view.
// Enhanced: Supports filtering via URL params for dashboard navigation.

import React, { useState, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import {
  useTeamMembers,
  useAllTodayAttendance,
  useTeamLeaveRequests,
  useAnnouncements,
  useAllUsers,
  reviewLeaveRequest,
  postAnnouncement,
  formatTime,
  formatDate,
  useTodayAttendance,
  checkIn,
  checkOut,
  startBreak,
  endBreak,
  useIsEmployeeOnLeave,
  useTodayHoliday,
} from "../../hooks/useFirestore";
import { useEmployeeShift } from "../../hooks/useFirestoreExtensions";
import {
  doc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  increment,
} from "firebase/firestore";
import {
  ref as storageRef,
  uploadBytes,
  getDownloadURL,
} from "firebase/storage";
import { db, storage } from "../../firebase/config";
import { LEAD_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";

// ── Shared attachment helpers (same as AdminAnnouncements) ──
const ACCEPT = "image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt";
const MAX_MB = 10;

function fileIcon(name = "") {
  if (/\.(jpg|jpeg|png|gif|webp|svg)$/i.test(name)) return "🖼️";
  if (/\.pdf$/i.test(name)) return "📄";
  if (/\.(doc|docx)$/i.test(name)) return "📝";
  if (/\.(xls|xlsx)$/i.test(name)) return "📊";
  if (/\.(ppt|pptx)$/i.test(name)) return "📑";
  return "📎";
}

async function uploadAttachment(file, announcementId) {
  const path = `announcements/${announcementId}/${Date.now()}_${file.name}`;
  const sRef = storageRef(storage, path);
  await uploadBytes(sRef, file);
  const url = await getDownloadURL(sRef);
  return { name: file.name, url, type: file.type };
}

const priorityIcon = { high: "🔴", medium: "🟡", low: "🟢" };
const emptyForm = { title: "", message: "", priority: "medium" };

// ──────────────────────────────────────────────────────────────
// LeadAttendance (ENHANCED: Team Lead's own attendance + team view)
// ──────────────────────────────────────────────────────────────
export function LeadAttendance() {
  const { userProfile } = useAuth();
  const [searchParams] = useSearchParams();
  const uid = userProfile?.uid;

  // Get filter from URL params
  const filter = searchParams.get("filter");

  // Team attendance data
  const { data: members } = useTeamMembers(userProfile?.uid);
  const { data: allAtt, loading } = useAllTodayAttendance();

  // Lead's own attendance data
  const { data: todayAtt, loading: attLoad } = useTodayAttendance(uid);
  const { data: shiftAssignment, loading: saLoad } = useEmployeeShift(uid);

  // Local state for attendance controls
  const [mode, setMode] = useState("office");
  const [liveTime, setLiveTime] = useState("");
  const [checking, setChecking] = useState(false);
  const [attErr, setAttErr] = useState("");
  const [breakStarting, setBreakStarting] = useState("");
  const [breakElapsed, setBreakElapsed] = useState(0);
  const { data: isOnLeave } = useIsEmployeeOnLeave(uid);
  const { data: isHoliday } = useTodayHoliday();

  // Live clock + break timer
  useEffect(() => {
    const interval = setInterval(() => {
      setLiveTime(new Date().toLocaleTimeString("en-IN", { hour12: false }));
      setBreakElapsed((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Reset break elapsed when active break changes
  const activeBreak = todayAtt?.breaks?.find((b) => !b.endTime);
  useEffect(() => {
    if (activeBreak?.startTime) {
      const start = activeBreak.startTime.toDate
        ? activeBreak.startTime.toDate()
        : new Date(activeBreak.startTime);
      setBreakElapsed(Math.floor((Date.now() - start.getTime()) / 1000));
    } else {
      setBreakElapsed(0);
    }
  }, [activeBreak?.startTime]);

  // Get shift info
  const shiftDoc = shiftAssignment?.shiftId
    ? { startTime: "09:00", endTime: "18:00" }
    : null; // Simplified
  const shiftStartTime = shiftDoc?.startTime || "09:00";

  // Live hours worked
  const liveHours =
    todayAtt?.checkIn && !todayAtt?.checkOut
      ? (Date.now() -
          (todayAtt.checkIn.toDate
            ? todayAtt.checkIn.toDate()
            : new Date(todayAtt.checkIn)
          ).getTime()) /
        3_600_000
      : todayAtt?.hoursWorked || 0;

  // Handlers
  async function handleCheckIn() {
    setAttErr("");
    if (isOnLeave) {
      setAttErr("Cannot check in: You are on approved leave today.");
      return;
    }
    if (isHoliday) {
      setAttErr("Cannot check in: Today is a declared holiday.");
      return;
    }
    setChecking(true);
    try {
      await checkIn(userProfile, mode, shiftStartTime);
    } catch (err) {
      setAttErr(err.message);
    }
    setChecking(false);
  }

  async function handleCheckOut() {
    setAttErr("");
    if (isOnLeave) {
      setAttErr("Cannot check out: You are on approved leave today.");
      return;
    }
    if (isHoliday) {
      setAttErr("Cannot check out: Today is a declared holiday.");
      return;
    }
    setChecking(true);
    try {
      await checkOut(todayAtt.id, todayAtt.checkIn);
    } catch (err) {
      setAttErr(err.message);
    }
    setChecking(false);
  }

  async function handleStartBreak(breakType) {
    setAttErr("");
    setBreakStarting(breakType);
    try {
      await startBreak(todayAtt.id, breakType);
    } catch (err) {
      setAttErr(err.message);
    }
    setBreakStarting("");
  }

  async function handleEndBreak() {
    setAttErr("");
    try {
      await endBreak(todayAtt.id);
    } catch (err) {
      setAttErr(err.message);
    }
  }

  // Team attendance processing (existing logic)
  const memberIds = new Set(members.map((m) => m.uid));
  const teamAtt = allAtt.filter(
    (a) => memberIds.has(a.userId) && a.userId !== uid,
  );
  const presentIds = new Set(teamAtt.map((a) => a.userId));

  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const rows = [
    ...teamAtt,
    ...members
      .filter((m) => !presentIds.has(m.uid))
      .map((m) => ({
        userId: m.uid,
        displayName: m.displayName,
        department: m.department,
        employeeId: m.employeeId,
        status: "absent",
        checkIn: null,
        checkOut: null,
        hoursWorked: 0,
        mode: "—",
        isLate: false,
      })),
  ];

  // Apply filtering based on URL param
  const filteredRows = rows.filter((row) => {
    if (!filter) return true;

    switch (filter) {
      case "present":
        return (
          row.status === "present" &&
          !(row.breaks || []).find((b) => !b.endTime)
        );
      case "absent":
        return row.status === "absent";
      case "onleave":
        return false; // Would need leave data integration
      default:
        return true;
    }
  });

  return (
    <Layout navItems={LEAD_NAV} panelLabel="Team Lead Panel">
      <div className="page-header">
        <h1 className="page-title">My Attendance & Team Attendance</h1>
        <p className="page-subtitle">{today}</p>
      </div>

      {/* Lead's Own Attendance Controls */}
      <div className="form-card" style={{ marginBottom: "1.5rem" }}>
        <h3 className="form-card-title">My Attendance Today</h3>

        {/* Status Display */}
        <div className="attendance-status-row">
          <div className="status-display">
            <div className="live-time">{liveTime}</div>
            <div className="attendance-info">
              {todayAtt ? (
                <>
                  <div className="check-times">
                    <span>Check-in: {formatTime(todayAtt.checkIn)}</span>
                    {todayAtt.checkOut && (
                      <span>Check-out: {formatTime(todayAtt.checkOut)}</span>
                    )}
                  </div>
                  <div className="hours-worked">
                    Hours: {liveHours.toFixed(2)}h
                  </div>
                  {activeBreak && (
                    <div className="break-timer">
                      On{" "}
                      {activeBreak.breakType === "lunch"
                        ? "Lunch"
                        : activeBreak.breakType === "tea1"
                          ? "Tea 1"
                          : "Tea 2"}
                      : {Math.floor(breakElapsed / 60)}m
                    </div>
                  )}
                </>
              ) : (
                <div className="no-attendance">Not checked in yet</div>
              )}
            </div>
          </div>
        </div>

        {/* Error Message */}
        {attErr && <div className="form-error">{attErr}</div>}

        {/* Control Buttons */}
        <div className="attendance-buttons-row">
          {/* Check-in */}
          {!todayAtt && (
            <div className="checkin-section">
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value)}
                className="mode-select"
              >
                <option value="office">Office</option>
                <option value="remote">Remote</option>
              </select>
              <button
                onClick={handleCheckIn}
                disabled={checking || isOnLeave || isHoliday}
                className="btn-checkin"
              >
                {checking ? "Checking in..." : "Check In"}
              </button>
            </div>
          )}

          {/* Check-out */}
          {todayAtt && !todayAtt.checkOut && (
            <button
              onClick={handleCheckOut}
              disabled={checking || isOnLeave || isHoliday}
              className="btn-checkout"
            >
              {checking ? "Checking out..." : "Check Out"}
            </button>
          )}

          {/* Break Buttons - Only show after check-in */}
          {todayAtt && !todayAtt.checkOut && !activeBreak && (
            <div className="break-buttons">
              <button
                onClick={() => handleStartBreak("tea1")}
                disabled={breakStarting === "tea1" || isOnLeave || isHoliday}
                className="btn-break"
              >
                {breakStarting === "tea1" ? "Starting..." : "Tea Break 1"}
              </button>
              <button
                onClick={() => handleStartBreak("tea2")}
                disabled={breakStarting === "tea2" || isOnLeave || isHoliday}
                className="btn-break"
              >
                {breakStarting === "tea2" ? "Starting..." : "Tea Break 2"}
              </button>
              <button
                onClick={() => handleStartBreak("lunch")}
                disabled={breakStarting === "lunch" || isOnLeave || isHoliday}
                className="btn-break"
              >
                {breakStarting === "lunch" ? "Starting..." : "Lunch Break"}
              </button>
            </div>
          )}

          {/* End Break Button */}
          {activeBreak && (
            <button onClick={handleEndBreak} className="btn-end-break">
              End{" "}
              {activeBreak.breakType === "lunch"
                ? "Lunch"
                : activeBreak.breakType === "tea1"
                  ? "Tea 1"
                  : "Tea 2"}
            </button>
          )}
        </div>
      </div>

      {/* Team Attendance Summary */}
      <div className="attendance-summary-row">
        <div className="summary-chip summary-chip--green">
          <span className="summary-chip-count">
            {
              teamAtt.filter(
                (a) =>
                  a.status === "present" &&
                  !(a.breaks || []).find((b) => !b.endTime),
              ).length
            }
          </span>
          <span className="summary-chip-label">Working</span>
        </div>
        <div className="summary-chip summary-chip--amber">
          <span className="summary-chip-count">
            {
              teamAtt.filter((a) => (a.breaks || []).find((b) => !b.endTime))
                .length
            }
          </span>
          <span className="summary-chip-label">On Break</span>
        </div>
        <div className="summary-chip summary-chip--red">
          <span className="summary-chip-count">
            {members.length - presentIds.size}
          </span>
          <span className="summary-chip-label">Absent</span>
        </div>
        <div className="summary-chip summary-chip--blue">
          <span className="summary-chip-count">
            {teamAtt.filter((a) => a.mode === "remote").length}
          </span>
          <span className="summary-chip-label">Remote</span>
        </div>
      </div>

      {loading ? (
        <div className="card-loading">Loading…</div>
      ) : (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Status</th>
                <th>Check-In</th>
                <th>Check-Out</th>
                <th>Hours</th>
                <th>Mode</th>
                <th>Breaks</th>
                <th>Late?</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((r, i) => {
                const activeBreak = (r.breaks || []).find((b) => !b.endTime);
                const statusLabel = activeBreak
                  ? activeBreak.breakType === "lunch"
                    ? "On Lunch"
                    : activeBreak.breakType === "tea1"
                      ? "On Tea 1"
                      : "On Tea 2"
                  : r.status === "present"
                    ? "Working"
                    : r.status === "checked-out"
                      ? "Completed"
                      : r.status;
                const statusColor = activeBreak
                  ? "amber"
                  : r.status === "present"
                    ? "green"
                    : r.status === "absent"
                      ? "red"
                      : r.status === "checked-out"
                        ? "blue"
                        : "gray";
                return (
                  <tr key={r.userId + i}>
                    <td>
                      <div className="table-user-cell">
                        <div className="table-avatar">
                          {r.displayName?.slice(0, 2).toUpperCase()}
                        </div>
                        {r.displayName}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`status-pill status-pill--${statusColor}`}
                      >
                        {statusLabel}
                      </span>
                    </td>
                    <td>{formatTime(r.checkIn)}</td>
                    <td>{formatTime(r.checkOut)}</td>
                    <td>{r.hoursWorked > 0 ? `${r.hoursWorked}h` : "—"}</td>
                    <td style={{ textTransform: "capitalize" }}>{r.mode}</td>
                    <td>
                      {(r.breaks || []).length === 0 ? (
                        "—"
                      ) : (
                        <div style={{ fontSize: "0.75rem", lineHeight: 1.6 }}>
                          {(r.breaks || []).map((b, bi) => (
                            <div key={bi} style={{ whiteSpace: "nowrap" }}>
                              <span style={{ fontWeight: 600 }}>
                                {b.breakType === "tea1"
                                  ? "Tea1"
                                  : b.breakType === "tea2"
                                    ? "Tea2"
                                    : "Lunch"}
                              </span>{" "}
                              {formatTime(b.startTime)}
                              {b.endTime ? (
                                <span style={{ color: "#6c757d" }}>
                                  {" → "}
                                  {formatTime(b.endTime)}{" "}
                                  <span
                                    style={{
                                      color:
                                        b.duration >
                                        (b.breakType === "lunch" ? 45 : 30)
                                          ? "#e74c3c"
                                          : "#2ecc71",
                                    }}
                                  >
                                    ({b.duration}m)
                                  </span>
                                </span>
                              ) : (
                                <span
                                  style={{ color: "#f39c12", fontWeight: 700 }}
                                >
                                  {" "}
                                  (Active)
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                    <td>
                      {r.isLate ? (
                        <span className="status-pill status-pill--red">
                          +{r.lateByMinutes}m
                        </span>
                      ) : r.checkIn ? (
                        <span className="status-pill status-pill--green">
                          On time
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Layout>
  );
}

// ──────────────────────────────────────────────────────────────
// LeadLeave (UNCHANGED)
// ──────────────────────────────────────────────────────────────
export function LeadLeave() {
  const { userProfile } = useAuth();
  const { data: requests, loading } = useTeamLeaveRequests(userProfile?.uid);
  const [processing, setProcessing] = useState({});

  async function handleReview(request, action) {
    setProcessing((p) => ({ ...p, [request.id]: true }));
    try {
      await reviewLeaveRequest(request.id, action, userProfile.uid);
      if (action === "approved") {
        await updateDoc(doc(db, "users", request.userId), {
          [`leaveBalance.${request.leaveType}`]: increment(-request.totalDays),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.error(err);
    }
    setProcessing((p) => ({ ...p, [request.id]: false }));
  }

  return (
    <Layout navItems={LEAD_NAV} panelLabel="Team Lead Panel">
      <div className="page-header">
        <h1 className="page-title">Leave Requests</h1>
        <p className="page-subtitle">Pending from your team</p>
      </div>

      {loading ? (
        <div className="card-loading">Loading…</div>
      ) : requests.length === 0 ? (
        <div className="card-empty">No pending leave requests.</div>
      ) : (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Type</th>
                <th>From</th>
                <th>To</th>
                <th>Days</th>
                <th>Reason</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div className="table-user-cell">
                      <div className="table-avatar">
                        {r.displayName?.slice(0, 2).toUpperCase()}
                      </div>
                      {r.displayName}
                    </div>
                  </td>
                  <td style={{ textTransform: "capitalize" }}>{r.leaveType}</td>
                  <td>{r.fromDate}</td>
                  <td>{r.toDate}</td>
                  <td>{r.totalDays}</td>
                  <td
                    style={{
                      maxWidth: "180px",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {r.reason}
                  </td>
                  <td>
                    <div className="action-btns">
                      <button
                        className="btn-success-sm"
                        onClick={() => handleReview(r, "approved")}
                        disabled={processing[r.id]}
                      >
                        ✓ Approve
                      </button>
                      <button
                        className="btn-danger-sm"
                        onClick={() => handleReview(r, "rejected")}
                        disabled={processing[r.id]}
                      >
                        ✗ Reject
                      </button>
                    </div>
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

// ──────────────────────────────────────────────────────────────
// LeadAnnouncements — UPDATED with attachments, edit, delete, read tracking
// ──────────────────────────────────────────────────────────────
export function LeadAnnouncements() {
  const { userProfile } = useAuth();
  const { data: announcements, loading } = useAnnouncements("all");
  const { data: users } = useAllUsers();

  const [form, setForm] = useState(emptyForm);
  const [files, setFiles] = useState([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const fileRef = useRef();

  const [editItem, setEditItem] = useState(null);
  const [editForm, setEditForm] = useState(emptyForm);
  const [editSaving, setEditSaving] = useState(false);
  const [editMsg, setEditMsg] = useState("");

  const [deleting, setDeleting] = useState({});
  const [expandedId, setExpandedId] = useState(null);

  function handleFileChange(e) {
    const picked = Array.from(e.target.files || []).filter((f) => {
      if (f.size > MAX_MB * 1024 * 1024) {
        alert(`${f.name} exceeds ${MAX_MB} MB.`);
        return false;
      }
      return true;
    });
    setFiles((prev) => [...prev, ...picked]);
    e.target.value = "";
  }

  async function handlePost(e) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    try {
      const ref = await postAnnouncement({
        ...form,
        audience: "all",
        postedBy: userProfile.uid,
        postedByName: userProfile.displayName,
        teamId: userProfile.uid,
        attachments: [],
      });
      if (files.length > 0) {
        const attachments = await Promise.all(
          files.map((f) => uploadAttachment(f, ref.id)),
        );
        await updateDoc(doc(db, "announcements", ref.id), { attachments });
      }
      setMsg("✅ Posted!");
      setForm(emptyForm);
      setFiles([]);
    } catch (err) {
      setMsg("❌ " + err.message);
    }
    setSaving(false);
  }

  function openEdit(a) {
    setEditItem(a);
    setEditForm({ title: a.title, message: a.message, priority: a.priority });
    setEditMsg("");
  }

  async function handleEditSave() {
    setEditSaving(true);
    try {
      await updateDoc(doc(db, "announcements", editItem.id), {
        ...editForm,
        updatedAt: serverTimestamp(),
      });
      setEditMsg("✅ Updated!");
      setTimeout(() => {
        setEditItem(null);
        setEditMsg("");
      }, 900);
    } catch (err) {
      setEditMsg("❌ " + err.message);
    }
    setEditSaving(false);
  }

  async function handleDelete(id) {
    if (!window.confirm("Delete this announcement?")) return;
    setDeleting((d) => ({ ...d, [id]: true }));
    try {
      await deleteDoc(doc(db, "announcements", id));
    } catch (err) {
      console.error(err);
    }
    setDeleting((d) => ({ ...d, [id]: false }));
  }

  function getReadStatus(a) {
    const readSet = new Set(a.readBy || []);
    const relevant = users.filter((u) => u.role !== "admin");
    return {
      read: relevant.filter((u) => readSet.has(u.uid)),
      unread: relevant.filter((u) => !readSet.has(u.uid)),
    };
  }

  return (
    <Layout navItems={LEAD_NAV} panelLabel="Team Lead Panel">
      <div className="page-header">
        <h1 className="page-title">Announcements</h1>
      </div>

      <div className="two-col-layout">
        {/* Create form */}
        <div className="form-card">
          <h3 className="form-card-title">Post Team Announcement</h3>
          {msg && (
            <div
              className={msg.startsWith("✅") ? "form-success" : "form-error"}
            >
              {msg}
            </div>
          )}
          <form onSubmit={handlePost}>
            <div className="form-group">
              <label>Title *</label>
              <input
                value={form.title}
                onChange={(e) =>
                  setForm((p) => ({ ...p, title: e.target.value }))
                }
                required
                placeholder="Announcement title"
              />
            </div>
            <div className="form-group">
              <label>Message *</label>
              <textarea
                value={form.message}
                onChange={(e) =>
                  setForm((p) => ({ ...p, message: e.target.value }))
                }
                required
                rows={4}
              />
            </div>
            <div className="form-group">
              <label>Priority</label>
              <select
                value={form.priority}
                onChange={(e) =>
                  setForm((p) => ({ ...p, priority: e.target.value }))
                }
              >
                <option value="high">🔴 High</option>
                <option value="medium">🟡 Medium</option>
                <option value="low">🟢 Low</option>
              </select>
            </div>
            {/* Attachments */}
            <div className="form-group">
              <label>Attachments (images / docs, max {MAX_MB} MB each)</label>
              <div
                className="attachment-drop-zone"
                onClick={() => fileRef.current?.click()}
              >
                <span>📎 Click to attach files</span>
                <input
                  ref={fileRef}
                  type="file"
                  multiple
                  accept={ACCEPT}
                  style={{ display: "none" }}
                  onChange={handleFileChange}
                />
              </div>
              {files.length > 0 && (
                <div className="attachment-preview-list">
                  {files.map((f, i) => (
                    <div key={i} className="attachment-chip">
                      <span>{fileIcon(f.name)}</span>
                      <span className="attachment-chip-name">{f.name}</span>
                      <button
                        type="button"
                        className="attachment-chip-remove"
                        onClick={() =>
                          setFiles((p) => p.filter((_, j) => j !== i))
                        }
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Posting…" : "Post Announcement"}
            </button>
          </form>
        </div>

        {/* List */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3 className="card-title">All Announcements</h3>
          </div>
          {loading ? (
            <div className="card-loading">Loading…</div>
          ) : announcements.length === 0 ? (
            <div className="card-empty">No announcements.</div>
          ) : (
            <div className="announcements-full-list">
              {announcements.map((a) => {
                const { read, unread } = getReadStatus(a);
                const isExpanded = expandedId === a.id;
                const isOwnPost = a.postedBy === userProfile?.uid;
                return (
                  <div
                    key={a.id}
                    className={`announcement-card priority-${a.priority}`}
                  >
                    <div className="announcement-card-header">
                      <span>
                        {priorityIcon[a.priority]} {a.title}
                      </span>
                      <div
                        style={{
                          display: "flex",
                          gap: "0.4rem",
                          alignItems: "center",
                        }}
                      >
                        {isOwnPost && (
                          <>
                            <button
                              className="ann-icon-btn"
                              onClick={() => openEdit(a)}
                              title="Edit"
                            >
                              ✏️
                            </button>
                            <button
                              className="ann-icon-btn ann-icon-btn--danger"
                              onClick={() => handleDelete(a.id)}
                              disabled={deleting[a.id]}
                              title="Delete"
                            >
                              {deleting[a.id] ? "…" : "🗑️"}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    <p className="announcement-card-msg">{a.message}</p>

                    {(a.attachments || []).length > 0 && (
                      <div className="attachment-list">
                        {a.attachments.map((att, i) =>
                          att.type?.startsWith("image/") ? (
                            <a
                              key={i}
                              href={att.url}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <img
                                src={att.url}
                                alt={att.name}
                                className="attachment-thumb"
                              />
                            </a>
                          ) : (
                            <a
                              key={i}
                              href={att.url}
                              target="_blank"
                              rel="noreferrer"
                              className="attachment-doc-chip"
                            >
                              {fileIcon(att.name)} {att.name}
                            </a>
                          ),
                        )}
                      </div>
                    )}

                    <div className="announcement-card-meta">
                      <span>By {a.postedByName}</span>
                      <span>{formatDate(a.createdAt)}</span>
                    </div>

                    <button
                      className="ann-read-toggle"
                      onClick={() => setExpandedId(isExpanded ? null : a.id)}
                    >
                      👁️ {read.length} seen · 🚫 {unread.length} unseen
                      <span style={{ marginLeft: "0.3rem" }}>
                        {isExpanded ? "▲" : "▼"}
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="ann-read-panel">
                        <div className="ann-read-section">
                          <div className="ann-read-section-title">
                            👁️ Seen ({read.length})
                          </div>
                          {read.length === 0 ? (
                            <div className="ann-read-empty">
                              No one has seen this yet.
                            </div>
                          ) : (
                            read.map((u) => (
                              <div
                                key={u.uid}
                                className="ann-read-row ann-read-row--seen"
                              >
                                <span className="ann-read-avatar">
                                  {u.displayName?.slice(0, 2).toUpperCase()}
                                </span>
                                <span className="ann-read-name">
                                  {u.displayName}
                                </span>
                                <span className="ann-eye-icon">👁️</span>
                              </div>
                            ))
                          )}
                        </div>
                        <div
                          className="ann-read-section"
                          style={{ marginTop: "0.75rem" }}
                        >
                          <div className="ann-read-section-title">
                            🚫 Not seen ({unread.length})
                          </div>
                          {unread.length === 0 ? (
                            <div className="ann-read-empty">
                              Everyone has seen this.
                            </div>
                          ) : (
                            unread.map((u) => (
                              <div
                                key={u.uid}
                                className="ann-read-row ann-read-row--unseen"
                              >
                                <span className="ann-read-avatar">
                                  {u.displayName?.slice(0, 2).toUpperCase()}
                                </span>
                                <span className="ann-read-name">
                                  {u.displayName}
                                </span>
                                <span className="ann-eye-icon">🚫</span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Edit Modal */}
      {editItem && (
        <div className="modal-overlay" onClick={() => setEditItem(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">Edit Announcement</h2>
              <button className="modal-close" onClick={() => setEditItem(null)}>
                ✕
              </button>
            </div>
            {editMsg && (
              <div
                className={
                  editMsg.startsWith("✅") ? "form-success" : "form-error"
                }
              >
                {editMsg}
              </div>
            )}
            <div className="form-group">
              <label className="form-label">Title *</label>
              <input
                className="form-input"
                value={editForm.title}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, title: e.target.value }))
                }
              />
            </div>
            <div className="form-group">
              <label className="form-label">Message *</label>
              <textarea
                className="form-input"
                rows={4}
                value={editForm.message}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, message: e.target.value }))
                }
              />
            </div>
            <div className="form-group">
              <label className="form-label">Priority</label>
              <select
                className="form-select"
                value={editForm.priority}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, priority: e.target.value }))
                }
              >
                <option value="high">🔴 High</option>
                <option value="medium">🟡 Medium</option>
                <option value="low">🟢 Low</option>
              </select>
            </div>
            <div className="modal-actions">
              <button
                className="btn-secondary"
                onClick={() => setEditItem(null)}
              >
                Cancel
              </button>
              <button
                className="btn-primary"
                onClick={handleEditSave}
                disabled={editSaving}
              >
                {editSaving ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
