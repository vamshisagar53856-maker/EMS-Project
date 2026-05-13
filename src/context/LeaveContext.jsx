// src/context/LeaveContext.jsx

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
} from "firebase/firestore";
import { db } from "../firebase/config";

// ── Context ────────────────────────────────────
const LeaveContext = createContext(null);

export function useLeave() {
  const ctx = useContext(LeaveContext);
  if (!ctx) throw new Error("useLeave must be used inside <LeaveProvider>");
  return ctx;
}

// ── Provider ───────────────────────────────────
export function LeaveProvider({ children }) {
  // Pending leave requests - realtime for approvals
  const [pendingRequests, setPendingRequests] = useState([]);
  const [pendingLoading, setPendingLoading] = useState(true);

  // Approved leaves for today - realtime dashboard counter
  const [todayApprovedLeavesCount, setTodayApprovedLeavesCount] = useState(0);
  const [todayApprovedLeavesLoading, setTodayApprovedLeavesLoading] =
    useState(true);

  // All leave requests - paginated for admin/lead views
  const [allRequests, setAllRequests] = useState([]);
  const [allRequestsLoading, setAllRequestsLoading] = useState(false);
  const [allRequestsHasMore, setAllRequestsHasMore] = useState(true);
  const [allRequestsLastDoc, setAllRequestsLastDoc] = useState(null);

  // Team leave requests - for leads
  const [teamRequests, setTeamRequests] = useState([]);
  const [teamRequestsLoading, setTeamRequestsLoading] = useState(true);

  // User leave requests - for employees
  const [userRequests, setUserRequests] = useState([]);
  const [userRequestsLoading, setUserRequestsLoading] = useState(true);

  // ── Pending leave requests listener (realtime) ──
  useEffect(() => {
    const q = query(
      collection(db, "leaveRequests"),
      where("status", "==", "pending"),
      orderBy("createdAt", "desc"),
    );

    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setPendingRequests(data);
      setPendingLoading(false);
    });

    return unsub;
  }, []);

  // ── Today's approved leaves counter (realtime) ──
  useEffect(() => {
    const today = new Date().toISOString().split("T")[0];
    const q = query(
      collection(db, "leaveRequests"),
      where("status", "==", "approved"),
      where("fromDate", "<=", today),
      where("toDate", ">=", today),
    );

    const unsub = onSnapshot(q, (snap) => {
      setTodayApprovedLeavesCount(snap.size);
      setTodayApprovedLeavesLoading(false);
    });

    return unsub;
  }, []);

  // ── Load all leave requests (paginated, one-time fetch) ──
  const loadAllRequests = useCallback(
    async (reset = false) => {
      if (reset) {
        setAllRequests([]);
        setAllRequestsLastDoc(null);
        setAllRequestsHasMore(true);
      }

      setAllRequestsLoading(true);

      let q = query(
        collection(db, "leaveRequests"),
        orderBy("createdAt", "desc"),
        limit(20), // Load 20 at a time
      );

      if (!reset && allRequestsLastDoc) {
        q = query(q, startAfter(allRequestsLastDoc));
      }

      try {
        const snap = await getDocs(q);
        const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

        if (reset) {
          setAllRequests(data);
        } else {
          setAllRequests((prev) => [...prev, ...data]);
        }

        setAllRequestsLastDoc(snap.docs[snap.docs.length - 1] || null);
        setAllRequestsHasMore(snap.docs.length === 20);
      } catch (error) {
        console.error("Error loading all leave requests:", error);
      } finally {
        setAllRequestsLoading(false);
      }
    },
    [allRequestsLastDoc],
  );

  // ── Team leave requests listener ──
  const subscribeToTeamRequests = useCallback((leadId) => {
    if (!leadId) {
      setTeamRequests([]);
      setTeamRequestsLoading(false);
      return () => {};
    }

    setTeamRequestsLoading(true);
    const q = query(
      collection(db, "leaveRequests"),
      where("teamLeadId", "==", leadId),
      orderBy("createdAt", "desc"),
      limit(50),
    );

    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setTeamRequests(data);
      setTeamRequestsLoading(false);
    });

    return unsub;
  }, []);

  // ── User leave requests listener ──
  const subscribeToUserRequests = useCallback((userId) => {
    if (!userId) {
      setUserRequests([]);
      setUserRequestsLoading(false);
      return () => {};
    }

    setUserRequestsLoading(true);
    const q = query(
      collection(db, "leaveRequests"),
      where("userId", "==", userId),
      orderBy("createdAt", "desc"),
    );

    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setUserRequests(data);
      setUserRequestsLoading(false);
    });

    return unsub;
  }, []);

  // ── Context value ────────────────────────────
  const value = React.useMemo(
    () => ({
      // Pending requests (realtime)
      pendingRequests,
      pendingLoading,

      // All requests (paginated)
      allRequests,
      allRequestsLoading,
      allRequestsHasMore,
      loadAllRequests,

      // Team requests (realtime when subscribed)
      teamRequests,
      teamRequestsLoading,
      subscribeToTeamRequests,

      // User requests (realtime when subscribed)
      userRequests,
      userRequestsLoading,
      subscribeToUserRequests,
      todayApprovedLeavesCount,
      todayApprovedLeavesLoading,
    }),
    [
      pendingRequests,
      pendingLoading,
      todayApprovedLeavesCount,
      todayApprovedLeavesLoading,
      teamRequests,
      teamRequestsLoading,
      subscribeToTeamRequests,
      userRequests,
      userRequestsLoading,
      subscribeToUserRequests,
    ],
  );

  return (
    <LeaveContext.Provider value={value}>{children}</LeaveContext.Provider>
  );
}
