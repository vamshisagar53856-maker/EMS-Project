// src/pages/lead/LeadMeetings.jsx
// Same features as AdminMeetings:
//   - Recurrence: Once / Mon–Fri / Mon–Sat / Custom days
//   - Past date guard
//   - Meet link expires after meeting time

import React, { useState, useMemo } from "react";
import { useAuth } from "../../context/AuthContext";
import {
  calculateEndTime,
  useDepartments,
} from "../../hooks/useFirestore";
import {
  collection,
  addDoc,
  serverTimestamp,
  writeBatch,
  doc,
} from "firebase/firestore";
import { db } from "../../firebase/config";
import { LEAD_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";
import { useMeeting } from "../../context/MeetingContext";
import {
  getTodayStr,
  getTodaysMeetings,
  getMeetingState,
  isEmployeeVisible,
  add30Minutes,
  getDurationMins,
  formatTimeStr,
} from "../../utils/meetings";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function getAllowedDays(type, custom) {
  if (type === "mon-fri") return [1, 2, 3, 4, 5];
  if (type === "mon-sat") return [1, 2, 3, 4, 5, 6];
  if (type === "custom") return custom;
  return [];
}

function getDatesBetween(startStr, endStr, allowedDays) {
  const dates = [];
  const cursor = new Date(startStr + "T00:00:00");
  const end = new Date(endStr + "T00:00:00");
  const allowed = new Set(allowedDays);
  while (cursor <= end) {
    if (allowed.has(cursor.getDay())) {
      dates.push(
        `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`,
      );
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

export default function LeadMeetings() {
  const { userProfile } = useAuth();
  const { allTodayMeetings, todayMeetingsLoading, joinMeeting, leaveMeeting } = useMeeting();
  const today = getTodayStr();

  const { departments } = useDepartments();
  const activeDepts = departments && departments.length > 0
    ? departments.filter((d) => d.active).map((d) => d.name)
    : ["Engineering", "Design", "QA", "HR", "Finance", "Operations", "Administration"];

  const [form, setForm] = useState({
    title: "",
    startDate: "",
    endDate: "",
    time: "",
    endTime: "",
    meetLink: "",
    audience: "all",
    agenda: "",
    recurrenceType: "once",
    customDays: [],
  });
  const [hasManuallyEditedEndTime, setHasManuallyEditedEndTime] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [joining, setJoining] = useState({});
  const [listTab, setListTab] = useState("today");
  const [, setTick] = useState(0);

  React.useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 10000);
    return () => clearInterval(timer);
  }, []);

  function handleChange(e) {
    setForm((p) => ({ ...p, [e.target.name]: e.target.value }));
  }

  function toggleCustomDay(day) {
    setForm((p) => ({
      ...p,
      customDays: p.customDays.includes(day)
        ? p.customDays.filter((d) => d !== day)
        : [...p.customDays, day],
    }));
  }

  const previewCount = useMemo(() => {
    if (form.recurrenceType === "once") return form.startDate ? 1 : 0;
    if (!form.startDate || !form.endDate) return 0;
    return getDatesBetween(
      form.startDate,
      form.endDate,
      getAllowedDays(form.recurrenceType, form.customDays),
    ).length;
  }, [form.recurrenceType, form.startDate, form.endDate, form.customDays]);

  async function handleSchedule(e) {
    e.preventDefault();
    if (!userProfile?.uid) {
      setMsg("❌ Profile still loading. Please wait.");
      return;
    }
    if (!form.time) {
      setMsg("❌ Start time is required.");
      return;
    }
    if (!form.endTime) {
      setMsg("❌ End time is required.");
      return;
    }
    if (form.startDate < today) {
      setMsg("❌ Start date cannot be in the past.");
      return;
    }
    const now = new Date();
    const curTimeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    if (form.startDate === today && form.time < curTimeStr) {
      setMsg("❌ Start time cannot be in the past.");
      return;
    }
    if (form.endTime <= form.time) {
      setMsg("❌ End time must be after start time.");
      return;
    }
    if (form.recurrenceType !== "once" && form.endDate < form.startDate) {
      setMsg("❌ End date must be after start date.");
      return;
    }
    if (form.recurrenceType === "custom" && form.customDays.length === 0) {
      setMsg("❌ Select at least one day for custom recurrence.");
      return;
    }

    setSaving(true);
    setMsg("");
    try {
      const durationMins = getDurationMins(form.time, form.endTime);
      const base = {
        title: form.title,
        agenda: form.agenda || "",
        scheduledBy: userProfile.uid,
        scheduledByName: userProfile.displayName || "Team Lead",
        time: form.time,
        startTime: form.time,
        endTime: form.endTime,
        durationMinutes: durationMins,
        duration: durationMins,
        meetLink: form.meetLink || "",
        audience: form.audience || "all",
        status: "upcoming",
        recurrenceType: form.recurrenceType,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (form.recurrenceType === "once") {
        await addDoc(collection(db, "meetings"), {
          ...base,
          date: form.startDate,
        });
        setMsg("✅ Meeting scheduled!");
      } else {
        const dates = getDatesBetween(
          form.startDate,
          form.endDate,
          getAllowedDays(form.recurrenceType, form.customDays),
        );
        if (dates.length === 0) {
          setMsg("❌ No valid days found in that date range.");
          setSaving(false);
          return;
        }
        const batch = writeBatch(db);
        dates.forEach((date) => {
          const ref = doc(collection(db, "meetings"));
          batch.set(ref, { ...base, date });
        });
        await batch.commit();
        setMsg(`✅ ${dates.length} meetings scheduled!`);
      }

      setForm({
        title: "",
        startDate: "",
        endDate: "",
        time: "",
        endTime: "",
        meetLink: "",
        audience: "all",
        agenda: "",
        recurrenceType: "once",
        customDays: [],
      });
      setHasManuallyEditedEndTime(false);
    } catch (err) {
      setMsg("❌ " + err.message);
    }
    setSaving(false);
  }

  async function handleJoin(meeting) {
    if (!userProfile?.uid) return;
    setJoining((p) => ({ ...p, [meeting.id]: true }));
    try {
      await joinMeeting(meeting.id, userProfile.uid);
      if (meeting.meetLink)
        window.open(meeting.meetLink, "_blank", "noopener,noreferrer");
    } catch (err) {
      console.error(err);
    }
    setJoining((p) => ({ ...p, [meeting.id]: false }));
  }

  async function handleLeave() {
    if (!userProfile?.uid) return;
    await leaveMeeting(userProfile.uid);
  }

  const isInThisMeeting = (id) =>
    userProfile?.inMeeting && userProfile?.currentMeetingId === id;

  // Categories
  const todayActive = getTodaysMeetings(allTodayMeetings, userProfile);
  const completedToday = (allTodayMeetings || []).filter(
    (m) => isEmployeeVisible(m, userProfile) && getMeetingState(m, userProfile) === "COMPLETED"
  );
  const missedToday = (allTodayMeetings || []).filter(
    (m) => isEmployeeVisible(m, userProfile) && getMeetingState(m, userProfile) === "MISSED"
  );

  const displayedMeetings =
    listTab === "today"
      ? todayActive
      : listTab === "completed"
      ? completedToday
      : missedToday;

  return (
    <Layout navItems={LEAD_NAV} panelLabel="Team Lead Panel">
      <div className="page-header">
        <h1 className="page-title">Meetings</h1>
      </div>

      <div className="two-col-layout">
        {/* ── Schedule form ── */}
        <div className="form-card">
          <h3 className="form-card-title">Schedule Meeting</h3>
          {msg && (
            <div
              className={msg.startsWith("✅") ? "form-success" : "form-error"}
            >
              {msg}
            </div>
          )}
          <form onSubmit={handleSchedule}>
            <div className="form-group">
              <label>Meeting Title *</label>
              <input
                name="title"
                value={form.title}
                onChange={handleChange}
                required
                placeholder="Sprint Review"
              />
            </div>

            {/* Recurrence */}
            <div className="form-group">
              <label>Recurrence *</label>
              <div className="recurrence-tabs">
                {[
                  { value: "once", label: "One-time" },
                  { value: "mon-fri", label: "Mon – Fri" },
                  { value: "mon-sat", label: "Mon – Sat" },
                  { value: "custom", label: "Custom days" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`recurrence-tab ${form.recurrenceType === opt.value ? "recurrence-tab--active" : ""}`}
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        recurrenceType: opt.value,
                        customDays: [],
                      }))
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {form.recurrenceType === "custom" && (
              <div className="form-group">
                <label>Select Days *</label>
                <div className="day-picker">
                  {DAY_LABELS.map((label, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={`day-btn ${form.customDays.includes(idx) ? "day-btn--active" : ""}`}
                      onClick={() => toggleCustomDay(idx)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {form.recurrenceType === "once" ? (
              <div className="form-group">
                <label>Date * (cannot be in the past)</label>
                <input
                  name="startDate"
                  type="date"
                  value={form.startDate}
                  onChange={handleChange}
                  min={today}
                  required
                />
              </div>
            ) : (
              <div className="form-row">
                <div className="form-group">
                  <label>Start Date *</label>
                  <input
                    name="startDate"
                    type="date"
                    value={form.startDate}
                    onChange={handleChange}
                    min={today}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>End Date *</label>
                  <input
                    name="endDate"
                    type="date"
                    value={form.endDate}
                    onChange={handleChange}
                    min={form.startDate || today}
                    required
                  />
                </div>
              </div>
            )}

            {form.recurrenceType !== "once" && previewCount > 0 && (
              <div className="recurrence-preview">
                📅 Will create <strong>{previewCount}</strong> meeting
                {previewCount !== 1 ? "s" : ""}
              </div>
            )}

            {/* Time & Duration */}
            <div className="form-row">
              <div className="form-group">
                <label>Start Time *</label>
                <input
                  name="time"
                  type="time"
                  value={form.time}
                  onChange={(e) => {
                    const newTime = e.target.value;
                    setForm((p) => {
                      const updated = { ...p, time: newTime };
                      if (!hasManuallyEditedEndTime) {
                        updated.endTime = add30Minutes(newTime);
                      }
                      return updated;
                    });
                  }}
                  required
                />
              </div>
              <div className="form-group">
                <label>End Time *</label>
                <input
                  name="endTime"
                  type="time"
                  value={form.endTime}
                  onChange={(e) => {
                    setHasManuallyEditedEndTime(true);
                    handleChange(e);
                  }}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label>Meeting Link</label>
              <input
                name="meetLink"
                value={form.meetLink}
                onChange={handleChange}
                placeholder="https://meet.google.com/…"
              />
            </div>

            <div className="form-group">
              <label>Audience</label>
              <select
                name="audience"
                value={form.audience}
                onChange={handleChange}
              >
                <option value="all">All Employees</option>
                <option value="leads">Team Leads Only</option>
                {activeDepts.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Agenda</label>
              <textarea
                name="agenda"
                value={form.agenda}
                onChange={handleChange}
                placeholder="Meeting agenda…"
                rows={3}
              />
            </div>

            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Scheduling…" : "Schedule Meeting"}
            </button>
          </form>
        </div>

        {/* ── Meetings list ── */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3 className="card-title">Meetings</h3>
            <div className="meetings-tab-toggle" style={{ display: "flex", gap: "0.5rem" }}>
              <button
                className={`meetings-tab-btn ${listTab === "today" ? "meetings-tab-btn--active" : ""}`}
                onClick={() => setListTab("today")}
              >
                Today ({todayActive.length})
              </button>
              <button
                className={`meetings-tab-btn ${listTab === "completed" ? "meetings-tab-btn--active" : ""}`}
                onClick={() => setListTab("completed")}
              >
                Completed ({completedToday.length})
              </button>
              <button
                className={`meetings-tab-btn ${listTab === "missed" ? "meetings-tab-btn--active" : ""}`}
                onClick={() => setListTab("missed")}
              >
                Missed ({missedToday.length})
              </button>
            </div>
          </div>

          {todayMeetingsLoading ? (
            <div className="card-loading">Loading…</div>
          ) : displayedMeetings.length === 0 ? (
            <div className="card-empty">
              {listTab === "today"
                ? "No active meetings scheduled for today."
                : listTab === "completed"
                ? "No completed meetings today."
                : "No missed meetings today."}
            </div>
          ) : (
            <div className="meetings-full-list">
              {displayedMeetings.map((m) => {
                const state = getMeetingState(m, userProfile);
                const inThis = isInThisMeeting(m.id);
                const inOther = userProfile?.inMeeting && !inThis;

                return (
                  <div
                    key={m.id}
                    className={[
                      "meeting-card",
                      inThis ? "meeting-card--active" : "",
                      (state === "COMPLETED" || state === "MISSED") ? "meeting-card--expired" : "",
                    ].join(" ")}
                  >
                    <div className="meeting-card-header">
                      <span className="meeting-card-title">{m.title}</span>
                      <div
                        style={{
                          display: "flex",
                          gap: "0.4rem",
                          alignItems: "center",
                        }}
                      >
                        {state === "COMPLETED" ? (
                          <span className="status-pill status-pill--gray">
                            Completed
                          </span>
                        ) : state === "MISSED" ? (
                          <span className="status-pill status-pill--red" style={{ backgroundColor: "#ef4444", color: "#fff" }}>
                            Missed
                          </span>
                        ) : state === "LIVE" ? (
                          <span className="status-pill status-pill--green">
                            Live
                          </span>
                        ) : (
                          <span className="status-pill status-pill--orange" style={{ backgroundColor: "#f97316", color: "#fff" }}>
                            Upcoming
                          </span>
                        )}
                        <span className="status-pill status-pill--blue">
                          {m.audience}
                        </span>
                      </div>
                    </div>
                    <div className="meeting-card-meta">
                      <span>
                        📅 {m.date} · ⏰ {formatTimeStr(m.startTime || m.time)}
                        {m.endTime && ` - ${formatTimeStr(m.endTime)}`}
                        {(m.durationMinutes || m.duration) ? ` (${m.durationMinutes || m.duration} mins)` : ""}
                      </span>
                      <span>👤 {m.scheduledByName}</span>
                    </div>
                    {m.recurrenceType && m.recurrenceType !== "once" && (
                      <div className="meeting-recurrence-badge">
                        🔁{" "}
                        {m.recurrenceType === "mon-fri"
                          ? "Mon – Fri"
                          : m.recurrenceType === "mon-sat"
                            ? "Mon – Sat"
                            : "Custom days"}
                      </div>
                    )}
                    {m.agenda && (
                      <p className="meeting-card-agenda">{m.agenda}</p>
                    )}
                    <div className="meeting-card-actions">
                      {(() => {
                        // COMPLETED
                        if (state === "COMPLETED") {
                          return (
                            <span
                              className="meeting-link-expired"
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "6px",
                              }}
                            >
                              <svg
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                                strokeWidth={1.5}
                                stroke="currentColor"
                                width="14"
                                height="14"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z"
                                />
                              </svg>
                              Meeting Ended
                            </span>
                          );
                        }

                        // MISSED
                        if (state === "MISSED") {
                          return (
                            <span
                              className="meeting-link-expired"
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "6px",
                                color: "#ef4444"
                              }}
                            >
                              <svg
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                                strokeWidth={1.5}
                                stroke="currentColor"
                                width="14"
                                height="14"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="M9.75 9.75l4.5 4.5m0-4.5l-4.5 4.5M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                                />
                              </svg>
                              Meeting Missed
                            </span>
                          );
                        }

                        // ACTIVE
                        if (inThis) {
                          return (
                            <div className="meeting-active-row">
                              <span className="meeting-active-indicator">
                                <span className="meeting-active-pulse" />
                                You're in this meeting
                              </span>
                              <button
                                className="btn-leave-meeting"
                                onClick={handleLeave}
                              >
                                Leave Meeting
                              </button>
                            </div>
                          );
                        }

                        // UPCOMING
                        if (state === "UPCOMING") {
                          const start = new Date(`${m.date}T${m.time}`);
                          const activationTime = new Date(start.getTime() - 10 * 60 * 1000);
                          return (
                            <button
                              className="btn-join-meeting"
                              disabled={true}
                              style={{
                                opacity: 0.7,
                              }}
                            >
                              Available 10 mins before ({activationTime.toLocaleTimeString("en-IN", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })})
                            </button>
                          );
                        }

                        // LIVE
                        return m.meetLink ? (
                          <button
                            className="btn-join-meeting"
                            onClick={() => handleJoin(m)}
                            disabled={joining[m.id] || inOther}
                            title={
                              inOther ? "You're already in another meeting" : ""
                            }
                          >
                            {joining[m.id] ? "Joining…" : "Join Meeting →"}
                          </button>
                        ) : (
                          <span
                            style={{
                              fontSize: "0.8rem",
                              color: "var(--text-muted)",
                            }}
                          >
                            No meeting link
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
