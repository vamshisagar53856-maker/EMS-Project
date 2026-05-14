// src/context/MeetingContext.jsx

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import {
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  getDocs,
  startAfter,
  updateDoc,
  doc,
  arrayUnion,
  arrayRemove,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase/config";

// ── Context ────────────────────────────────────
const MeetingContext = createContext(null);

export function useMeeting() {
  const ctx = useContext(MeetingContext);
  if (!ctx) throw new Error("useMeeting must be used inside <MeetingProvider>");
  return ctx;
}

// ── Provider ───────────────────────────────────
export function MeetingProvider({ children }) {
  // Today's meetings - realtime for dashboards
  const [todayMeetings, setTodayMeetings] = useState([]);
  const [todayMeetingsLoading, setTodayMeetingsLoading] = useState(true);

  // Upcoming meetings - realtime for notifications
  const [upcomingMeetings, setUpcomingMeetings] = useState([]);
  const [upcomingLoading, setUpcomingLoading] = useState(true);

  // All meetings - paginated for admin/lead views
  const [allMeetings, setAllMeetings] = useState([]);
  const [allMeetingsLoading, setAllMeetingsLoading] = useState(false);
  const [allMeetingsHasMore, setAllMeetingsHasMore] = useState(true);
  const [allMeetingsLastDoc, setAllMeetingsLastDoc] = useState(null);

  // User meetings - for employees
  const [userMeetings, setUserMeetings] = useState([]);
  const [userMeetingsLoading, setUserMeetingsLoading] = useState(true);

  // ── Helper functions ─────────────────────────
  const getTodayStr = () => {
    const today = new Date();
    return today.toISOString().split("T")[0];
  };

  // ── Optimistic update functions ─────────────────────────
  const optimisticJoinMeeting = useCallback(async (meetingId, userId) => {
    // Optimistically add user to attendees
    setTodayMeetings((prev) =>
      prev.map((meeting) => {
        if (meeting.id === meetingId) {
          return {
            ...meeting,
            attendees: [...(meeting.attendees || []), userId],
            updatedAt: serverTimestamp(),
          };
        }
        return meeting;
      }),
    );

    setUpcomingMeetings((prev) =>
      prev.map((meeting) => {
        if (meeting.id === meetingId) {
          return {
            ...meeting,
            attendees: [...(meeting.attendees || []), userId],
            updatedAt: serverTimestamp(),
          };
        }
        return meeting;
      }),
    );

    try {
      await updateDoc(doc(db, "meetings", meetingId), {
        attendees: arrayUnion(userId),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      // Rollback
      setTodayMeetings((prev) =>
        prev.map((meeting) => {
          if (meeting.id === meetingId) {
            return {
              ...meeting,
              attendees: (meeting.attendees || []).filter(
                (id) => id !== userId,
              ),
            };
          }
          return meeting;
        }),
      );

      setUpcomingMeetings((prev) =>
        prev.map((meeting) => {
          if (meeting.id === meetingId) {
            return {
              ...meeting,
              attendees: (meeting.attendees || []).filter(
                (id) => id !== userId,
              ),
            };
          }
          return meeting;
        }),
      );
      throw error;
    }
  }, []);

  const optimisticLeaveMeeting = useCallback(async (meetingId, userId) => {
    // Optimistically remove user from attendees
    setTodayMeetings((prev) =>
      prev.map((meeting) => {
        if (meeting.id === meetingId) {
          return {
            ...meeting,
            attendees: (meeting.attendees || []).filter((id) => id !== userId),
            updatedAt: serverTimestamp(),
          };
        }
        return meeting;
      }),
    );

    setUpcomingMeetings((prev) =>
      prev.map((meeting) => {
        if (meeting.id === meetingId) {
          return {
            ...meeting,
            attendees: (meeting.attendees || []).filter((id) => id !== userId),
            updatedAt: serverTimestamp(),
          };
        }
        return meeting;
      }),
    );

    try {
      await updateDoc(doc(db, "meetings", meetingId), {
        attendees: arrayRemove(userId),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      // Rollback
      setTodayMeetings((prev) =>
        prev.map((meeting) => {
          if (meeting.id === meetingId) {
            return {
              ...meeting,
              attendees: [...(meeting.attendees || []), userId],
            };
          }
          return meeting;
        }),
      );

      setUpcomingMeetings((prev) =>
        prev.map((meeting) => {
          if (meeting.id === meetingId) {
            return {
              ...meeting,
              attendees: [...(meeting.attendees || []), userId],
            };
          }
          return meeting;
        }),
      );
      throw error;
    }
  }, []);

  // ── Today's meetings listener (single realtime subscription) ──
  useEffect(() => {
    const today = getTodayStr();
    const q = query(
      collection(db, "meetings"),
      where("date", "==", today),
      orderBy("startTime", "asc"),
    );

    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setTodayMeetings(data);
      setUpcomingMeetings(data); // Same data for both
      setTodayMeetingsLoading(false);
      setUpcomingLoading(false);
    });

    return unsub;
  }, []);

  // ── Load all meetings (paginated, one-time fetch) ──
  const loadAllMeetings = useCallback(
    async (reset = false) => {
      if (reset) {
        setAllMeetings([]);
        setAllMeetingsLastDoc(null);
        setAllMeetingsHasMore(true);
      }

      setAllMeetingsLoading(true);

      let q = query(
        collection(db, "meetings"),
        orderBy("date", "desc"),
        orderBy("startTime", "desc"),
        limit(20), // Load 20 at a time
      );

      if (!reset && allMeetingsLastDoc) {
        q = query(q, startAfter(allMeetingsLastDoc));
      }

      try {
        const snap = await getDocs(q);
        const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

        if (reset) {
          setAllMeetings(data);
        } else {
          setAllMeetings((prev) => [...prev, ...data]);
        }

        setAllMeetingsLastDoc(snap.docs[snap.docs.length - 1] || null);
        setAllMeetingsHasMore(snap.docs.length === 20);
      } catch (error) {
        console.error("Error loading all meetings:", error);
      } finally {
        setAllMeetingsLoading(false);
      }
    },
    [allMeetingsLastDoc],
  );

  // ── User meetings listener ──
  const subscribeToUserMeetings = useCallback((userId) => {
    if (!userId) {
      setUserMeetings([]);
      setUserMeetingsLoading(false);
      return () => {};
    }

    setUserMeetingsLoading(true);
    const today = getTodayStr();

    const q = query(
      collection(db, "meetings"),
      where("participants", "array-contains", userId),
      where("date", "==", today),
      orderBy("date", "asc"),
      orderBy("startTime", "asc"),
    );

    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setUserMeetings(data);
      setUserMeetingsLoading(false);
    });

    return unsub;
  }, []);

  // ── Context value ────────────────────────────
  const value = React.useMemo(
    () => ({
      // Today's meetings (realtime)
      todayMeetings,
      todayMeetingsLoading,

      // Upcoming meetings (realtime)
      upcomingMeetings,
      upcomingLoading,

      // All meetings (paginated)
      allMeetings,
      allMeetingsLoading,
      allMeetingsHasMore,
      loadAllMeetings,

      // User meetings (realtime when subscribed)
      userMeetings,
      userMeetingsLoading,
      subscribeToUserMeetings,

      // Optimistic write operations
      joinMeeting: optimisticJoinMeeting,
      leaveMeeting: optimisticLeaveMeeting,
    }),
    [
      todayMeetings,
      todayMeetingsLoading,
      upcomingMeetings,
      upcomingLoading,
      allMeetings,
      allMeetingsLoading,
      allMeetingsHasMore,
      loadAllMeetings,
      userMeetings,
      userMeetingsLoading,
      subscribeToUserMeetings,
      optimisticJoinMeeting,
      optimisticLeaveMeeting,
    ],
  );

  return (
    <MeetingContext.Provider value={value}>{children}</MeetingContext.Provider>
  );
}
