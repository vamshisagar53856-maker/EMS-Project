// src/components/attendance/AttendanceCard.jsx
import React, { useState, useEffect } from "react";
import {
  useTodayAttendance,
  useDocument,
  checkIn,
  checkOut,
  startBreak,
  endBreak,
  useIsEmployeeOnLeave,
  useTodayHoliday,
  formatTime,
} from "../../hooks/useFirestore";
import { useEmployeeShift } from "../../hooks/useFirestoreExtensions";
import { useShiftValidation } from "../../hooks/useShiftValidation";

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

export default function AttendanceCard({ userId, userProfile }) {
  // ── Attendance data ──────────────────────────────────
  const { data: todayAtt, loading: attLoad } = useTodayAttendance(userId);

  // ── Shift data ───────────────────────────────────────────
  const { data: shiftAssignment, loading: saLoad } = useEmployeeShift(userId);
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
  const [checking, setChecking] = useState(false);
  const [attErr, setAttErr] = useState("");
  const [breakStarting, setBreakStarting] = useState("");
  const [breakElapsed, setBreakElapsed] = useState(0);

  const shiftStatus = useShiftValidation(shiftStartTime, shiftEndTime);

  const { data: isOnLeave } = useIsEmployeeOnLeave(userId);
  const { data: isHoliday } = useTodayHoliday();

  // ── Weekend check ────────────────────────────────────────
  const isWeekend = new Date().getDay() === 0 || new Date().getDay() === 6;

  // ── Break timer logic ────────────────────────────────────
  useEffect(() => {
    let interval;
    const activeBreak = todayAtt?.breaks?.find((b) => !b.endTime);

    if (activeBreak?.startTime) {
      const start = activeBreak.startTime.toDate
        ? activeBreak.startTime.toDate()
        : new Date(activeBreak.startTime);

      setBreakElapsed(Math.floor((Date.now() - start.getTime()) / 1000));

      interval = setInterval(() => {
        setBreakElapsed((prev) => prev + 1);
      }, 1000);
    } else {
      setBreakElapsed(0);
    }

    return () => clearInterval(interval);
  }, [todayAtt?.breaks]);

  // ── Live hours worked ────────────────────────────────────
  const [liveHours, setLiveHours] = useState(0);
  useEffect(() => {
    if (todayAtt?.checkIn && !todayAtt?.checkOut) {
      const interval = setInterval(() => {
        setLiveHours(calcHours(todayAtt.checkIn.toDate(), new Date()));
      }, 60000); // update every minute
      setLiveHours(calcHours(todayAtt.checkIn.toDate(), new Date()));
      return () => clearInterval(interval);
    } else {
      setLiveHours(todayAtt?.hoursWorked || 0);
    }
  }, [todayAtt?.checkIn, todayAtt?.checkOut, todayAtt?.hoursWorked]);

  // ── Handlers ─────────────────────────────────────────────
  async function handleCheckIn() {
    setAttErr("");
    if (userProfile?.isActive === false) {
      setAttErr("Your account is currently inactive. Please contact admin.");
      return;
    }
    if (!shiftStatus.isWithinWindow) {
      setAttErr("Attendance available only during your assigned shift.");
      return;
    }
    if (isOnLeave) {
      setAttErr("Cannot check in: You are on approved leave today.");
      return;
    }
    if (isHoliday) {
      setAttErr("Cannot check in: Today is a declared holiday.");
      return;
    }
    if (isWeekend) {
      setAttErr("Attendance is disabled on weekends.");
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
    if (userProfile?.isActive === false) {
      setAttErr("Account inactive. Action blocked.");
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
    if (userProfile?.isActive === false) {
      setAttErr("Account inactive.");
      return;
    }
    if (isWeekend) {
      setAttErr("Attendance is disabled on weekends.");
      return;
    }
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
    if (userProfile?.isActive === false) {
      setAttErr("Account inactive.");
      return;
    }
    if (isWeekend) {
      setAttErr("Attendance is disabled on weekends.");
      return;
    }
    try {
      await endBreak(todayAtt.id);
    } catch (err) {
      setAttErr(err.message);
    }
  }

  // Progress bar calculation
  const progressPct = Math.min((liveHours / shiftDuration) * 100, 100);

  // Early / late indicator
  const checkInTime = todayAtt?.checkIn?.toDate?.();
  const shiftThreshold = checkInTime
    ? (() => {
        const t = new Date(checkInTime);
        const [h, m] = shiftStartTime.split(":").map(Number);
        t.setHours(h, m, 0, 0);
        return t;
      })()
    : null;

  if (attLoad || shiftLoading) {
    return (
      <div className="dashboard-card attendance-widget">
        <div className="card-loading">Loading Attendance…</div>
      </div>
    );
  }

  if (isWeekend) {
    return (
      <div className="dashboard-card attendance-widget">
        <div className="card-header">
          <h3 className="card-title">Today's Attendance</h3>
          <span className="live-clock">{shiftStatus.currentTimeStr}</span>
        </div>
        <div className="attendance-disabled-banner">
          Today is a weekend. Attendance is disabled.
        </div>
      </div>
    );
  }

  const activeBreak = todayAtt?.breaks?.find((b) => !b.endTime);

  return (
    <div className="dashboard-card attendance-widget">
      <div className="card-header">
        <h3 className="card-title">Today's Attendance</h3>
        <span className="live-clock">{shiftStatus.currentTimeStr}</span>
      </div>

      <div className="attendance-widget-content">
        {attErr && (
          <div className="form-error" style={{ marginBottom: "0.75rem" }}>
            {attErr}
          </div>
        )}

        {/* Shift Info Banner */}
        <div className="shift-info-banner compact-banner">
          <span className="banner-icon">
            {shiftName ? SHIFT_TYPE_ICON[shiftType] || "⚙️" : "⚠️"}
          </span>
          <div className="banner-content">
            <span className="banner-title">
              {shiftName || "No Shift Assigned"}
            </span>
            <span className="banner-subtitle">
              {fmt12(shiftStartTime)} → {fmt12(shiftEndTime)}
              &nbsp;·&nbsp;{shiftDuration}h
            </span>
          </div>
          {todayAtt?.checkIn && shiftThreshold && (
            <span
              className={`status-pill status-pill--${todayAtt.isLate ? "red" : "green"}`}
              style={{ flexShrink: 0 }}
            >
              {todayAtt.isLate ? `+${todayAtt.lateByMinutes}m late` : "On time"}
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
            <span className="att-stat-label">Hours</span>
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

        {/* Shift progress bar */}
        {todayAtt && (
          <div className="progress-section">
            <div className="hours-progress">
              <div
                className="hours-progress-bar"
                style={{
                  width: `${progressPct}%`,
                  background:
                    progressPct >= 100 ? "var(--green)" : "var(--brand-accent)",
                }}
              />
            </div>
            <div className="progress-footer">
              <span className="hours-progress-label">
                {liveHours.toFixed(1)}h / {shiftDuration}h shift
              </span>
              {!todayAtt.checkOut && (
                <span className="expected-out">
                  End: <strong>{fmt12(shiftEndTime)}</strong>
                </span>
              )}
            </div>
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
                className={`active-break-card ${overLimit ? "over-limit" : ""}`}
              >
                <div className="break-info">
                  <span className="break-name">
                    {activeBreak.breakType === "lunch" ? "🍽️" : "☕"}{" "}
                    {activeBreak.breakType === "tea1"
                      ? "Tea 1"
                      : activeBreak.breakType === "tea2"
                        ? "Tea 2"
                        : "Lunch"}
                  </span>
                  <span className="break-timer-val">
                    {String(elapsedMin).padStart(2, "0")}:
                    {String(elapsedSec).padStart(2, "0")}
                  </span>
                </div>
                <div className="break-progress-bg">
                  <div
                    className="break-progress-fill"
                    style={{
                      width: `${Math.min((elapsedMin / maxMins) * 100, 100)}%`,
                      background: overLimit ? "var(--red)" : "var(--amber)",
                    }}
                  />
                </div>
              </div>
            );
          })()}

        {/* Break buttons */}
        {todayAtt && !todayAtt.checkOut && (
          <div className="break-section">
            <div className="break-grid">
              {[
                { key: "tea1", label: "☕ Tea 1" },
                { key: "tea2", label: "☕ Tea 2" },
                { key: "lunch", label: "🍽️ Lunch" },
              ].map(({ key, label }) => {
                const alreadyUsed = (todayAtt?.breaks || []).some(
                  (b) => b.breakType === key && b.endTime,
                );
                const isThisActive = activeBreak?.breakType === key;
                const isDisabled =
                  alreadyUsed ||
                  !!activeBreak ||
                  breakStarting === key ||
                  isOnLeave ||
                  isHoliday ||
                  isWeekend ||
                  !shiftStatus.isDuringShift;
                return (
                  <button
                    key={key}
                    className={`btn-break-item ${isThisActive ? "active" : ""}`}
                    onClick={() => !isThisActive && handleStartBreak(key)}
                    disabled={isDisabled || userProfile?.isActive === false}
                    title={
                      userProfile?.isActive === false
                        ? "Account inactive"
                        : alreadyUsed
                          ? `${label} taken`
                          : !!activeBreak && !isThisActive
                            ? "End current break first"
                            : ""
                    }
                  >
                    {breakStarting === key
                      ? "…"
                      : alreadyUsed
                        ? "✓"
                        : isThisActive
                          ? "Act."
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
            className="btn-end-break-action"
            onClick={handleEndBreak}
            disabled={userProfile?.isActive === false}
          >
            ✓ End Break
          </button>
        )}

        {/* Check-in / Check-out actions */}
        <div className="att-actions">
          {!todayAtt ? (
            <button
              className="btn-checkin"
              onClick={handleCheckIn}
              disabled={
                checking ||
                isOnLeave ||
                isHoliday ||
                isWeekend ||
                shiftLoading ||
                !shiftStatus.isWithinWindow ||
                userProfile?.isActive === false
              }
              title={
                userProfile?.isActive === false
                  ? "Account inactive"
                  : isOnLeave
                    ? "On leave today"
                    : isHoliday
                      ? "Today is a holiday"
                      : shiftLoading
                        ? "Loading shift..."
                        : !shiftStatus.isWithinWindow
                          ? "Available only during assigned shift."
                          : `Check in starts at ${fmt12(shiftStartTime)}`
              }
            >
              {checking
                ? "Checking in…"
                : shiftLoading
                  ? "Loading…"
                  : `🟢 Check In${shiftName ? ` (${fmt12(shiftStartTime)})` : ""}`}
            </button>
          ) : !todayAtt.checkOut ? (
            <button
              className="btn-checkout"
              onClick={handleCheckOut}
              disabled={
                checking ||
                !!activeBreak ||
                !shiftStatus.isDuringShift ||
                userProfile?.isActive === false
              }
              title={
                userProfile?.isActive === false
                  ? "Account inactive"
                  : activeBreak
                    ? "End break first"
                    : !shiftStatus.isDuringShift
                      ? "Available only during shift hours"
                      : `Shift ends at ${fmt12(shiftEndTime)}`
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
                  Late by {todayAtt.lateByMinutes}m
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
