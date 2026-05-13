// src/context/AttendanceContext.jsx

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
  Timestamp,
} from "firebase/firestore";
import { db } from "../firebase/config";

// ── Context ────────────────────────────────────
const AttendanceContext = createContext(null);

export function useAttendance() {
  const ctx = useContext(AttendanceContext);
  if (!ctx)
    throw new Error("useAttendance must be used inside <AttendanceProvider>");
  return ctx;
}

// ── Provider ───────────────────────────────────
export function AttendanceProvider({ children }) {
  // Today's attendance - realtime for dashboards
  const [todayAttendance, setTodayAttendance] = useState([]);
  const [todayLoading, setTodayLoading] = useState(true);

  // Monthly attendance - paginated for analytics
  const [monthlyAttendance, setMonthlyAttendance] = useState([]);
  const [monthlyLoading, setMonthlyLoading] = useState(false);
  const [monthlyHasMore, setMonthlyHasMore] = useState(true);
  const [lastDoc, setLastDoc] = useState(null);

  // Individual user attendance - realtime for current user
  const [userAttendance, setUserAttendance] = useState([]);
  const [userAttendanceLoading, setUserAttendanceLoading] = useState(true);

  // ── Helper functions ─────────────────────────
  const getTodayStr = () => {
    const today = new Date();
    return today.toISOString().split("T")[0];
  };

  const getMonthRange = (year, month) => {
    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 0);
    return {
      start: start.toISOString().split("T")[0],
      end: end.toISOString().split("T")[0],
    };
  };

  // ── Today's attendance listener (single realtime subscription) ──
  useEffect(() => {
    const today = getTodayStr();
    const q = query(collection(db, "attendance"), where("date", "==", today));

    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setTodayAttendance(data);
      setTodayLoading(false);
    });

    return unsub;
  }, []);

  // ── Load monthly attendance (paginated, one-time fetch) ──
  const loadMonthlyAttendance = useCallback(
    async (year, month, reset = false) => {
      if (reset) {
        setMonthlyAttendance([]);
        setLastDoc(null);
        setMonthlyHasMore(true);
      }

      setMonthlyLoading(true);
      const { start, end } = getMonthRange(year, month);

      let q = query(
        collection(db, "attendance"),
        where("date", ">=", start),
        where("date", "<=", end),
        orderBy("date", "desc"),
        limit(50), // Load 50 at a time
      );

      if (!reset && lastDoc) {
        q = query(q, startAfter(lastDoc));
      }

      try {
        const snap = await getDocs(q);
        const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

        if (reset) {
          setMonthlyAttendance(data);
        } else {
          setMonthlyAttendance((prev) => [...prev, ...data]);
        }

        setLastDoc(snap.docs[snap.docs.length - 1] || null);
        setMonthlyHasMore(snap.docs.length === 50);
      } catch (error) {
        console.error("Error loading monthly attendance:", error);
      } finally {
        setMonthlyLoading(false);
      }
    },
    [lastDoc],
  );

  // ── User attendance listener ──
  const subscribeToUserAttendance = useCallback((userId) => {
    if (!userId) {
      setUserAttendance([]);
      setUserAttendanceLoading(false);
      return () => {};
    }

    setUserAttendanceLoading(true);
    const q = query(
      collection(db, "attendance"),
      where("userId", "==", userId),
      orderBy("date", "desc"),
      limit(30), // Last 30 days
    );

    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setUserAttendance(data);
      setUserAttendanceLoading(false);
    });

    return unsub;
  }, []);

  // ── Context value ────────────────────────────
  const value = React.useMemo(
    () => ({
      // Today's attendance (realtime)
      todayAttendance,
      todayLoading,

      // Monthly attendance (paginated)
      monthlyAttendance,
      monthlyLoading,
      monthlyHasMore,
      loadMonthlyAttendance,

      // User attendance (realtime when subscribed)
      userAttendance,
      userAttendanceLoading,
      subscribeToUserAttendance,
    }),
    [
      todayAttendance,
      todayLoading,
      monthlyAttendance,
      monthlyLoading,
      monthlyHasMore,
      loadMonthlyAttendance,
      userAttendance,
      userAttendanceLoading,
      subscribeToUserAttendance,
    ],
  );

  return (
    <AttendanceContext.Provider value={value}>
      {children}
    </AttendanceContext.Provider>
  );
}
