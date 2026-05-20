// src/context/EmployeeContext.jsx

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
const EmployeeContext = createContext(null);

export function useEmployee() {
  const ctx = useContext(EmployeeContext);
  if (!ctx)
    throw new Error("useEmployee must be used inside <EmployeeProvider>");
  return ctx;
}

// ── Provider ───────────────────────────────────
export function EmployeeProvider({ children }) {
  // All users - paginated for admin views
  const [allUsers, setAllUsers] = useState([]);
  const [allUsersLoading, setAllUsersLoading] = useState(false);
  const [allUsersHasMore, setAllUsersHasMore] = useState(true);
  const [allUsersLastDoc, setAllUsersLastDoc] = useState(null);

  // Team members - for leads
  const [teamMembers, setTeamMembers] = useState([]);
  const [teamMembersLoading, setTeamMembersLoading] = useState(true);

  // Active employees count - realtime for dashboards
  const [activeEmployeesCount, setActiveEmployeesCount] = useState(0);
  const [activeEmployeesLoading, setActiveEmployeesLoading] = useState(true);

  // Active intern counters for dashboard summaries
  const [activeInternCount, setActiveInternCount] = useState(0);
  const [activeInternsLoading, setActiveInternsLoading] = useState(true);
  const [internsCompletingSoonCount, setInternsCompletingSoonCount] =
    useState(0);

  // ── Load all users (paginated, one-time fetch) ──
  const loadAllUsers = useCallback(
    async (reset = false) => {
      if (reset) {
        setAllUsers([]);
        setAllUsersLastDoc(null);
        setAllUsersHasMore(true);
      }

      setAllUsersLoading(true);

      let q = query(
        collection(db, "users"),
        where("isActive", "==", true),
        orderBy("displayName", "asc"),
        limit(20), // Load 20 at a time
      );

      if (!reset && allUsersLastDoc) {
        q = query(q, startAfter(allUsersLastDoc));
      }

      try {
        const snap = await getDocs(q);
        const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

        if (reset) {
          setAllUsers(data);
        } else {
          setAllUsers((prev) => [...prev, ...data]);
        }

        setAllUsersLastDoc(snap.docs[snap.docs.length - 1] || null);
        setAllUsersHasMore(snap.docs.length === 20);
      } catch (error) {
        console.error("Error loading all users:", error);
      } finally {
        setAllUsersLoading(false);
      }
    },
    [allUsersLastDoc],
  );

  // ── Team members listener ──
  const subscribeToTeamMembers = useCallback((leadId) => {
    if (!leadId) {
      setTeamMembers([]);
      setTeamMembersLoading(false);
      return () => {};
    }

    setTeamMembersLoading(true);
    const q = query(
      collection(db, "users"),
      where("teamLeadId", "==", leadId),
      where("isActive", "==", true),
      orderBy("displayName", "asc"),
    );

    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setTeamMembers(data);
      setTeamMembersLoading(false);
    });

    return unsub;
  }, []);

  // ── Active employees count listener (realtime) ──
  useEffect(() => {
    const q = query(collection(db, "users"), where("isActive", "==", true));

    const unsub = onSnapshot(q, (snap) => {
      setActiveEmployeesCount(snap.size);
      setActiveEmployeesLoading(false);
    });

    return unsub;
  }, []);

  // ── Active interns summary (realtime) ──
  useEffect(() => {
    // Query all active users, then filter client-side for all intern variants
    // (covers new "paid-intern"/"unpaid-intern" + legacy "intern" values)
    const q = query(
      collection(db, "users"),
      where("isActive", "==", true),
    );

    const unsub = onSnapshot(q, (snap) => {
      const INTERN_TYPES = ["paid-intern", "unpaid-intern", "intern"];
      const interns = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((u) => INTERN_TYPES.includes(u.employmentType));
      setActiveInternCount(interns.length);
      setInternsCompletingSoonCount(
        interns.filter((u) => {
          if (!u.internshipEndDate) return false;
          const days = Math.ceil(
            (new Date(u.internshipEndDate) - new Date()) / 86400000,
          );
          return days > 0 && days <= 30;
        }).length,
      );
      setActiveInternsLoading(false);
    });

    return unsub;
  }, []);

  // ── Context value ────────────────────────────
  const value = React.useMemo(
    () => ({
      // All users (paginated)
      allUsers,
      allUsersLoading,
      allUsersHasMore,
      loadAllUsers,

      // Team members (realtime when subscribed)
      teamMembers,
      teamMembersLoading,
      subscribeToTeamMembers,

      // Active employees count (realtime)
      activeEmployeesCount,
      activeEmployeesLoading,

      // Active intern summary
      activeInternCount,
      activeInternsLoading,
      internsCompletingSoonCount,
    }),
    [
      allUsers,
      allUsersLoading,
      allUsersHasMore,
      loadAllUsers,
      teamMembers,
      teamMembersLoading,
      subscribeToTeamMembers,
      activeEmployeesCount,
      activeEmployeesLoading,
      activeInternCount,
      activeInternsLoading,
      internsCompletingSoonCount,
    ],
  );

  return (
    <EmployeeContext.Provider value={value}>
      {children}
    </EmployeeContext.Provider>
  );
}
