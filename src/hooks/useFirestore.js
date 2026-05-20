// src/hooks/useFirestore.js
// ============================================================
// FIX SUMMARY:
//   1. useEffect dependency arrays are stable — no inline arrays
//      (which create new references every render and cause
//       infinite re-subscription loops).
//   2. All hooks call useState / useEffect UNCONDITIONALLY at
//      the top. Guards (if !userId) are inside useEffect bodies,
//      not before the hook calls.
//   3. Every useEffect cleanup properly returns the unsubscribe
//      function from onSnapshot.
//   4. getTodayStr() is called inside useEffect (not at hook
//      top level) so it doesn't become a stale closure dep.
// ============================================================

import { useState, useEffect } from "react";
import {
  collection,
  doc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  getDocs,
  getDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  Timestamp,
  increment,
  arrayUnion,
} from "firebase/firestore";
import { db } from "../firebase/config.js";

// ────────────────────────────────────────────────────────────
// GENERIC HOOKS
// ────────────────────────────────────────────────────────────

/**
 * Real-time listener for an entire collection with optional
 * Firestore query constraints.
 * NOTE: Pass constraints as a stable reference (e.g. useMemo)
 * if used inside a component, or pass them here as primitives.
 */
export function useCollection(collectionName, constraints = []) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Serialise constraints so we can use them as a stable dep
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const constraintKey = JSON.stringify(constraints.map((c) => c.toString()));

  useEffect(() => {
    setLoading(true);
    const q = query(collection(db, collectionName), ...constraints);
    const unsub = onSnapshot(
      q,
      (snap) => {
        setData(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
        setError(null);
      },
      (err) => {
        console.error(
          `[useCollection] ${collectionName}:`,
          err.code,
          err.message,
        );
        setError(err.message);
        setLoading(false);
      },
    );
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collectionName, constraintKey]);

  return { data, loading, error };
}

/**
 * Real-time listener for a single Firestore document.
 */
export function useDocument(collectionName, docId) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Guard inside useEffect — hook itself is always called
    if (!docId) {
      setData(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsub = onSnapshot(
      doc(db, collectionName, docId),
      (snap) => {
        setData(snap.exists() ? { id: snap.id, ...snap.data() } : null);
        setLoading(false);
        setError(null);
      },
      (err) => {
        console.error(`[useDocument] ${collectionName}/${docId}:`, err.code);
        setError(err.message);
        setLoading(false);
      },
    );
    return unsub;
  }, [collectionName, docId]);

  return { data, loading, error };
}

// ────────────────────────────────────────────────────────────
// ATTENDANCE HOOKS
// ────────────────────────────────────────────────────────────

/** Today's attendance record for a specific user. */
export function useTodayAttendance(userId) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Guard inside useEffect — this is the correct pattern
    if (!userId) {
      setData(null);
      setLoading(false);
      return;
    }

    const today = getTodayStr();
    setLoading(true);

    const q = query(
      collection(db, "attendance"),
      where("userId", "==", userId),
      where("date", "==", today)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        if (snap.empty) {
          setData(null);
        } else {
          const records = snap.docs.map((doc) => ({
            id: doc.id,
            ...doc.data(),
          }));
          // Sort by checkIn descending client-side
          records.sort((a, b) => {
            const t1 = a.checkIn?.toMillis?.() ?? 0;
            const t2 = b.checkIn?.toMillis?.() ?? 0;
            return t2 - t1;
          });
          const checkedOutRecord = records.find((r) => !!r.checkOut);
          if (checkedOutRecord) {
            setData(checkedOutRecord);
          } else {
            setData(records[0]);
          }
        }
        setLoading(false);
        setError(null);
      },
      (err) => {
        console.error("[useTodayAttendance]", err.code);
        setError(err.message);
        setLoading(false);
      },
    );

    return unsub;
  }, [userId]); // Only re-subscribe if userId changes

  return { data, loading, error };
}

/** Monthly attendance for a specific user. */
export function useMonthlyAttendance(userId, year, month) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) {
      setData([]);
      setLoading(false);
      return;
    }

    const mm = String(month).padStart(2, "0");
    const from = `${year}-${mm}-01`;
    const to = `${year}-${mm}-31`;

    setLoading(true);

    const q = query(
      collection(db, "attendance"),
      where("userId", "==", userId)
    );

    const unsub = onSnapshot(q, (snap) => {
      const records = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((d) => d.date >= from && d.date <= to);
      records.sort((a, b) => (a.date || "").localeCompare(b.date || ""));
      setData(records);
      setLoading(false);
    }, (err) => {
      console.error("[useMonthlyAttendance]", err);
      setLoading(false);
    });

    return unsub;
  }, [userId, year, month]);

  return { data, loading };
}

/** Today's attendance for ALL employees (admin/lead view). */
export function useAllTodayAttendance() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const today = getTodayStr();

    const q = query(collection(db, "attendance"), where("date", "==", today));

    const unsub = onSnapshot(q, (snap) => {
      setData(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });

    return unsub;
  }, []); // No deps — "today" is computed fresh inside the effect

  return { data, loading };
}

/**
 * useIsEmployeeOnLeave — real-time boolean for whether an employee has
 * approved leave covering today.
 */
export function useIsEmployeeOnLeave(userId) {
  const [data, setData] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) {
      setData(false);
      setLoading(false);
      return;
    }

    const today = getTodayStr();
    const q = query(
      collection(db, "leaveRequests"),
      where("userId", "==", userId),
      where("status", "==", "approved")
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const hasLeave = snap.docs.some((doc) => {
          const leave = doc.data();
          return leave.fromDate <= today && leave.toDate >= today;
        });
        setData(hasLeave);
        setLoading(false);
      },
      (err) => {
        console.error("[useIsEmployeeOnLeave]", err.code, err.message);
        setLoading(false);
      },
    );

    return unsub;
  }, [userId]);

  return { data, loading };
}

/**
 * useTodayHoliday — real-time holiday status for today's date.
 */
export function useTodayHoliday() {
  const [data, setData] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const today = getTodayStr();
    const q = query(collection(db, "holidays"), where("date", "==", today));

    const unsub = onSnapshot(
      q,
      (snap) => {
        setData(!snap.empty);
        setLoading(false);
      },
      (err) => {
        console.error("[useTodayHoliday]", err.code, err.message);
        setLoading(false);
      },
    );

    return unsub;
  }, []);

  return { data, loading };
}

/**
 * useAttendanceByDate — real-time attendance records for ANY single date.
 * @param {string} dateStr  "YYYY-MM-DD" or "" to skip the query.
 */
export function useAttendanceByDate(dateStr) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!dateStr) {
      setData([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    const q = query(
      collection(db, "attendance"),
      where("date", "==", dateStr)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        docs.sort((a, b) => {
          const t1 = a.checkIn?.toMillis?.() ?? 0;
          const t2 = b.checkIn?.toMillis?.() ?? 0;
          return t1 - t2;
        });
        setData(docs);
        setLoading(false);
      },
      (err) => {
        console.error("[useAttendanceByDate]", err.code);
        setLoading(false);
      },
    );

    return unsub;
  }, [dateStr]);

  return { data, loading };
}

/**
 * useAllMonthlyAttendance — real-time attendance for ALL employees for a full month.
 * @param {number} year   e.g. 2025
 * @param {number} month  1-12
 */
export function useAllMonthlyAttendance(year, month) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!year || !month) {
      setData([]);
      setLoading(false);
      return;
    }

    const mm = String(month).padStart(2, "0");
    const from = `${year}-${mm}-01`;
    const to = `${year}-${mm}-31`; // Firestore string compare handles month boundaries

    setLoading(true);

    const q = query(
      collection(db, "attendance"),
      where("date", ">=", from),
      where("date", "<=", to),
      orderBy("date", "asc"),
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        setData(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        console.error("[useAllMonthlyAttendance]", err.code);
        setLoading(false);
      },
    );

    return unsub;
  }, [year, month]);

  return { data, loading };
}

// ── Attendance write helpers ───────────────────────────────

// src/hooks/useFirestore.js
// ── Only the checkIn function changes — replace it with this ──────────────

export async function checkIn(
  userProfile,
  mode = "office",
  shiftStartTime = "09:00",
) {
  const userId = userProfile?.uid || userProfile?.id;
  if (!userId) {
    throw new Error("Validation Error: Missing user identifier.");
  }

  const today = getTodayStr();
  if (!today) {
    throw new Error("Validation Error: Invalid date.");
  }

  const now = Timestamp.now();

  // Weekend check
  const dayOfWeek = new Date().getDay();
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    throw new Error("Attendance is disabled on weekends.");
  }

  // Prevent double check-in
  const existing = await getDocs(
    query(
      collection(db, "attendance"),
      where("userId", "==", userId),
      where("date", "==", today),
    ),
  );
  if (!existing.empty) {
    throw new Error("You have already checked in today.");
  }

  // Late detection — based on the employee's assigned shift start time
  // Falls back to "09:00" if no shift is assigned
  const checkInDate = now.toDate();
  const [shiftHour, shiftMin] = shiftStartTime.split(":").map(Number);
  const threshold = new Date(checkInDate);
  threshold.setHours(shiftHour, shiftMin, 0, 0);

  const isLate = checkInDate > threshold;
  const lateByMins = isLate ? Math.floor((checkInDate - threshold) / 60000) : 0;

  await addDoc(collection(db, "attendance"), {
    userId: userId,
    employeeId: userProfile.employeeId || "",
    displayName: userProfile.displayName || "",
    department: userProfile.department || "",
    teamId: userProfile.teamId || null,
    date: today,
    checkIn: now,
    checkOut: null,
    hoursWorked: 0,
    status: "present",
    mode,
    isLate,
    lateByMinutes: lateByMins,
    shiftStartTime, // stored for audit / admin display
    breaks: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function checkOut(attendanceId, checkInTimestamp) {
  // Weekend check
  const dayOfWeek = new Date().getDay();
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    throw new Error("Attendance is disabled on weekends.");
  }

  const now = Timestamp.now();
  const msWorked = now.toDate() - checkInTimestamp.toDate();
  const hoursWorked = Math.round((msWorked / 3_600_000) * 100) / 100;

  await updateDoc(doc(db, "attendance", attendanceId), {
    checkOut: now,
    hoursWorked,
    status: "checked-out",
    updatedAt: serverTimestamp(),
  });
}

/**
 * startBreak — Start a break session (tea1, tea2, or lunch).
 * @param {string} attendanceId  - Attendance document ID
 * @param {string} breakType     - "tea1" | "tea2" | "lunch"
 */
export async function startBreak(attendanceId, breakType) {
  // Weekend check
  const dayOfWeek = new Date().getDay();
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    throw new Error("Attendance is disabled on weekends.");
  }

  const now = Timestamp.now();
  const breakRecord = {
    breakType,
    startTime: now,
    endTime: null,
    duration: 0,
  };

  await updateDoc(doc(db, "attendance", attendanceId), {
    breaks: arrayUnion(breakRecord),
    status: "on-break",
    updatedAt: serverTimestamp(),
  });
}

/**
 * endBreak — End the current break.
 * @param {string} attendanceId  - Attendance document ID
 */
export async function endBreak(attendanceId) {
  // Weekend check
  const dayOfWeek = new Date().getDay();
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    throw new Error("Attendance is disabled on weekends.");
  }

  const attDoc = await getDoc(doc(db, "attendance", attendanceId));
  if (!attDoc.exists()) throw new Error("Attendance record not found");

  const docData = attDoc.data();
  const breaks = docData.breaks || [];
  const activeBreakIdx = breaks.findIndex((b) => !b.endTime);

  if (activeBreakIdx === -1) throw new Error("No active break found");

  const activeBreak = breaks[activeBreakIdx];
  const now = Timestamp.now();
  const msDuration = now.toDate() - activeBreak.startTime.toDate();
  const durationMins = Math.round(msDuration / 60000);

  // Update the active break with end time
  const updatedBreaks = [...breaks];
  updatedBreaks[activeBreakIdx] = {
    ...activeBreak,
    endTime: now,
    duration: durationMins,
  };

  await updateDoc(doc(db, "attendance", attendanceId), {
    breaks: updatedBreaks,
    status: "present",
    updatedAt: serverTimestamp(),
  });
}

/**
 * isEmployeeOnLeave — Check if employee has approved leave today.
 * @param {string} userId  - Employee UID
 * @param {string} todayStr - "YYYY-MM-DD"
 * @returns {boolean}
 */
export async function isEmployeeOnLeave(userId, todayStr) {
  const leaves = await getDocs(
    query(
      collection(db, "leaveRequests"),
      where("userId", "==", userId),
      where("status", "==", "approved"),
    ),
  );

  return leaves.docs.some(
    (l) => l.data().fromDate <= todayStr && l.data().toDate >= todayStr,
  );
}

/**
 * isTodayHoliday — Check if today is a declared holiday.
 * @param {string} todayStr  - "YYYY-MM-DD"
 * @returns {boolean}
 */
export async function isTodayHoliday(todayStr) {
  const holidays = await getDocs(
    query(collection(db, "holidays"), where("date", "==", todayStr)),
  );

  return !holidays.empty;
}

// ────────────────────────────────────────────────────────────
// TASK HOOKS
// ────────────────────────────────────────────────────────────

export function normalizeStatus(status) {
  if (!status) return "PENDING";
  const s = String(status).toUpperCase().trim();
  if (s === "PENDING" || s === "TODO" || s === "TO DO") return "PENDING";
  if (s === "IN_PROGRESS" || s === "IN PROGRESS" || s === "PROGRESS") return "IN_PROGRESS";
  if (s === "COMPLETED" || s === "DONE" || s === "COMPLETE") return "COMPLETED";
  if (s === "BLOCKED") return "BLOCKED";
  return "PENDING"; // Fallback
}

/** Tasks assigned TO a specific employee. */
export function useMyTasks(userId) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) {
      setData([]);
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, "tasks"),
      where("assignedTo", "==", userId),
      orderBy("createdAt", "desc"),
    );

    const unsub = onSnapshot(q, (snap) => {
      setData(snap.docs.map((d) => {
        const raw = d.data();
        return { id: d.id, ...raw, status: normalizeStatus(raw.status) };
      }));
      setLoading(false);
    });

    return unsub;
  }, [userId]);

  return { data, loading };
}

/** All tasks where teamId matches a lead's UID. */
export function useTeamTasks(leadId) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!leadId) {
      setData([]);
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, "tasks"),
      where("teamId", "==", leadId),
      orderBy("createdAt", "desc"),
    );

    const unsub = onSnapshot(q, (snap) => {
      setData(snap.docs.map((d) => {
        const raw = d.data();
        return { id: d.id, ...raw, status: normalizeStatus(raw.status) };
      }));
      setLoading(false);
    });

    return unsub;
  }, [leadId]);

  return { data, loading };
}

/** All tasks in the org (admin view). */
export function useAllTasks() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, "tasks"), orderBy("createdAt", "desc"));

    const unsub = onSnapshot(q, (snap) => {
      setData(snap.docs.map((d) => {
        const raw = d.data();
        return { id: d.id, ...raw, status: normalizeStatus(raw.status) };
      }));
      setLoading(false);
    });

    return unsub;
  }, []);

  return { data, loading };
}

// ── Task write helpers ─────────────────────────────────────

export async function createTask({
  title,
  description,
  assignedTo,
  assignedToName,
  assignedBy,
  assignedByName,
  teamId,
  department,
  priority,
  deadline,
}) {
  await addDoc(collection(db, "tasks"), {
    title,
    description: description || "",
    assignedTo,
    assignedToName,
    assignedBy,
    assignedByName,
    teamId,
    department,
    priority: priority || "medium",
    status: "PENDING",
    deadline: Timestamp.fromDate(new Date(deadline)),
    completedAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function updateTaskStatus(taskId, status) {
  const normalized = normalizeStatus(status);
  const updates = { status: normalized, updatedAt: serverTimestamp() };
  if (normalized === "COMPLETED") updates.completedAt = serverTimestamp();
  await updateDoc(doc(db, "tasks", taskId), updates);
}

// ────────────────────────────────────────────────────────────
// MEETING HOOKS
// ────────────────────────────────────────────────────────────

/**
 * useTodayMeetings — realtime listener for TODAY'S meetings ONLY.
 *
 * Key design decisions:
 *  • Queries date == today (string "YYYY-MM-DD") — no future/past leakage.
 *  • Meetings are stored with field `time` (HH:mm) by AdminMeetings.
 *  • `endTime` is computed from `time + duration` if not stored.
 *  • Client-side tick every 60 s re-filters expired meetings from
 *    the list so the dashboard updates automatically when time passes.
 *
 * Returns:
 *   activeMeetings  — today's meetings where end time has NOT passed
 *   allTodayMeetings — every meeting today (for meeting pages)
 *   loading
 */
export function useTodayMeetings() {
  const [raw, setRaw] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  // Subscribe to today's meetings in Firestore (date == today, exact match)
  // Sorted client-side to prevent composite index failed-precondition errors
  useEffect(() => {
    const today = getTodayStr();
    const q = query(
      collection(db, "meetings"),
      where("date", "==", today)
    );
    const unsub = onSnapshot(q, (snap) => {
      const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      docs.sort((a, b) => (a.time || "").localeCompare(b.time || ""));
      setRaw(docs);
      setLoading(false);
    }, (err) => {
      console.error("[useTodayMeetings]", err);
      setLoading(false);
    });
    return unsub;
  }, []);

  // Tick every 30 seconds so expired meetings are removed without refresh
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  // Derive active meetings (end time not yet passed)
  const now = new Date();
  const allTodayMeetings = raw.map((m) => {
    // Normalise end time: prefer stored endTime, otherwise compute from time+duration
    const endTimeStr =
      m.endTime ||
      (m.duration && m.time
        ? calculateEndTime(m.time, m.duration)
        : m.time);
    return { ...m, _endTimeStr: endTimeStr };
  });

  const activeMeetings = allTodayMeetings
    .filter((m) => {
      if (!m.date || !m._endTimeStr) return true; // Guard: show if missing fields
      return new Date(`${m.date}T${m._endTimeStr}`) > now;
    })
    .sort((a, b) => (a.time || "").localeCompare(b.time || ""));

  // Keep backward compat alias so existing code using useUpcomingMeetings still works
  return {
    data: activeMeetings,       // active (not-yet-expired) today meetings
    allTodayMeetings,           // all today meetings incl. expired
    loading,
    _tick: tick,                // consumed internally
  };
}

/**
 * useUpcomingMeetings — backward-compatible alias for useTodayMeetings.
 * Existing pages (AdminDashboard, EmployeeDashboard) call this.
 * Now returns ONLY today's active meetings instead of all future ones.
 */
export function useUpcomingMeetings() {
  return useTodayMeetings();
}

/**
 * useAllMeetings — all meetings (for admin/lead scheduling pages).
 * Fetches full history without a date filter.
 * Simplified query without composite index: only orderBy("date", "desc")
 */
export function useAllMeetings() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(
      collection(db, "meetings"),
      orderBy("date", "desc"),
      limit(200),
    );
    const unsub = onSnapshot(q, (snap) => {
      const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      docs.sort((a, b) => {
        const d1 = b.date || "";
        const d2 = a.date || "";
        const c = d1.localeCompare(d2);
        if (c !== 0) return c;
        return (b.time || "").localeCompare(a.time || "");
      });
      setData(docs);
      setLoading(false);
    }, (err) => {
      console.error("[useAllMeetings]", err);
      setLoading(false);
    });
    return unsub;
  }, []);

  return { data, loading };
}

/**
 * calculateEndTime — adds duration (mins) to HH:mm start time.
 * returns "HH:mm"
 */
export function calculateEndTime(startTime, durationMins) {
  if (!startTime) return "";
  if (!durationMins) return startTime;
  const [h, m] = startTime.split(":").map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  d.setMinutes(d.getMinutes() + parseInt(durationMins, 10));
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export async function scheduleMeeting({
  title,
  agenda,
  scheduledBy,
  scheduledByName,
  date,
  time,
  duration = 60,
  meetLink,
  audience,
}) {
  const endTime = calculateEndTime(time, duration);
  await addDoc(collection(db, "meetings"), {
    title,
    agenda: agenda || "",
    scheduledBy,
    scheduledByName,
    date,
    time,
    duration: parseInt(duration, 10),
    endTime,
    meetLink: meetLink || "",
    audience: audience || "all",
    status: "upcoming",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

// ────────────────────────────────────────────────────────────
// ANNOUNCEMENT HOOKS
// ────────────────────────────────────────────────────────────

/**
 * Real-time announcements.
 * audienceFilter: if provided, returns docs where audience is
 * that value OR "all". Pass null for admin (see all).
 */
export function useAnnouncements(audience = "all") {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);

    const q = query(
      collection(db, "announcements"),
      orderBy("createdAt", "desc")
    );

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const rows = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data(),

          // Ensure attachments always exist
          attachments: Array.isArray(docSnap.data().attachments)
            ? docSnap.data().attachments
            : [],
        }));

        // Audience filtering
        const filtered =
          audience === "all"
            ? rows
            : rows.filter(
                (a) =>
                  a.audience === "all" ||
                  a.audience === audience
              );

        setData(filtered);
        setLoading(false);
      },
      (err) => {
        console.error("[useAnnouncements]", err);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [audience]);

  return {
    data,
    loading,
  };
}

// PATCH for src/hooks/useFirestore.js
// Replace the existing postAnnouncement function with this version
// so it returns the new document reference (needed for attachment upload).

// Also add markAnnouncementRead below it.

export async function postAnnouncement({
  title,
  message,
  priority,
  audience,
  postedBy,
  postedByName,
  teamId,
  attachments = [],
}) {
  const ref = await addDoc(collection(db, "announcements"), {
    title,
    message,
    priority: priority || "medium",
    audience: audience || "all",
    postedBy,
    postedByName,
    teamId: teamId || null,
    readBy: [],
    attachments, // ← new field
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref; // ← returns { id, ... }
}

/**
 * markAnnouncementRead — add userId to readBy array.
 * Safe to call multiple times (arrayUnion is idempotent).
 */
export async function markAnnouncementRead(announcementId, userId) {
  await updateDoc(doc(db, "announcements", announcementId), {
    readBy: arrayUnion(userId),
    updatedAt: serverTimestamp(),
  });
}
// ────────────────────────────────────────────────────────────
// USER HOOKS
// ────────────────────────────────────────────────────────────

/** All users ordered by name — used by admin. */
export function useAllUsers() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, "users"), orderBy("displayName", "asc"));

    const unsub = onSnapshot(q, (snap) => {
      setData(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });

    return unsub;
  }, []);

  return { data, loading };
}

/** Team members under a specific lead. */
export function useTeamMembers(leadId) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!leadId) {
      setData([]);
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, "users"),
      where("teamId", "==", leadId),
      orderBy("displayName", "asc"),
    );

    const unsub = onSnapshot(q, (snap) => {
      setData(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });

    return unsub;
  }, [leadId]);

  return { data, loading };
}

// ────────────────────────────────────────────────────────────
// LEAVE REQUEST HOOKS
// ────────────────────────────────────────────────────────────

export function useMyLeaveRequests(userId) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) {
      setData([]);
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, "leaveRequests"),
      where("userId", "==", userId),
      orderBy("createdAt", "desc"),
    );

    const unsub = onSnapshot(q, (snap) => {
      setData(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });

    return unsub;
  }, [userId]);

  return { data, loading };
}

export function useTeamLeaveRequests(leadId) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!leadId) {
      setData([]);
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, "leaveRequests"),
      where("teamLeadId", "==", leadId),
      where("status", "==", "pending_lead"),
      orderBy("createdAt", "desc"),
    );

    const unsub = onSnapshot(q, (snap) => {
      setData(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });

    return unsub;
  }, [leadId]);

  return { data, loading };
}

/** All leave requests for a team (not just pending) */
export function useTeamLeaves(leadId) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!leadId) {
      setData([]);
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, "leaveRequests"),
      where("teamLeadId", "==", leadId),
      orderBy("createdAt", "desc"),
    );

    const unsub = onSnapshot(q, (snap) => {
      setData(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });

    return unsub;
  }, [leadId]);

  return { data, loading };
}

/**
 * Centralized logic to determine the initial status of a leave request
 */
export function getInitialLeaveStatus(user) {
  const role = (user?.role || "").toLowerCase();
  const leadId = user?.teamLeadId || user?.teamId || "";

  console.log("[LeaveRouting] Validating status for:", {
    role,
    teamLeadId: user?.teamLeadId,
    teamId: user?.teamId,
    leadId,
  });

  if (role === "admin") {
    return "approved";
  }

  if (role === "lead" || role === "team_lead") {
    console.log("[LeaveRouting] Result: PENDING_ADMIN (is Lead)");
    return "pending_admin";
  }

  if (!leadId || leadId === "" || leadId === "null" || leadId === "undefined") {
    console.log("[LeaveRouting] Result: PENDING_ADMIN (no Team Lead)");
    return "pending_admin";
  }

  console.log("[LeaveRouting] Result: PENDING_LEAD");
  return "pending_lead";
}

export function useAllLeaveRequests() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(
      collection(db, "leaveRequests"),
      orderBy("createdAt", "desc"),
    );

    const unsub = onSnapshot(q, (snap) => {
      setData(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });

    return unsub;
  }, []);

  return { data, loading };
}

export async function submitLeaveRequest(
  userProfile,
  { leaveType, fromDate, toDate, reason, handoverTo, handoverToName },
) {
  const from = new Date(fromDate);
  const to = new Date(toDate);
  const totalDays = Math.ceil((to - from) / 86_400_000) + 1;

  // 🔹 CENTRALIZED ROLE-BASED LEAVE ROUTING
  const status = getInitialLeaveStatus(userProfile);

  const teamLeadId = userProfile.teamLeadId || userProfile.teamId || null;

  console.log("[LeaveSubmission] Creating request:", {
    role: userProfile.role,
    teamLeadId,
    generatedStatus: status,
  });

  await addDoc(collection(db, "leaveRequests"), {
    userId: userProfile.uid,
    employeeId: userProfile.employeeId || "",
    employeeName: userProfile.displayName || "", // user requested
    displayName: userProfile.displayName || "", // compatibility
    role: userProfile.role || "employee", // user requested
    department: userProfile.department || "",
    teamId: teamLeadId, // compatibility
    teamLeadId: teamLeadId, // user requested
    leaveType,
    fromDate,
    toDate,
    totalDays,
    reason,
    handoverTo: handoverTo || null,
    handoverToName: handoverToName || "",
    status,
    reviewedBy: null,
    reviewNote: "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // If auto-approved (Admin), deduct balance immediately
  if (status === "approved") {
    await deductLeaveBalance(userProfile.uid, leaveType, totalDays);
  }
}

export async function reviewLeaveRequest(
  requestId,
  status,
  reviewedBy,
  reviewNote = "",
) {
  await updateDoc(doc(db, "leaveRequests", requestId), {
    status,
    reviewedBy,
    reviewNote,
    updatedAt: serverTimestamp(),
  });
}

export async function deductLeaveBalance(userId, leaveType, days) {
  await updateDoc(doc(db, "users", userId), {
    [`leaveBalance.${leaveType}`]: increment(-days),
    updatedAt: serverTimestamp(),
  });
}

// ────────────────────────────────────────────────────────────
// ORG SETTINGS
// ────────────────────────────────────────────────────────────

export function useOrgSettings() {
  return useDocument("orgSettings", "config");
}
// ────────────────────────────────────────────────────────────
// MEETING STATUS HELPERS
// ────────────────────────────────────────────────────────────

export async function joinMeeting(userId, meetingId) {
  await updateDoc(doc(db, "users", userId), {
    inMeeting: true,
    currentMeetingId: meetingId,
    updatedAt: serverTimestamp(),
  });
}

export async function leaveMeeting(userId) {
  await updateDoc(doc(db, "users", userId), {
    inMeeting: false,
    currentMeetingId: null,
    updatedAt: serverTimestamp(),
  });
}
// ────────────────────────────────────────────────────────────
// UTILITY FUNCTIONS (pure — no hooks)
// ────────────────────────────────────────────────────────────

/** Returns today's date as "YYYY-MM-DD" in local time. */
export function getTodayStr() {
  const d = new Date();
  const yy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/** Format a Firestore Timestamp (or Date) to "09:30 AM". */
export function formatTime(timestamp) {
  if (!timestamp) return "—";
  const d = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

/** Format a Firestore Timestamp to "15 Apr 2025". */
export function formatDate(timestamp) {
  if (!timestamp) return "—";
  const d = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// ────────────────────────────────────────────────────────────
// TEAM-SCOPED HOOKS (Lead panel — avoids full-org fetches)
// ────────────────────────────────────────────────────────────

/**
 * useTeamTodayAttendance — today's attendance ONLY for a given
 * set of memberIds.  Replaces useAllTodayAttendance in LeadContext
 * so we stop fetching the entire org's attendance on every lead login.
 *
 * memberIds: string[]  — uid list from useTeamMembers
 * Firestore `in` supports up to 30 values; teams are normally < 30.
 */
export function useTeamTodayAttendance(memberIds) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  // Stable key so the effect only re-runs when the actual ids change
  const idsKey = [...memberIds].sort().join(",");

  useEffect(() => {
    if (!memberIds || memberIds.length === 0) {
      setData([]);
      setLoading(false);
      return;
    }

    const today = getTodayStr();

    // Firestore `in` clause — chunk to 30 just in case
    const chunks = [];
    for (let i = 0; i < memberIds.length; i += 30) {
      chunks.push(memberIds.slice(i, i + 30));
    }

    const allDocs = {};
    let settled = 0;
    const unsubs = chunks.map((chunk) => {
      const q = query(
        collection(db, "attendance"),
        where("userId", "in", chunk),
        where("date", "==", today),
      );
      return onSnapshot(q, (snap) => {
        snap.docs.forEach((d) => { allDocs[d.id] = { id: d.id, ...d.data() }; });
        settled++;
        if (settled >= chunks.length) {
          setData(Object.values(allDocs));
          setLoading(false);
        }
      });
    });

    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  return { data, loading };
}

/**
 * useTeamMonthlyAttendance — monthly attendance scoped to a team.
 * Used in LeadAnalytics instead of useAllMonthlyAttendance.
 */
export function useTeamMonthlyAttendance(memberIds, year, month) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  const idsKey = [...memberIds].sort().join(",");

  useEffect(() => {
    if (!memberIds || memberIds.length === 0 || !year || !month) {
      setData([]);
      setLoading(false);
      return;
    }

    const mm = String(month).padStart(2, "0");
    const from = `${year}-${mm}-01`;
    const to   = `${year}-${mm}-31`;

    const chunks = [];
    for (let i = 0; i < memberIds.length; i += 30) {
      chunks.push(memberIds.slice(i, i + 30));
    }

    const allDocs = {};
    let settled = 0;
    const unsubs = chunks.map((chunk) => {
      const q = query(
        collection(db, "attendance"),
        where("userId", "in", chunk),
        where("date", ">=", from),
        where("date", "<=", to)
      );
      return onSnapshot(q, (snap) => {
        snap.docs.forEach((d) => { allDocs[d.id] = { id: d.id, ...d.data() }; });
        settled++;
        if (settled >= chunks.length) {
          const docsList = Object.values(allDocs);
          docsList.sort((a, b) => (a.date || "").localeCompare(b.date || ""));
          setData(docsList);
          setLoading(false);
        }
      });
    });

    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey, year, month]);

  return { data, loading };
}

// ────────────────────────────────────────────────────────────
// DEPARTMENT HOOKS & ACTIONS
// ────────────────────────────────────────────────────────────

/**
 * Real-time listener for the departments collection.
 * Syncs active status and allows real-time dynamic additions/removals.
 */
export function useDepartments() {
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, "departments"), orderBy("name", "asc"));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setDepartments(list);
        setLoading(false);
      },
      (err) => {
        console.error("[useDepartments] error:", err);
        setLoading(false);
      }
    );
    return unsub;
  }, []);

  return { departments, loading };
}

/** Adds a new department to Firestore. */
export async function addDepartment(name) {
  if (!name || !name.trim()) throw new Error("Department name is required.");
  await addDoc(collection(db, "departments"), {
    name: name.trim(),
    active: true,
    createdAt: serverTimestamp(),
  });
}

/** Toggles active status of a department. */
export async function toggleDepartmentActive(deptId, active) {
  if (!deptId) throw new Error("Department ID is required.");
  const ref = doc(db, "departments", deptId);
  await updateDoc(ref, {
    active: !!active,
    updatedAt: serverTimestamp(),
  });
}

/** Deletes a department from Firestore. */
export async function deleteDepartment(deptId) {
  if (!deptId) throw new Error("Department ID is required.");
  const ref = doc(db, "departments", deptId);
  await deleteDoc(ref);
}

