// src/context/TaskContext.jsx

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
  onSnapshot,
  getDocs,
  limit,
  startAfter,
} from "firebase/firestore";
import { db } from "../firebase/config";

const TaskContext = createContext(null);

export function useTask() {
  const ctx = useContext(TaskContext);
  if (!ctx) throw new Error("useTask must be used inside <TaskProvider>");
  return ctx;
}

export function TaskProvider({ children }) {
  const [teamTasks, setTeamTasks] = useState([]);
  const [teamTasksLoading, setTeamTasksLoading] = useState(true);
  const [userTasks, setUserTasks] = useState([]);
  const [userTasksLoading, setUserTasksLoading] = useState(true);

  const [allTasks, setAllTasks] = useState([]);
  const [allTasksLoading, setAllTasksLoading] = useState(false);
  const [allTasksLastDoc, setAllTasksLastDoc] = useState(null);
  const [allTasksHasMore, setAllTasksHasMore] = useState(true);

  const subscribeToTeamTasks = useCallback((leadId) => {
    if (!leadId) {
      setTeamTasks([]);
      setTeamTasksLoading(false);
      return () => {};
    }

    setTeamTasksLoading(true);
    const q = query(
      collection(db, "tasks"),
      where("teamId", "==", leadId),
      orderBy("createdAt", "desc"),
    );

    const unsub = onSnapshot(q, (snap) => {
      setTeamTasks(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setTeamTasksLoading(false);
    });

    return unsub;
  }, []);

  const subscribeToUserTasks = useCallback((userId) => {
    if (!userId) {
      setUserTasks([]);
      setUserTasksLoading(false);
      return () => {};
    }

    setUserTasksLoading(true);
    const q = query(
      collection(db, "tasks"),
      where("assignedTo", "==", userId),
      orderBy("createdAt", "desc"),
    );

    const unsub = onSnapshot(q, (snap) => {
      setUserTasks(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setUserTasksLoading(false);
    });

    return unsub;
  }, []);

  const loadAllTasks = useCallback(
    async (reset = false) => {
      if (reset) {
        setAllTasks([]);
        setAllTasksLastDoc(null);
        setAllTasksHasMore(true);
      }
      setAllTasksLoading(true);

      let q = query(
        collection(db, "tasks"),
        orderBy("createdAt", "desc"),
        limit(20),
      );

      if (!reset && allTasksLastDoc) {
        q = query(q, startAfter(allTasksLastDoc));
      }

      try {
        const snap = await getDocs(q);
        const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setAllTasks((prev) => (reset ? data : [...prev, ...data]));
        setAllTasksLastDoc(snap.docs[snap.docs.length - 1] || null);
        setAllTasksHasMore(snap.docs.length === 20);
      } catch (error) {
        console.error("Error loading tasks:", error);
      } finally {
        setAllTasksLoading(false);
      }
    },
    [allTasksLastDoc],
  );

  const value = React.useMemo(
    () => ({
      teamTasks,
      teamTasksLoading,
      subscribeToTeamTasks,
      userTasks,
      userTasksLoading,
      subscribeToUserTasks,
      allTasks,
      allTasksLoading,
      allTasksHasMore,
      loadAllTasks,
    }),
    [
      teamTasks,
      teamTasksLoading,
      subscribeToTeamTasks,
      userTasks,
      userTasksLoading,
      subscribeToUserTasks,
      allTasks,
      allTasksLoading,
      allTasksHasMore,
      loadAllTasks,
    ],
  );

  return <TaskContext.Provider value={value}>{children}</TaskContext.Provider>;
}
