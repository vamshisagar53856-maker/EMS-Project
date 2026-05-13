import React, { createContext, useContext, useEffect, useRef } from "react";
import { useAuth } from "./AuthContext";
import { useAttendance } from "./AttendanceContext";
import { useLeave } from "./LeaveContext";
import { useMeeting } from "./MeetingContext";
import { useEmployee } from "./EmployeeContext";
import { useTask } from "./TaskContext";

const LeadContext = createContext(null);

export function useLeadData() {
  const ctx = useContext(LeadContext);
  if (!ctx) throw new Error("useLeadData must be used within a LeadProvider");
  return ctx;
}

export function LeadProvider({ children }) {
  const { userProfile } = useAuth();
  const uid = userProfile?.uid;

  // Use centralized contexts
  const attendance = useAttendance();
  const leave = useLeave();
  const meeting = useMeeting();
  const employee = useEmployee();
  const task = useTask();

  // Refs to store unsubscribe functions
  const teamMembersUnsubRef = useRef(null);
  const teamRequestsUnsubRef = useRef(null);
  const userMeetingsUnsubRef = useRef(null);
  const teamTasksUnsubRef = useRef(null);

  // Subscribe to team-specific data when lead ID is available
  useEffect(() => {
    if (!uid) return;

    // Subscribe to team members
    teamMembersUnsubRef.current = employee.subscribeToTeamMembers(uid);

    // Subscribe to team leave requests
    teamRequestsUnsubRef.current = leave.subscribeToTeamRequests(uid);

    // Subscribe to user's meetings
    userMeetingsUnsubRef.current = meeting.subscribeToUserMeetings(uid);

    // Subscribe to team tasks
    teamTasksUnsubRef.current = task.subscribeToTeamTasks(uid);

    // Cleanup function
    return () => {
      if (teamMembersUnsubRef.current) {
        teamMembersUnsubRef.current();
        teamMembersUnsubRef.current = null;
      }
      if (teamRequestsUnsubRef.current) {
        teamRequestsUnsubRef.current();
        teamRequestsUnsubRef.current = null;
      }
      if (userMeetingsUnsubRef.current) {
        userMeetingsUnsubRef.current();
        userMeetingsUnsubRef.current = null;
      }
      if (teamTasksUnsubRef.current) {
        teamTasksUnsubRef.current();
        teamTasksUnsubRef.current = null;
      }
    };
  }, [
    uid,
    employee.subscribeToTeamMembers,
    leave.subscribeToTeamRequests,
    meeting.subscribeToUserMeetings,
    task.subscribeToTeamTasks,
  ]);

  // Calculate derived data
  const pendingLeaveCount = leave.teamRequests.filter(
    (req) => req.status === "pending",
  ).length;
  const todayPresentCount = attendance.todayAttendance.filter(
    (att) => att.status === "present",
  ).length;
  const todayAbsentCount = employee.teamMembers.length - todayPresentCount;

  const value = React.useMemo(
    () => ({
      // Team members
      members: employee.teamMembers,
      membersLoading: employee.teamMembersLoading,

      // Today's attendance (shared from AttendanceContext)
      allAttendance: attendance.todayAttendance,
      attLoading: attendance.todayLoading,

      // Team leave requests
      leaves: leave.teamRequests,
      leavesLoading: leave.teamRequestsLoading,

      // Pending leave count
      pendingLeaveCount,

      // Today's attendance summary
      todayPresentCount,
      todayAbsentCount,

      // User's meetings
      meetings: meeting.userMeetings,
      meetingsLoading: meeting.userMeetingsLoading,

      // Shared data from other contexts
      announcements: [], // TODO: Add announcements context
      announcementsLoading: false,

      // Tasks
      tasks: task.teamTasks,
      tasksLoading: task.teamTasksLoading,
    }),
    [
      employee.teamMembers,
      employee.teamMembersLoading,
      attendance.todayAttendance,
      attendance.todayLoading,
      leave.teamRequests,
      leave.teamRequestsLoading,
      pendingLeaveCount,
      todayPresentCount,
      todayAbsentCount,
      meeting.userMeetings,
      meeting.userMeetingsLoading,
      task.teamTasks,
      task.teamTasksLoading,
    ],
  );

  return <LeadContext.Provider value={value}>{children}</LeadContext.Provider>;
}
