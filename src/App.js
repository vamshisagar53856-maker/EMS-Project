// src/App.jsx
import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute, {
  getDashboardPath,
} from "./components/common/ProtectedRoute";
import { useAuth } from "./context/AuthContext";

import LoginPage from "./pages/auth/LoginPage";
import AdminDashboard from "./pages/admin/AdminDashboard";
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
import { LeadAttendance, LeadAnnouncements } from "./pages/lead/LeadAttendance";
import LeadLeave from "./pages/lead/LeadLeave";

import EmployeeDashboard from "./pages/employee/EmployeeDashboard";
import EmployeeTasks from "./pages/employee/EmployeeTasks";
import EmployeeLeave from "./pages/employee/EmployeeLeave";
import {
  EmployeeMeetings,
  EmployeeAnnouncements,
} from "./pages/employee/EmployeeMeetings";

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
                <AdminDashboard />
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
            path="/lead/dashboard"
            element={
              <ProtectedRoute role="lead">
                <LeadDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lead/attendance"
            element={
              <ProtectedRoute role="lead">
                <LeadAttendance />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lead/team"
            element={
              <ProtectedRoute role="lead">
                <LeadTeam />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lead/tasks"
            element={
              <ProtectedRoute role="lead">
                <LeadTasks />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lead/taskboard"
            element={
              <ProtectedRoute role="lead">
                <TaskBoard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lead/meetings"
            element={
              <ProtectedRoute role="lead">
                <LeadMeetings />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lead/leave"
            element={
              <ProtectedRoute role="lead">
                <LeadLeave />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lead/shifts"
            element={
              <ProtectedRoute role="lead">
                <LeadShifts />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lead/announcements"
            element={
              <ProtectedRoute role="lead">
                <LeadAnnouncements />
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

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
