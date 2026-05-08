// src/pages/lead/LeadDashboard.jsx
import React, { useState, useEffect } from "react";
import { useAuth } from "../../context/AuthContext";
import {
  useTodayAttendance,
  useTeamMembers,
  useTeamTasks,
  useUpcomingMeetings,
  useAnnouncements,
  useDocument,
  useAllTodayAttendance,
  checkIn,
  checkOut,
  startBreak,
  endBreak,
  useIsEmployeeOnLeave,
  useTodayHoliday,
  formatTime,
} from "../../hooks/useFirestore";
import { useEmployeeShift } from "../../hooks/useFirestoreExtensions";
import { LEAD_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";

// ── Helpers ───────────────────────────────────────────────
function fmt12(time24) {
  if (!time24) return "—";
  const [h, m] = time24.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
}

function shiftHours(startTime, endTime) {
  if (!startTime || !endTime) return 8;
  const [sh, sm] = startTime.split(":").map(Number);
  const [eh, em] = endTime.split(":").map(Number);
  let mins = eh * 60 + em - (sh * 60 + sm);
  if (mins < 0) mins += 1440;
  return Math.round((mins / 60) * 10) / 10;
}

function calcHours(from, to) {
  return (to - from) / 3_600_000;
}

const SHIFT_TYPE_ICON = {
  morning: "🌅",
  evening: "🌆",
  night: "🌙",
  custom: "⚙️",
};

// ════════════════════════════════════════════════════════════
export default function LeadDashboard() {
  const { userProfile } = useAuth();
  const uid = userProfile?.uid;

  // ── Own Attendance data ────────────────────────────────
  const { data: todayAtt, loading: attLoad } = useTodayAttendance(uid);

  // ── Team & Other Data ──────────────────────────────────
  const { data: members } = useTeamMembers(uid);
  const { data: tasks } = useTeamTasks(uid);
  const { data: meetings } = useUpcomingMeetings();
  const { data: announcements } = useAnnouncements("all");
  const { data: allAttendance } = useAllTodayAttendance();

  // ── Shift data ───────────────────────────────────────────
  const { data: shiftAssignment, loading: saLoad } = useEmployeeShift(uid);
  const { data: shiftDoc, loading: sdLoad } = useDocument(
    "shifts",
    shiftAssignment?.shiftId || null,
  );

  const shiftStartTime = shiftDoc?.startTime || "09:00";
  const shiftEndTime = shiftDoc?.endTime || "18:00";
  const shiftName = shiftDoc?.name || shiftAssignment?.shiftName || null;
  const shiftType = shiftDoc?.type || "custom";
  const shiftDuration = shiftHours(shiftStartTime, shiftEndTime);
  const shiftLoading = saLoad || sdLoad;

  // ── Local state ──────────────────────────────────────────
  const [mode, setMode] = useState("office");
  const [liveTime, setLiveTime] = useState("");
  const [checking, setChecking] = useState(false);
  const [attErr, setAttErr] = useState("");
  const [breakStarting, setBreakStarting] = useState("");
  const [breakElapsed, setBreakElapsed] = useState(0);
  const { data: isOnLeave } = useIsEmployeeOnLeave(uid);
  const { data: isHoliday } = useTodayHoliday();

  useEffect(() => {
    const interval = setInterval(() => {
      setLiveTime(new Date().toLocaleTimeString("en-IN", { hour12: false }));
      setBreakElapsed((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, []);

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

  const liveHours =
    todayAtt?.checkIn && !todayAtt?.checkOut
      ? calcHours(todayAtt.checkIn.toDate(), new Date())
      : todayAtt?.hoursWorked || 0;

  // ── Team Stats ───────────────────────────────────────────
  const memberIds = new Set(members.map((m) => m.uid));
  const teamAtt = allAttendance.filter((a) => memberIds.has(a.userId));
  const presentDays = teamAtt.filter((a) => a.status === "present").length;
  const attendRate =
    members.length > 0 ? Math.round((presentDays / members.length) * 100) : 0;

  // ── Handlers ─────────────────────────────────────────────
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

  const pendingTasks = tasks.filter((t) => t.status !== "done").length;
  const completedTasks = tasks.filter((t) => t.status === "done").length;

  const progressPct = Math.min((liveHours / shiftDuration) * 100, 100);

  const checkInTime = todayAtt?.checkIn?.toDate?.();
  const shiftThreshold = checkInTime
    ? (() => {
        const t = new Date(checkInTime);
        const [h, m] = shiftStartTime.split(":").map(Number);
        t.setHours(h, m, 0, 0);
        return t;
      })()
    : null;

  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <Layout navItems={LEAD_NAV} panelLabel="Team Lead Panel">
      <div className="page-header">
        <div>
          <h1 className="page-title">Team Dashboard</h1>
          <p className="page-subtitle">{today}</p>
        </div>
        <div className="user-greeting">
          <span>Hello, {userProfile?.displayName?.split(" ")[0]} 👋</span>
        </div>
      </div>

      {/* ── KPI row ─────────────────────────── */}
      <div className="kpi-grid kpi-grid--3">
        <div className="kpi-card kpi-card--blue">
          <div className="kpi-icon">📅</div>
          <div className="kpi-body">
            <span className="kpi-value">{presentDays}</span>
            <span className="kpi-label">Team Present</span>
            <span className="kpi-sub">Today</span>
          </div>
        </div>
        <div className="kpi-card kpi-card--green">
          <div className="kpi-icon">📈</div>
          <div className="kpi-body">
            <span className="kpi-value">{attendRate}%</span>
            <span className="kpi-label">Attendance Rate</span>
            <span className="kpi-sub">Today</span>
          </div>
        </div>
        <div className="kpi-card kpi-card--amber">
          <div className="kpi-icon">✅</div>
          <div className="kpi-body">
            <span className="kpi-value">{pendingTasks}</span>
            <span className="kpi-label">Team Pending Tasks</span>
            <span className="kpi-sub">{completedTasks} completed</span>
          </div>
        </div>
      </div>

      <div className="dashboard-grid">
        {/* ── Attendance widget (Lead's own) ─────────────── */}
        <div className="dashboard-card attendance-widget">
          <div className="card-header">
            <h3 className="card-title">My Attendance</h3>
            <span className="live-clock">{liveTime}</span>
          </div>

          {attLoad || shiftLoading ? (
            <div className="card-loading">Loading…</div>
          ) : (
            <>
              {attErr && (
                <div className="form-error" style={{ marginBottom: "0.75rem" }}>
                  {attErr}
                </div>
              )}

              {/* ── Shift info banner ────────────────────────────── */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  padding: "0.55rem 0.875rem",
                  background: shiftName ? "var(--blue-bg)" : "var(--gray-bg)",
                  border: `1px solid ${shiftName ? "var(--blue)" : "var(--border)"}`,
                  borderRadius: "var(--radius-sm)",
                  marginBottom: "0.875rem",
                  fontSize: "0.8rem",
                }}
              >
                <span style={{ fontSize: 16 }}>
                  {shiftName ? SHIFT_TYPE_ICON[shiftType] || "⚙️" : "⚠️"}
                </span>
                {shiftName ? (
                  <div style={{ flex: 1 }}>
                    <span
                      style={{
                        fontWeight: 700,
                        color: "var(--blue-text)",
                      }}
                    >
                      {shiftName}
                    </span>
                    <span
                      style={{
                        color: "var(--text-muted)",
                        marginLeft: "0.5rem",
                      }}
                    >
                      {fmt12(shiftStartTime)} → {fmt12(shiftEndTime)}
                      &nbsp;·&nbsp;{shiftDuration}h
                    </span>
                  </div>
                ) : (
                  <span style={{ color: "var(--text-secondary)" }}>
                    No shift assigned — defaulting to 9:00 AM start
                  </span>
                )}
                {/* Early / late chip — shown after check-in */}
                {todayAtt?.checkIn && shiftThreshold && (
                  <span
                    className={`status-pill status-pill--${
                      todayAtt.isLate ? "red" : "green"
                    }`}
                    style={{ flexShrink: 0 }}
                  >
                    {todayAtt.isLate
                      ? `+${todayAtt.lateByMinutes}m late`
                      : "On time"}
                  </span>
                )}
              </div>

              {/* Mode toggle (before check-in) */}
              {!todayAtt && (
                <div className="mode-toggle">
                  <button
                    className={`mode-btn ${mode === "office" ? "mode-btn--active" : ""}`}
                    onClick={() => setMode("office")}
                  >
                    🏢 Office
                  </button>
                  <button
                    className={`mode-btn ${mode === "remote" ? "mode-btn--active" : ""}`}
                    onClick={() => setMode("remote")}
                  >
                    🏠 Remote
                  </button>
                </div>
              )}

              {/* Stats grid */}
              <div className="attendance-status-grid">
                <div className="att-stat">
                  <span className="att-stat-label">Check In</span>
                  <span className="att-stat-value">
                    {todayAtt ? formatTime(todayAtt.checkIn) : "—"}
                  </span>
                </div>
                <div className="att-stat">
                  <span className="att-stat-label">Check Out</span>
                  <span className="att-stat-value">
                    {todayAtt?.checkOut ? formatTime(todayAtt.checkOut) : "—"}
                  </span>
                </div>
                <div className="att-stat">
                  <span className="att-stat-label">Hours Today</span>
                  <span className="att-stat-value">
                    {liveHours > 0 ? `${liveHours.toFixed(1)}h` : "—"}
                  </span>
                </div>
                <div className="att-stat">
                  <span className="att-stat-label">Mode</span>
                  <span
                    className="att-stat-value"
                    style={{ textTransform: "capitalize" }}
                  >
                    {todayAtt?.mode || mode}
                  </span>
                </div>
              </div>

              {/* ── Shift progress bar ───────────────────────────── */}
              {todayAtt && (
                <div style={{ marginBottom: "0.75rem" }}>
                  <div className="hours-progress">
                    <div
                      className="hours-progress-bar"
                      style={{
                        width: `${progressPct}%`,
                        background:
                          progressPct >= 100
                            ? "var(--green)"
                            : "var(--brand-accent)",
                      }}
                    />
                  </div>
                  <span className="hours-progress-label">
                    {liveHours.toFixed(1)}h / {shiftDuration}h shift target
                    {progressPct >= 100 && " · ✅ Shift complete"}
                  </span>

                  {/* Expected check-out time */}
                  {!todayAtt.checkOut && (
                    <div
                      style={{
                        textAlign: "center",
                        fontSize: "0.72rem",
                        color: "var(--text-muted)",
                        marginTop: "0.2rem",
                      }}
                    >
                      Expected check-out: <strong>{fmt12(shiftEndTime)}</strong>
                    </div>
                  )}
                </div>
              )}

              {/* Active break indicator */}
              {activeBreak &&
                (() => {
                  const maxMins = activeBreak.breakType === "lunch" ? 45 : 30;
                  const elapsedMin = Math.floor(breakElapsed / 60);
                  const elapsedSec = breakElapsed % 60;
                  const overLimit = elapsedMin >= maxMins;
                  return (
                    <div
                      style={{
                        padding: "0.75rem",
                        backgroundColor: overLimit ? "#ffe0e0" : "#fff3cd",
                        borderRadius: "0.5rem",
                        marginBottom: "0.75rem",
                        border: `1px solid ${overLimit ? "#f5c6c6" : "#ffc107"}`,
                      }}
                    >
                      <div
                        style={{
                          fontSize: "0.85rem",
                          color: overLimit ? "#c0392b" : "#856404",
                          fontWeight: 600,
                        }}
                      >
                        {activeBreak.breakType === "lunch" ? "🍽️" : "☕"}{" "}
                        {activeBreak.breakType === "tea1"
                          ? "Tea Break 1"
                          : activeBreak.breakType === "tea2"
                            ? "Tea Break 2"
                            : "Lunch Break"}
                      </div>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginTop: "0.25rem",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "1.1rem",
                            fontWeight: 700,
                            fontFamily: "monospace",
                            color: overLimit ? "#c0392b" : "#495057",
                          }}
                        >
                          {String(elapsedMin).padStart(2, "0")}:
                          {String(elapsedSec).padStart(2, "0")}
                        </span>
                        <span
                          style={{
                            fontSize: "0.78rem",
                            color: overLimit ? "#c0392b" : "#856404",
                          }}
                        >
                          {overLimit
                            ? `⚠️ Exceeded ${maxMins}min limit!`
                            : `Max ${maxMins} min`}
                        </span>
                      </div>
                      <div
                        style={{
                          marginTop: "0.25rem",
                          height: "4px",
                          borderRadius: "2px",
                          background: "#e9ecef",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            height: "100%",
                            width: `${Math.min((elapsedMin / maxMins) * 100, 100)}%`,
                            background: overLimit ? "#e74c3c" : "#ffc107",
                            transition: "width 1s linear",
                          }}
                        />
                      </div>
                    </div>
                  );
                })()}

              {/* Break buttons */}
              {todayAtt && !todayAtt.checkOut && (
                <div
                  style={{
                    marginBottom: "0.75rem",
                    padding: "0.75rem",
                    backgroundColor: "var(--bg-input)",
                    borderRadius: "0.5rem",
                  }}
                >
                  <div
                    style={{
                      fontSize: "0.9rem",
                      marginBottom: "0.5rem",
                      fontWeight: "500",
                    }}
                  >
                    {activeBreak ? "On Break:" : "Take a Break:"}
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr 1fr",
                      gap: "0.5rem",
                    }}
                  >
                    {[
                      { key: "tea1", label: "☕ Tea 1", maxMins: 30 },
                      { key: "tea2", label: "☕ Tea 2", maxMins: 30 },
                      { key: "lunch", label: "🍽️ Lunch", maxMins: 45 },
                    ].map(({ key, label }) => {
                      const alreadyUsed = (todayAtt?.breaks || []).some(
                        (b) => b.breakType === key && b.endTime,
                      );
                      const isThisActive = activeBreak?.breakType === key;
                      const anyActive = !!activeBreak;
                      const isDisabled =
                        alreadyUsed ||
                        anyActive ||
                        breakStarting === key ||
                        isOnLeave ||
                        isHoliday;
                      return (
                        <button
                          key={key}
                          className="btn-primary"
                          onClick={() => !isThisActive && handleStartBreak(key)}
                          disabled={isDisabled}
                          style={{
                            padding: "0.5rem",
                            fontSize: "0.85rem",
                            opacity: alreadyUsed
                              ? 0.45
                              : isThisActive
                                ? 0.8
                                : 1,
                          }}
                          title={
                            alreadyUsed
                              ? `${label} already taken today`
                              : anyActive && !isThisActive
                                ? "End current break first"
                                : ""
                          }
                        >
                          {breakStarting === key
                            ? "Starting…"
                            : alreadyUsed
                              ? `${label} ✓`
                              : isThisActive
                                ? `${label} (Active)`
                                : label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* End break button */}
              {activeBreak && (
                <button
                  className="btn-primary"
                  onClick={handleEndBreak}
                  style={{ width: "100%", marginBottom: "0.75rem" }}
                >
                  ✓ End Break
                </button>
              )}

              {/* Check-in / Check-out */}
              <div className="att-actions">
                {!todayAtt ? (
                  <button
                    className="btn-checkin"
                    onClick={handleCheckIn}
                    disabled={
                      checking || isOnLeave || isHoliday || shiftLoading
                    }
                    title={
                      isOnLeave
                        ? "You are on approved leave today"
                        : isHoliday
                          ? "Today is a declared holiday"
                          : shiftLoading
                            ? "Loading shift info…"
                            : `Check in · Shift starts ${fmt12(shiftStartTime)}`
                    }
                  >
                    {checking
                      ? "Checking in…"
                      : shiftLoading
                        ? "Loading shift…"
                        : `🟢 Check In${shiftName ? ` (${fmt12(shiftStartTime)})` : ""}`}
                  </button>
                ) : !todayAtt.checkOut ? (
                  <button
                    className="btn-checkout"
                    onClick={handleCheckOut}
                    disabled={checking || !!activeBreak}
                    title={
                      activeBreak
                        ? "Please end your active break before checking out"
                        : `Check out · Shift ends ${fmt12(shiftEndTime)}`
                    }
                  >
                    {checking
                      ? "Checking out…"
                      : `🔴 Check Out${shiftName ? ` (${fmt12(shiftEndTime)})` : ""}`}
                  </button>
                ) : (
                  <div className="att-done">
                    ✅ Attendance recorded — {liveHours.toFixed(1)}h of{" "}
                    {shiftDuration}h shift
                    {todayAtt.isLate && (
                      <span className="late-badge">
                        Late by {todayAtt.lateByMinutes} min
                      </span>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* ── Team Today (Matches Employee UI structure) ── */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3 className="card-title">Team Today</h3>
          </div>
          {members.length === 0 ? (
            <div className="card-empty">No team members.</div>
          ) : (
            <div
              style={{ display: "flex", flexDirection: "column", gap: "1rem" }}
            >
              {members.map((m) => {
                const att = teamAtt.find((a) => a.userId === m.uid);
                const tActiveBreak = att?.breaks?.find((b) => !b.endTime);
                const tLiveHours =
                  att?.checkIn && !att?.checkOut
                    ? calcHours(att.checkIn.toDate(), new Date())
                    : att?.hoursWorked || 0;
                return (
                  <div
                    key={m.uid}
                    style={{
                      borderBottom: "1px solid var(--border)",
                      paddingBottom: "0.75rem",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: "0.5rem",
                      }}
                    >
                      <strong>{m.displayName}</strong>
                      <span
                        style={{
                          textTransform: "capitalize",
                          fontSize: "0.85rem",
                          color: "var(--text-muted)",
                        }}
                      >
                        {att?.mode || "—"}
                      </span>
                    </div>
                    <div
                      className="attendance-status-grid"
                      style={{ marginBottom: tActiveBreak ? "0.5rem" : "0" }}
                    >
                      <div className="att-stat">
                        <span className="att-stat-label">Check In</span>
                        <span className="att-stat-value">
                          {att ? formatTime(att.checkIn) : "—"}
                        </span>
                      </div>
                      <div className="att-stat">
                        <span className="att-stat-label">Check Out</span>
                        <span className="att-stat-value">
                          {att?.checkOut ? formatTime(att.checkOut) : "—"}
                        </span>
                      </div>
                      <div className="att-stat">
                        <span className="att-stat-label">Hours</span>
                        <span className="att-stat-value">
                          {tLiveHours > 0 ? `${tLiveHours.toFixed(1)}h` : "—"}
                        </span>
                      </div>
                      <div className="att-stat">
                        <span className="att-stat-label">Status</span>
                        <span
                          className={`status-pill status-pill--${att?.status === "present" ? "green" : "gray"}`}
                        >
                          {att ? att.status : "absent"}
                        </span>
                      </div>
                    </div>
                    {tActiveBreak && (
                      <div
                        style={{
                          padding: "0.5rem",
                          backgroundColor: "#fff3cd",
                          borderRadius: "0.5rem",
                          fontSize: "0.8rem",
                          color: "#856404",
                          display: "flex",
                          justifyContent: "space-between",
                          marginTop: "0.5rem",
                        }}
                      >
                        <span>
                          ☕{" "}
                          {tActiveBreak.breakType === "tea1"
                            ? "Tea Break 1"
                            : tActiveBreak.breakType === "tea2"
                              ? "Tea Break 2"
                              : "Lunch Break"}
                        </span>
                        <span>Active</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Team tasks ──────────────────────── */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3 className="card-title">Team Tasks</h3>
            <a href="/lead/tasks" className="card-link">
              View all →
            </a>
          </div>
          {tasks.length === 0 ? (
            <div className="card-empty">No team tasks assigned.</div>
          ) : (
            <div className="task-list">
              {tasks.slice(0, 4).map((t) => (
                <div key={t.id} className="task-row">
                  <div className="task-row-info">
                    <span className="task-row-title">{t.title}</span>
                    <span className="task-row-meta">
                      to {t.assignedToName} · due{" "}
                      {t.deadline?.toDate?.()?.toLocaleDateString?.("en-IN") ||
                        "—"}
                    </span>
                  </div>
                  <span
                    className={`status-pill status-pill--${
                      t.status === "done"
                        ? "green"
                        : t.status === "in_progress"
                          ? "blue"
                          : "gray"
                    }`}
                  >
                    {t.status.replace("_", " ")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Upcoming meetings ─────────────── */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3 className="card-title">Upcoming Meetings</h3>
          </div>
          {meetings.length === 0 ? (
            <div className="card-empty">No upcoming meetings.</div>
          ) : (
            <div className="meetings-list">
              {meetings.slice(0, 4).map((m) => (
                <div key={m.id} className="meeting-row">
                  <div className="meeting-dot" />
                  <div className="meeting-info">
                    <span className="meeting-title">{m.title}</span>
                    <span className="meeting-time">
                      {m.date} · {m.time}
                    </span>
                  </div>
                  {m.meetLink && (
                    <a
                      href={m.meetLink}
                      target="_blank"
                      rel="noreferrer"
                      className="meeting-join-btn"
                    >
                      Join
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Announcements ─────────────────── */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3 className="card-title">Announcements</h3>
          </div>
          {announcements.length === 0 ? (
            <div className="card-empty">No announcements.</div>
          ) : (
            <div className="announcements-list">
              {announcements.slice(0, 3).map((a) => (
                <div
                  key={a.id}
                  className={`announcement-row priority-${a.priority}`}
                >
                  <span className="announcement-priority-dot" />
                  <div className="announcement-content">
                    <span className="announcement-title">{a.title}</span>
                    <span className="announcement-msg">{a.message}</span>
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
