// src/components/analytics/AnalyticsWidgets.jsx
import React from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
} from "recharts";

function AnalyticsLoading() {
  return <div className="card-loading">Loading analytics…</div>;
}

export function MetricCard({ title, value, subtitle, loading }) {
  return (
    <div className="dashboard-card analytics-card">
      <div className="card-header">
        <h3 className="card-title analytics-title">{title}</h3>
      </div>
      <div className="summary-card-body">
        <span className="metric-value">{loading ? "—" : value}</span>
        <p className="metric-subtext">{subtitle}</p>
      </div>
    </div>
  );
}

export function WeeklyAttendanceChart({ data, loading }) {
  return (
    <div className="dashboard-card analytics-card">
      <div className="card-header">
        <h3 className="card-title analytics-title">Weekly Attendance</h3>
      </div>
      {loading ? (
        <AnalyticsLoading />
      ) : (
        <ResponsiveContainer width="100%" height={220}>
          <BarChart
            data={data}
            margin={{ top: 10, right: 14, left: 0, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
            <XAxis dataKey="day" tickLine={false} axisLine={false} />
            <YAxis tickLine={false} axisLine={false} />
            <Tooltip />
            <Legend />
            <Bar
              dataKey="present"
              stackId="a"
              fill="#3B82F6"
              radius={[6, 6, 0, 0]}
            />
            <Bar
              dataKey="remote"
              stackId="a"
              fill="#34D399"
              radius={[6, 6, 0, 0]}
            />
            <Bar
              dataKey="leave"
              stackId="a"
              fill="#FBBF24"
              radius={[6, 6, 0, 0]}
            />
            <Bar
              dataKey="absent"
              stackId="a"
              fill="#F87171"
              radius={[6, 6, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

export function TeamStatusSummary({ counts, loading }) {
  const stats = [
    { key: "present", label: "Present", color: "#3B82F6" },
    { key: "remote", label: "Remote", color: "#34D399" },
    { key: "leave", label: "On Leave", color: "#FBBF24" },
    { key: "absent", label: "Absent", color: "#F87171" },
  ];

  return (
    <div className="dashboard-card analytics-card">
      <div className="card-header">
        <h3 className="card-title analytics-title">Team Status Overview</h3>
      </div>
      {loading ? (
        <AnalyticsLoading />
      ) : (
        <div className="status-summary-grid">
          {stats.map((stat) => (
            <div key={stat.key} className="status-summary-item">
              <span
                className="status-summary-value"
                style={{ color: stat.color }}
              >
                {counts[stat.key] ?? 0}
              </span>
              <span className="status-summary-label">{stat.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function DepartmentBreakdownChart({ data, loading }) {
  return (
    <div className="dashboard-card analytics-card">
      <div className="card-header">
        <h3 className="card-title analytics-title">Department Breakdown</h3>
      </div>
      {loading ? (
        <AnalyticsLoading />
      ) : (
        <>
          <div style={{ width: "100%", height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data}
                layout="vertical"
                margin={{ top: 10, right: 16, left: 40, bottom: 10 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis type="number" tickLine={false} axisLine={false} />
                <YAxis
                  dataKey="department"
                  type="category"
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip />
                <Bar
                  dataKey="total"
                  fill="#3B82F6"
                  radius={[0, 6, 6, 0]}
                  barSize={16}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="analytics-dept-footer">
            {data.map((dept) => (
              <div key={dept.department} className="analytics-dept-item">
                <span>{dept.department}</span>
                <span>{dept.presentRate}% present</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
