  // src/pages/admin/AdminMeetings.jsx
  // ============================================================
  // FEATURES ADDED:
  //   1. Recurrence selector: Once / Mon–Fri / Mon–Sat / Custom days
  //   2. Date range (start + end) for recurring meetings
  //   3. Cannot schedule a meeting for a past date (validation)
  //   4. Meet link is hidden / shown as "Expired" after meeting time passes
  //   5. All meetings list shows upcoming + completed with correct states
  // ============================================================

  import React, { useState, useMemo } from "react";
  import { useAuth } from "../../context/AuthContext";
  import {
    useAllMeetings,
    joinMeeting,
    leaveMeeting,
    calculateEndTime,
  } from "../../hooks/useFirestore";
  import {
    collection,
    addDoc,
    serverTimestamp,
    writeBatch,
    doc,
  } from "firebase/firestore";
  import { db } from "../../firebase/config";
  import { ADMIN_NAV } from "../../utils/navigation";
  import Layout from "../../components/common/Layout";

  const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  function getTodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function getAllowedDays(recurrenceType, customDays) {
    if (recurrenceType === "mon-fri") return [1, 2, 3, 4, 5];
    if (recurrenceType === "mon-sat") return [1, 2, 3, 4, 5, 6];
    if (recurrenceType === "custom") return customDays;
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

  function isMeetingExpired(date, endTime, time) {
    if (!date) return false;
    // Fallback to start time if endTime is missing (for old records)
    const end = endTime || time;
    if (!end) return false;
    return new Date(`${date}T${end}`) < new Date();
  }

  function getMeetingStatus(date, startTime, endTime, now = new Date()) {
    const start = new Date(`${date}T${startTime}`);
    const end = endTime ? new Date(`${date}T${endTime}`) : new Date(start.getTime() + 3600000); // default 1h
    if (now < start) return "upcoming";
    if (now <= end) return "live";
    return "expired";
  }

  export function AdminMeetings() {
    const { userProfile } = useAuth();
    const { data: meetings, loading } = useAllMeetings();

    const today = getTodayStr();

    const [form, setForm] = useState({
      title: "",
      startDate: "",
      endDate: "",
      time: "",
      duration: "60",
      meetLink: "",
      audience: "all",
      agenda: "",
      recurrenceType: "once",
      customDays: [],
    });
    const [saving, setSaving] = useState(false);
    const [msg, setMsg] = useState("");
    const [joining, setJoining] = useState({});
    const [listTab, setListTab] = useState("upcoming"); // "upcoming" | "completed"
    const [now, setNow] = useState(new Date());

    // Real-time update every minute
    React.useEffect(() => {
      const timer = setInterval(() => setNow(new Date()), 10000); // 10s for snappier UI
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

    // Preview how many meetings will be created
    const previewCount = useMemo(() => {
      if (form.recurrenceType === "once") return form.startDate ? 1 : 0;
      if (!form.startDate || !form.endDate) return 0;
      const days = getAllowedDays(form.recurrenceType, form.customDays);
      return getDatesBetween(form.startDate, form.endDate, days).length;
    }, [form.recurrenceType, form.startDate, form.endDate, form.customDays]);

    async function handleSchedule(e) {
      e.preventDefault();
      if (!userProfile?.uid) {
        setMsg("❌ Profile still loading. Please wait.");
        return;
      }

      // Guard: no past dates
      if (form.startDate < today) {
        setMsg("❌ Start date cannot be in the past.");
        return;
      }
      if (form.recurrenceType !== "once" && form.endDate < today) {
        setMsg("❌ End date cannot be in the past.");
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
        const endTime = calculateEndTime(form.time, form.duration);
        const base = {
          title: form.title,
          agenda: form.agenda || "",
          scheduledBy: userProfile.uid,
          scheduledByName: userProfile.displayName || "Admin",
          time: form.time,
          duration: parseInt(form.duration, 10),
          endTime,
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
          const allowedDays = getAllowedDays(
            form.recurrenceType,
            form.customDays,
          );
          const dates = getDatesBetween(
            form.startDate,
            form.endDate,
            allowedDays,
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
            duration: "60",
            meetLink: "",
            audience: "all",
            agenda: "",
            recurrenceType: "once",
            customDays: [],
          });
      } catch (err) {
        setMsg("❌ " + err.message);
      }
      setSaving(false);
    }

    async function handleJoin(meeting) {
      if (!userProfile?.uid) return;
      setJoining((p) => ({ ...p, [meeting.id]: true }));
      try {
        await joinMeeting(userProfile.uid, meeting.id);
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

    // Split meetings into upcoming vs completed/expired
    const upcomingMeetings = meetings
      .filter((m) => {
        // Future date OR (today AND not expired)
        if (m.date > today) return true;
        if (m.date === today && !isMeetingExpired(m.date, m.endTime, m.time)) return true;
        return false;
      })
      .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
      
    const completedMeetings = meetings
      .filter((m) => {
        // Past date OR (today AND expired)
        if (m.date < today) return true;
        if (m.date === today && isMeetingExpired(m.date, m.endTime, m.time)) return true;
        return false;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));
    const displayedMeetings =
      listTab === "upcoming" ? upcomingMeetings : completedMeetings;

    return (
      <Layout navItems={ADMIN_NAV} panelLabel="Admin Panel">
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
              {/* Title */}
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

              {/* Custom day picker */}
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

              {/* Date(s) */}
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

              {/* Preview count for recurring */}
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
                    onChange={handleChange}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Duration *</label>
                  <select
                    name="duration"
                    value={form.duration}
                    onChange={handleChange}
                    required
                  >
                    <option value="15">15 mins</option>
                    <option value="30">30 mins</option>
                    <option value="45">45 mins</option>
                    <option value="60">1 hour</option>
                    <option value="90">1.5 hours</option>
                    <option value="120">2 hours</option>
                    <option value="180">3 hours</option>
                  </select>
                </div>
              </div>

              {/* Meet link */}
              <div className="form-group">
                <label>Meeting Link</label>
                <input
                  name="meetLink"
                  value={form.meetLink}
                  onChange={handleChange}
                  placeholder="https://meet.google.com/…"
                />
              </div>

              {/* Audience */}
              <div className="form-group">
                <label>Audience</label>
                <select
                  name="audience"
                  value={form.audience}
                  onChange={handleChange}
                >
                  <option value="all">All Employees</option>
                  <option value="leads">Team Leads Only</option>
                  <option value="Engineering">Engineering</option>
                  <option value="Design">Design</option>
                  <option value="QA">QA</option>
                  <option value="HR">HR</option>
                </select>
              </div>

              {/* Agenda */}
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
              <div className="meetings-tab-toggle">
                <button
                  className={`meetings-tab-btn ${listTab === "upcoming" ? "meetings-tab-btn--active" : ""}`}
                  onClick={() => setListTab("upcoming")}
                >
                  Upcoming ({upcomingMeetings.length})
                </button>
                <button
                  className={`meetings-tab-btn ${listTab === "completed" ? "meetings-tab-btn--active" : ""}`}
                  onClick={() => setListTab("completed")}
                >
                  Completed ({completedMeetings.length})
                </button>
              </div>
            </div>

            {loading ? (
              <div className="card-loading">Loading…</div>
            ) : displayedMeetings.length === 0 ? (
              <div className="card-empty">
                {listTab === "upcoming"
                  ? "No upcoming meetings."
                  : "No completed meetings yet."}
              </div>
            ) : (
              <div className="meetings-full-list">
                {displayedMeetings.map((m) => {
                  const expired = isMeetingExpired(m.date, m.time);
                  return (
                    <div
                      key={m.id}
                      className={`meeting-card ${isInThisMeeting(m.id) ? "meeting-card--active" : ""} ${expired ? "meeting-card--expired" : ""}`}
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
                          {expired && (
                            <span className="status-pill status-pill--gray">
                              Completed
                            </span>
                          )}
                          <span className="status-pill status-pill--blue">
                            {m.audience}
                          </span>
                        </div>
                      </div>

                      <div className="meeting-card-meta">
                        <span>
                          📅 {m.date} · ⏰ {m.time}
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
                          const status = getMeetingStatus(m.date, m.time, m.endTime, now);
                          if (status === "expired") {
                            return <span className="meeting-link-expired">🔒 Meeting Ended</span>;
                          }
                          if (isInThisMeeting(m.id)) {
                            return (
                              <div className="meeting-active-row">
                                <span className="meeting-active-indicator">
                                  <span className="meeting-active-pulse" />
                                  You're in this meeting
                                </span>
                                <button className="btn-leave-meeting" onClick={handleLeave}>
                                  Leave Meeting
                                </button>
                              </div>
                            );
                          }
                          if (status === "upcoming") {
                            return (
                              <button className="btn-join-meeting" disabled style={{ opacity: 0.7 }}>
                                Starts at {m.time}
                              </button>
                            );
                          }
                          // LIVE
                          return (
                            m.meetLink ? (
                              <button
                                className="btn-join-meeting"
                                onClick={() => handleJoin(m)}
                                disabled={joining[m.id] || userProfile?.inMeeting}
                                title={userProfile?.inMeeting ? "You're already in another meeting" : ""}
                              >
                                {joining[m.id] ? "Joining…" : "Join Meeting →"}
                              </button>
                            ) : (
                              <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                                No meeting link
                              </span>
                            )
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
