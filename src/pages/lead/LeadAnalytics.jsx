// src/pages/lead/LeadAnalytics.jsx
import React, { useMemo } from "react";
import { useAuth } from "../../context/AuthContext";
import Layout from "../../components/common/Layout";
import { LEAD_NAV } from "../../utils/navigation";
import {
  useTeamMembers,
  useAllMonthlyAttendance,
  useAllLeaveRequests,
} from "../../hooks/useFirestore";
import {
  MetricCard,
  AttendanceTrendChart,
  TeamStatusSummary,
} from "../../components/analytics/AnalyticsWidgets";

function formatDateKey(date) {
  const yy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function formatTimeFromMinutes(minutes) {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const date = new Date();
  date.setHours(hrs, mins, 0, 0);
  return date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatWeekLabel(date) {
  return date.toLocaleDateString("en-US", { weekday: "short" }).slice(0, 3);
}

export default function LeadAnalytics() {
  const { userProfile } = useAuth();
  const leadId = userProfile?.uid;
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth() + 1;

  const { data: teamMembers, loading: teamLoading } = useTeamMembers(leadId);
  const { data: leaveRequests, loading: leaveLoading } = useAllLeaveRequests();
  const { data: attendance, loading: attendanceLoading } =
    useAllMonthlyAttendance(year, month);

  const teamMemberIds = useMemo(
    () => new Set(teamMembers.map((member) => member.uid)),
    [teamMembers],
  );

  const teamAttendance = useMemo(
    () => attendance.filter((item) => teamMemberIds.has(item.userId)),
    [attendance, teamMemberIds],
  );

  const teamLeaveRequests = useMemo(
    () => leaveRequests.filter((request) => request.teamId === leadId),
    [leaveRequests, leadId],
  );

  const weekDays = useMemo(() => {
    const list = [];
    for (let i = 6; i >= 0; i -= 1) {
      const date = new Date(today);
      date.setDate(today.getDate() - i);
      list.push({
        iso: formatDateKey(date),
        label: formatWeekLabel(date),
      });
    }
    return list;
  }, [today]);

  const weeklyData = useMemo(() => {
    return weekDays.map((day) => {
      const dailyRecords = teamAttendance.filter(
        (item) => item.date === day.iso,
      );
      const present = dailyRecords.filter(
        (item) => item.mode !== "remote" && item.status === "present",
      ).length;
      const remote = dailyRecords.filter(
        (item) => item.mode === "remote",
      ).length;
      const leave = Math.max(
        0,
        dailyRecords.filter((item) => item.status === "leave").length +
          teamLeaveRequests.filter(
            (request) =>
              request.status === "approved" &&
              request.fromDate <= day.iso &&
              request.toDate >= day.iso,
          ).length,
      );
      const absent = Math.max(0, teamMembers.length - present - remote - leave);
      return {
        day: day.label,
        present,
        remote,
        leave,
        absent,
      };
    });
  }, [weekDays, teamAttendance, teamLeaveRequests, teamMembers.length]);

  const todayIso = formatDateKey(today);

  const statusCounts = useMemo(() => {
    const todayRecords = teamAttendance.filter(
      (item) => item.date === todayIso,
    );
    const present = todayRecords.filter(
      (item) => item.mode !== "remote" && item.status === "present",
    ).length;
    const remote = todayRecords.filter((item) => item.mode === "remote").length;
    const leave = Math.max(
      0,
      todayRecords.filter((item) => item.status === "leave").length +
        teamLeaveRequests.filter(
          (request) =>
            request.status === "approved" &&
            request.fromDate <= todayIso &&
            request.toDate >= todayIso,
        ).length,
    );
    const absent = Math.max(0, teamMembers.length - present - remote - leave);
    return { present, remote, leave, absent };
  }, [teamAttendance, teamLeaveRequests, teamMembers.length, todayIso]);

  const recentAttendance = useMemo(
    () =>
      teamAttendance.filter((item) =>
        weekDays.some((day) => day.iso === item.date),
      ),
    [teamAttendance, weekDays],
  );

  const avgCheckInTime = useMemo(() => {
    const validCheckIns = recentAttendance.filter((item) => item.checkIn);
    if (validCheckIns.length === 0) return "—";

    const totalMinutes = validCheckIns.reduce((sum, item) => {
      const time = item.checkIn.toDate();
      return sum + time.getHours() * 60 + time.getMinutes();
    }, 0);

    return formatTimeFromMinutes(
      Math.round(totalMinutes / validCheckIns.length),
    );
  }, [recentAttendance]);

  const avgWorkHours = useMemo(() => {
    const validRecords = recentAttendance.filter(
      (item) => item.checkIn && item.checkOut,
    );
    if (validRecords.length === 0) return "—";

    const totalHours = validRecords.reduce((sum, item) => {
      const hours = item.hoursWorked
        ? item.hoursWorked
        : (item.checkOut.toDate() - item.checkIn.toDate()) / 3_600_000;
      return sum + hours;
    }, 0);

    return `${(totalHours / validRecords.length).toFixed(1)} hrs`;
  }, [recentAttendance]);

  const leaveApprovalRate = useMemo(() => {
    if (teamLeaveRequests.length === 0) return "—";
    const approved = teamLeaveRequests.filter(
      (request) => request.status === "approved",
    ).length;
    return `${Math.round((approved / teamLeaveRequests.length) * 100)}%`;
  }, [teamLeaveRequests]);

  const loading = teamLoading || leaveLoading || attendanceLoading;

  return (
    <Layout navItems={LEAD_NAV} panelLabel="Lead Panel">
      <div className="page-header">
        <div>
          <h1 className="page-title">Analytics</h1>
          <p className="page-subtitle">
            Team attendance trends and leave analytics
          </p>
        </div>
      </div>

      <div className="summary-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", marginBottom: "1.25rem" }}>
        <MetricCard
          title="Team Check-in Avg"
          value={avgCheckInTime}
          loading={loading}
        />
        <MetricCard
          title="Avg Work Hours"
          value={avgWorkHours}
          loading={loading}
        />
        <MetricCard
          title="Leave Approval"
          value={leaveApprovalRate}
          loading={loading}
        />
      </div>

      <div className="analytics-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(400px, 1fr))", gap: "1.25rem" }}>
        <AttendanceTrendChart data={weeklyData} loading={loading} />
        <TeamStatusSummary counts={statusCounts} loading={loading} />
      </div>
    </Layout>
  );
}
