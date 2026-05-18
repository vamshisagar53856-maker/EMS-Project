// src/utils/meetings.js
// ============================================================
// SHARED TODAY FILTER & LIFECYCLE LOGIC FOR MEETINGS
// ============================================================

/** Returns today's date as "YYYY-MM-DD" in local time. */
export function getTodayStr() {
  const d = new Date();
  const yy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/** Calculate meeting end time (HH:mm) given start time and duration (mins) */
export function calculateEndTime(startTime, durationMins) {
  if (!startTime) return "";
  if (!durationMins) return startTime;
  const [h, m] = startTime.split(":").map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  d.setMinutes(d.getMinutes() + parseInt(durationMins, 10));
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Helper to check if a user has joined the meeting */
export function isUserJoined(meeting, userProfile) {
  const userId = userProfile?.uid || userProfile?.id;
  if (!userId) return false;
  
  if (meeting.attendees && Array.isArray(meeting.attendees) && meeting.attendees.includes(userId)) {
    return true;
  }
  if (userProfile?.currentMeetingId === meeting.id) {
    return true;
  }
  return false;
}

/** Determine the automatic meeting lifecycle state */
export function getMeetingState(meeting, userProfile) {
  const today = getTodayStr();
  
  if (meeting.date !== today) {
    if (meeting.date < today) {
      return isUserJoined(meeting, userProfile) ? "COMPLETED" : "MISSED";
    }
    return "UPCOMING";
  }

  const now = new Date();
  const startTimeStr = meeting.time;
  const endTimeStr = meeting.endTime || calculateEndTime(meeting.time, meeting.duration || 60);

  const start = new Date(`${meeting.date}T${startTimeStr}`);
  const end = new Date(`${meeting.date}T${endTimeStr}`);

  // UPCOMING: IF current time < startTime - 10 mins
  const upcomingThreshold = new Date(start.getTime() - 10 * 60 * 1000);
  if (now < upcomingThreshold) {
    return "UPCOMING";
  }

  // LIVE: IF current time >= startTime - 10 mins AND current time <= endTime
  if (now >= upcomingThreshold && now <= end) {
    return "LIVE";
  }

  // IF endTime passed
  return isUserJoined(meeting, userProfile) ? "COMPLETED" : "MISSED";
}

/** Determine if a meeting is visible to a given employee based on role and audience */
export function isEmployeeVisible(meeting, userProfile) {
  if (!userProfile) return false;
  
  const role = (userProfile.role || "").toLowerCase();
  if (role === "admin") return true;

  const userId = userProfile.uid || userProfile.id;
  const empId = userProfile.employeeId;
  const dept = userProfile.department;
  const teamId = userProfile.teamId || userProfile.teamLeadId;

  // 1. If user scheduled the meeting
  if (meeting.scheduledBy === userId) return true;

  // 2. employeeId or userId exists in participants array
  if (meeting.participants && Array.isArray(meeting.participants)) {
    if (userId && meeting.participants.includes(userId)) return true;
    if (empId && meeting.participants.includes(empId)) return true;
  }

  // 3. audience === ALL
  const audience = (meeting.audience || "").toLowerCase();
  if (audience === "all") return true;

  // 4. Team lead check
  if (audience === "leads" && (role === "lead" || role === "team_lead")) {
    return true;
  }

  // 5. employee belongs to assigned department/team
  if (dept && audience === dept.toLowerCase()) return true;
  if (teamId && (meeting.audience || "").toLowerCase() === teamId.toLowerCase()) return true;

  return false;
}

/**
 * Centralized getTodaysMeetings filter.
 * STRICT RULE: Only show meetings where meeting.date === today.
 * Do NOT show: yesterday meetings, tomorrow meetings, future meetings, old completed meetings.
 */
export function getTodaysMeetings(meetings, userProfile) {
  const today = getTodayStr();
  return (meetings || [])
    .filter((m) => {
      // 1. Date must be exactly today
      if (m.date !== today) return false;

      // 2. Participant/audience visibility check
      if (!isEmployeeVisible(m, userProfile)) return false;

      // 3. Exclude completed/missed meetings (where endTime has passed)
      const state = getMeetingState(m, userProfile);
      if (state === "COMPLETED" || state === "MISSED") return false;

      return true;
    })
    .sort((a, b) => (a.time || "").localeCompare(b.time || ""));
}
