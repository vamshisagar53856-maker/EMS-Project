// src/App.jsx
import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import { AuthProvider } from "./context/AuthContext";
import { LeadProvider } from "./context/LeadContext";
import { AttendanceProvider } from "./context/AttendanceContext";
import { LeaveProvider } from "./context/LeaveContext";
import { MeetingProvider } from "./context/MeetingContext";
import { EmployeeProvider } from "./context/EmployeeContext";
import { TaskProvider } from "./context/TaskContext";
import ProtectedRoute, {
  getDashboardPath,
} from "./components/common/ProtectedRoute";
import { useAuth } from "./context/AuthContext";

import LoginPage from "./pages/auth/LoginPage";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminAnalytics from "./pages/admin/AdminAnalytics";
import AdminEmployees from "./pages/admin/AdminEmployees";
import AdminAttendance from "./pages/admin/AdminAttendance";
import AdminTasks from "./pages/admin/AdminTasks";
import AdminLeave from "./pages/admin/AdminLeave";
import AdminAnnouncements from "./pages/admin/AdminAnnouncements";
import AdminSettings from "./pages/admin/AdminSettings";
import AdminHolidays from "./pages/admin/AdminHolidays";
import AdminShifts from "./pages/admin/AdminShifts";
import { AdminMeetings } from "./pages/admin/AdminMeetings";

import LeadDashboard from "./pages/lead/LeadDashboard";
import LeadMeetings from "./pages/lead/LeadMeetings";
import LeadTeam from "./pages/lead/LeadTeam";
import LeadTasks from "./pages/lead/LeadTasks";
import LeadShifts from "./pages/lead/LeadShifts";
import { LeadAttendance } from "./pages/lead/LeadAttendance";
import LeadAnnouncements from "./pages/lead/LeadAnnouncements";
import LeadLeave from "./pages/lead/LeadLeave";
import LeadAnalytics from "./pages/lead/LeadAnalytics";

import EmployeeDashboard from "./pages/employee/EmployeeDashboard";
import EmployeeTasks from "./pages/employee/EmployeeTasks";
import EmployeeLeave from "./pages/employee/EmployeeLeave";
import {
  EmployeeMeetings,
  EmployeeAnnouncements,
} from "./pages/employee/EmployeeMeetings";
import MyAttendance from "./pages/common/MyAttendance";

import TaskBoard from "./pages/TaskBoard";

function RootRedirect() {
  const { currentUser, userProfile, loading } = useAuth();
  if (loading) {
    return (
      <div className="hrms-loading-screen">
        <div className="hrms-spinner" />
        <p className="hrms-loading-msg">Initialising…</p>
      </div>
    );
  }
  if (!currentUser) return <Navigate to="/login" replace />;
  if (!userProfile) {
    return (
      <div className="hrms-loading-screen">
        <div className="hrms-spinner" />
        <p className="hrms-loading-msg">Loading your profile…</p>
      </div>
    );
  }
  return <Navigate to={getDashboardPath(userProfile.role)} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <AttendanceProvider>
        <LeaveProvider>
          <MeetingProvider>
            <EmployeeProvider>
              <TaskProvider>
                <BrowserRouter>
                  <Routes>
                    <Route path="/" element={<RootRedirect />} />
                    <Route path="/login" element={<LoginPage />} />

                    {/* ── Admin ──────────────────────────────── */}
                    <Route
                      path="/admin/dashboard"
                      element={
                        <ProtectedRoute role="admin">
                          <AdminDashboard />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/admin/employees"
                      element={
                        <ProtectedRoute role="admin">
                          <AdminEmployees />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/admin/attendance"
                      element={
                        <ProtectedRoute role="admin">
                          <AdminAttendance />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/admin/my-attendance"
                      element={
                        <ProtectedRoute role="admin">
                          <MyAttendance />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/admin/tasks"
                      element={
                        <ProtectedRoute role="admin">
                          <AdminTasks />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/admin/taskboard"
                      element={
                        <ProtectedRoute role="admin">
                          <TaskBoard />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/admin/meetings"
                      element={
                        <ProtectedRoute role="admin">
                          <AdminMeetings />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/admin/announcements"
                      element={
                        <ProtectedRoute role="admin">
                          <AdminAnnouncements />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/admin/leave"
                      element={
                        <ProtectedRoute role="admin">
                          <AdminLeave />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/admin/holidays"
                      element={
                        <ProtectedRoute role="admin">
                          <AdminHolidays />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/admin/shifts"
                      element={
                        <ProtectedRoute role="admin">
                          <AdminShifts />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/admin/reports"
                      element={
                        <ProtectedRoute role="admin">
                          <AdminAnalytics />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/admin/settings"
                      element={
                        <ProtectedRoute role="admin">
                          <AdminSettings />
                        </ProtectedRoute>
                      }
                    />

                    {/* ── Lead ──────────────────────────────── */}
                    <Route
                      path="/lead/*"
                      element={
                        <ProtectedRoute role="lead">
                          <LeadProvider>
                            <Routes>
                              <Route
                                path="dashboard"
                                element={<LeadDashboard />}
                              />
                              <Route
                                path="attendance"
                                element={<LeadAttendance />}
                              />
                              <Route
                                path="reports"
                                element={<LeadAnalytics />}
                              />
                              <Route
                                path="my-attendance"
                                element={<MyAttendance />}
                              />
                              <Route path="team" element={<LeadTeam />} />
                              <Route path="tasks" element={<LeadTasks />} />
                              <Route path="taskboard" element={<TaskBoard />} />
                              <Route
                                path="meetings"
                                element={<LeadMeetings />}
                              />
                              <Route path="leave" element={<LeadLeave />} />
                              <Route path="shifts" element={<LeadShifts />} />
                              <Route
                                path="announcements"
                                element={<LeadAnnouncements />}
                              />
                            </Routes>
                          </LeadProvider>
                        </ProtectedRoute>
                      }
                    />

                    {/* ── Employee ──────────────────────────── */}
                    <Route
                      path="/employee/dashboard"
                      element={
                        <ProtectedRoute role="employee">
                          <EmployeeDashboard />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/employee/my-attendance"
                      element={
                        <ProtectedRoute role="employee">
                          <MyAttendance />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/employee/tasks"
                      element={
                        <ProtectedRoute role="employee">
                          <EmployeeTasks />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/employee/taskboard"
                      element={
                        <ProtectedRoute role="employee">
                          <TaskBoard />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/employee/meetings"
                      element={
                        <ProtectedRoute role="employee">
                          <EmployeeMeetings />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/employee/leave"
                      element={
                        <ProtectedRoute role="employee">
                          <EmployeeLeave />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/employee/announcements"
                      element={
                        <ProtectedRoute role="employee">
                          <EmployeeAnnouncements />
                        </ProtectedRoute>
                      }
                    />

                    {/* ── Catch-all fallback for unmapped routes ────────── */}
                    <Route
                      path="*"
                      element={<Navigate to="/login" replace />}
                    />
                  </Routes>
                </BrowserRouter>
              </TaskProvider>
            </EmployeeProvider>
          </MeetingProvider>
        </LeaveProvider>
      </AttendanceProvider>
    </AuthProvider>
  );
}
