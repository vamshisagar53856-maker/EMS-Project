// src/pages/employee/EmployeeMeetings.jsx
// Meetings: employees see TODAY only.
// Join activates 10 mins before meeting time.
// Announcements auto-mark as read.

import React, { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import {
  useUpcomingMeetings,
  useAnnouncements,
  joinMeeting,
  leaveMeeting,
  formatDate,
  markAnnouncementRead,
  getTodayStr,
} from "../../hooks/useFirestore";
import { EMPLOYEE_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";

// ─────────────────────────────────────────────────────────────
// File icon helper
// ─────────────────────────────────────────────────────────────
function fileIcon(name = "") {
  if (/\.(jpg|jpeg|png|gif|webp|svg)$/i.test(name)) return "🖼️";
  if (/\.pdf$/i.test(name)) return "📄";
  if (/\.(doc|docx)$/i.test(name)) return "📝";
  if (/\.(xls|xlsx)$/i.test(name)) return "📊";
  return "📎";
}

// ─────────────────────────────────────────────────────────────
// Expiry checker
// ─────────────────────────────────────────────────────────────
function isExpired(date, endTime, time) {
  if (!date) return false;

  const end = endTime || time;

  if (!end) return false;

  return new Date(`${date}T${end}`) < new Date();
}

// ─────────────────────────────────────────────────────────────
// Meeting status
// ─────────────────────────────────────────────────────────────
function getMeetingStatus(date, startTime, endTime, now = new Date()) {
  const start = new Date(`${date}T${startTime}`);

  const end = endTime
    ? new Date(`${date}T${endTime}`)
    : new Date(start.getTime() + 60 * 60 * 1000);

  if (now < start) return "upcoming";

  if (now <= end) return "live";

  return "expired";
}

// ─────────────────────────────────────────────────────────────
// Join allowed 10 mins before
// ─────────────────────────────────────────────────────────────
function canJoinMeeting(date, startTime) {
  if (!date || !startTime) return false;

  const now = new Date();

  const meetingStart = new Date(`${date}T${startTime}`);

  const activationTime = new Date(
    meetingStart.getTime() - 10 * 60 * 1000
  );

  return now >= activationTime;
}

// ─────────────────────────────────────────────────────────────
// Employee Meetings
// ─────────────────────────────────────────────────────────────
export function EmployeeMeetings() {
  const { userProfile } = useAuth();

  const { data: allMeetings, loading } =
    useUpcomingMeetings();

  const [joining, setJoining] = useState({});
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(
      () => setNow(new Date()),
      10000
    );

    return () => clearInterval(timer);
  }, []);

  const todayStr = getTodayStr();

  // Today's meetings only
  const todayMeetings = allMeetings
    .filter(
      (m) =>
        m.date === todayStr &&
        !isExpired(m.date, m.endTime, m.time)
    )
    .sort((a, b) => a.time.localeCompare(b.time));

  async function handleJoin(meeting) {
    if (!userProfile?.uid) return;

    setJoining((p) => ({
      ...p,
      [meeting.id]: true,
    }));

    try {
      await joinMeeting(userProfile.uid, meeting.id);

      if (meeting.meetLink) {
        window.open(
          meeting.meetLink,
          "_blank",
          "noopener,noreferrer"
        );
      }
    } catch (err) {
      console.error("[EmployeeMeetings] join:", err);
    }

    setJoining((p) => ({
      ...p,
      [meeting.id]: false,
    }));
  }

  async function handleLeave() {
    if (!userProfile?.uid) return;

    await leaveMeeting(userProfile.uid);
  }

  const isInThisMeeting = (id) =>
    userProfile?.inMeeting &&
    userProfile?.currentMeetingId === id;

  return (
    <Layout navItems={EMPLOYEE_NAV} panelLabel="My Portal">
      <div className="page-header">
        <div>
          <h1 className="page-title">
            Today's Meetings
          </h1>

          <p className="page-subtitle">
            {new Date().toLocaleDateString("en-IN", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>

        <span
          className="card-badge"
          style={{
            alignSelf: "center",
            fontSize: "0.8rem",
          }}
        >
          {todayMeetings.length} scheduled today
        </span>
      </div>

      {loading ? (
        <div className="card-loading">
          Loading…
        </div>
      ) : todayMeetings.length === 0 ? (
        <div
          className="card-empty"
          style={{ marginTop: "2rem" }}
        >
          <div
            style={{
              fontSize: "2rem",
              marginBottom: "0.5rem",
            }}
          >
            📅
          </div>

          No meetings scheduled for today.
        </div>
      ) : (
        <div className="meetings-full-list">
          {todayMeetings.map((m) => {
            const expired = isExpired(
              m.date,
              m.endTime,
              m.time
            );

            const canJoin = canJoinMeeting(
              m.date,
              m.time
            );

            const inThis = isInThisMeeting(m.id);

            const inOther =
              userProfile?.inMeeting && !inThis;

            return (
              <div
                key={m.id}
                className={[
                  "meeting-card",
                  inThis
                    ? "meeting-card--active"
                    : "",
                  expired
                    ? "meeting-card--expired"
                    : "",
                ].join(" ")}
              >
                <div className="meeting-card-header">
                  <span className="meeting-card-title">
                    {m.title}
                  </span>

                  <div
                    style={{
                      display: "flex",
                      gap: "0.4rem",
                      alignItems: "center",
                    }}
                  >
                    {expired ? (
                      <span className="status-pill status-pill--gray">
                        Completed
                      </span>
                    ) : (
                      <span className="status-pill status-pill--green">
                        Live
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

                  <span>
                    👤 {m.scheduledByName}
                  </span>
                </div>

                {m.agenda && (
                  <p className="meeting-card-agenda">
                    {m.agenda}
                  </p>
                )}

                <div className="meeting-card-actions">
                  {(() => {
                    const status =
                      getMeetingStatus(
                        m.date,
                        m.time,
                        m.endTime,
                        now
                      );

                    // EXPIRED
                    if (status === "expired") {
                      return (
                        <span className="meeting-link-expired">
                          🔒 Meeting Ended
                        </span>
                      );
                    }

                    // CURRENT MEETING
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
                    if (status === "upcoming") {
                      return (
                        <button
                          className="btn-join-meeting"
                          disabled={!canJoin}
                          style={{
                            opacity: canJoin ? 1 : 0.7,
                          }}
                          onClick={() =>
                            canJoin && handleJoin(m)
                          }
                        >
                          {canJoin
                            ? "Join Meeting →"
                            : `Available at ${new Date(
                                new Date(
                                  `${m.date}T${m.time}`
                                ).getTime() -
                                  10 * 60 * 1000
                              ).toLocaleTimeString(
                                "en-IN",
                                {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                }
                              )}`}
                        </button>
                      );
                    }

                    // LIVE
                    return m.meetLink ? (
                      <button
                        className="btn-join-meeting"
                        onClick={() => handleJoin(m)}
                        disabled={
                          joining[m.id] || inOther
                        }
                        title={
                          inOther
                            ? "You're already in another meeting"
                            : ""
                        }
                      >
                        {joining[m.id]
                          ? "Joining…"
                          : "Join Meeting →"}
                      </button>
                    ) : (
                      <span
                        style={{
                          fontSize: "0.78rem",
                          color:
                            "var(--text-muted)",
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

      {/* INFO NOTE */}
      <div
        style={{
          marginTop: "1.5rem",
          padding: "0.75rem 1rem",
          background: "var(--blue-bg)",
          border: "1px solid var(--blue)",
          borderRadius: "var(--radius)",
          fontSize: "0.8rem",
          color: "var(--blue-text)",
        }}
      >
        ℹ️ Only today's meetings are shown here.
        Past and upcoming meetings are managed by
        your admin or team lead.
      </div>
    </Layout>
  );
}

// ─────────────────────────────────────────────────────────────
// Employee Announcements
// ─────────────────────────────────────────────────────────────
export function EmployeeAnnouncements() {
  const { userProfile } = useAuth();

  const { data: announcements, loading } =
    useAnnouncements("all");

  const priorityIcon = {
    high: "🔴",
    medium: "🟡",
    low: "🟢",
  };

  useEffect(() => {
    if (
      !userProfile?.uid ||
      announcements.length === 0
    )
      return;

    const uid = userProfile.uid;

    announcements.forEach((a) => {
      if (!(a.readBy || []).includes(uid)) {
        markAnnouncementRead(a.id, uid).catch(
          console.error
        );
      }
    });
  }, [announcements, userProfile?.uid]);

  return (
    <Layout navItems={EMPLOYEE_NAV} panelLabel="My Portal">
      <div className="page-header">
        <h1 className="page-title">
          Announcements
        </h1>
      </div>

      {loading ? (
        <div className="card-loading">
          Loading…
        </div>
      ) : announcements.length === 0 ? (
        <div className="card-empty">
          No announcements yet.
        </div>
      ) : (
        <div className="announcements-full-list">
          {announcements.map((a) => (
            <div
              key={a.id}
              className={`announcement-card priority-${a.priority}`}
            >
              <div className="announcement-card-header">
                <span>
                  {priorityIcon[a.priority]}{" "}
                  {a.title}
                </span>

                <span className="status-pill status-pill--gray">
                  {a.audience}
                </span>
              </div>

              <p className="announcement-card-msg">
                {a.message}
              </p>

              {(a.attachments || []).length > 0 && (
                <div className="attachment-list">
                  {a.attachments.map((att, i) =>
                    att.type?.startsWith(
                      "image/"
                    ) ? (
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
                        {fileIcon(att.name)}{" "}
                        {att.name}
                      </a>
                    )
                  )}
                </div>
              )}

              <div className="announcement-card-meta">
                <span>
                  By {a.postedByName}
                </span>

                <span>
                  {formatDate(a.createdAt)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </Layout>
  );
}

export default EmployeeMeetings;