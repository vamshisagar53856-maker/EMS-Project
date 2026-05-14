import React, { createContext, useContext } from "react";
import { useAuth } from "./AuthContext";
import {
  useTeamMembers,
  useAllTodayAttendance,
  useTeamTasks,
  useTeamLeaveRequests,
  useTeamLeaves,
  useAnnouncements,
} from "../hooks/useFirestore";

const LeadContext = createContext(null);

export function useLeadData() {
  const ctx = useContext(LeadContext);
  if (!ctx) throw new Error("useLeadData must be used within a LeadProvider");
  return ctx;
}

export function LeadProvider({ children }) {
  const { userProfile } = useAuth();
  const uid = userProfile?.uid;

  // Real-time subscriptions
  const membersData = useTeamMembers(uid);
  const attendanceData = useAllTodayAttendance();
  const tasksData = useTeamTasks(uid);
  const leavesData = useTeamLeaveRequests(uid);
  const allLeavesData = useTeamLeaves(uid);
  const announcementsData = useAnnouncements("all");

  const value = {
    members: membersData.data,
    membersLoading: membersData.loading,
    allAttendance: attendanceData.data,
    attLoading: attendanceData.loading,
    tasks: tasksData.data,
    tasksLoading: tasksData.loading,
    leaves: leavesData.data,
    leavesLoading: leavesData.loading,
    allLeaves: allLeavesData.data,
    allLeavesLoading: allLeavesData.loading,
    announcements: announcementsData.data,
    announcementsLoading: announcementsData.loading,
    // Helper to refresh data if needed (though onSnapshot handles this)
    refresh: () => {
      console.log("[LeadContext] onSnapshot already ensures real-time updates.");
    }
  };

  return (
    <LeadContext.Provider value={value}>
      {children}
    </LeadContext.Provider>
  );
}
