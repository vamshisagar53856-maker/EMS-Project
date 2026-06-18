// src/pages/common/MyAttendance.jsx

import React, { useState, useMemo } from "react";
import { useAuth } from "../../context/AuthContext";
import {
  useCollection,
  formatDate,
  formatTime,
} from "../../hooks/useFirestore";
import { useHolidays } from "../../hooks/useFirestoreExtensions";
import { where, orderBy } from "firebase/firestore";
import Layout from "../../components/common/Layout";
import {
  ADMIN_NAV,
  LEAD_NAV,
  EMPLOYEE_NAV,
} from "../../utils/navigation";
import { isPresent, isWorking, isCheckedOut } from "../../utils/attendanceStatus";

export default function MyAttendance() {
  const { userProfile } = useAuth();

  const uid = userProfile?.uid;
  const role = userProfile?.role;

  const navItems =
    role === "admin"
      ? ADMIN_NAV
      : role === "lead"
      ? LEAD_NAV
      : EMPLOYEE_NAV;

  const panelLabel =
    role === "admin"
      ? "Admin Panel"
      : role === "lead"
      ? "Team Lead Panel"
      : "Employee Portal";

  // ── Filters ─────────────────────────────────
  const [dateRange, setDateRange] =
    useState("month");

  const [customStart, setCustomStart] =
    useState("");

  const [customEnd, setCustomEnd] =
    useState("");

  const [statusFilter, setStatusFilter] =
    useState("all");

  const [searchTerm, setSearchTerm] =
    useState("");

  const [exportType, setExportType] =
    useState("excel");

  // ── Attendance Fetch ───────────────────────
  const attendanceConstraints = useMemo(
    () => [
      where("userId", "==", uid || "none"),
      orderBy("date", "desc"),
    ],
    [uid]
  );

  const {
    data: attendance,
    loading: attLoading,
  } = useCollection(
    "attendance",
    attendanceConstraints
  );

  // ── Leave Fetch ────────────────────────────
  const leaveConstraints = useMemo(
    () => [
      where("userId", "==", uid || "none"),
      orderBy("fromDate", "desc"),
    ],
    [uid]
  );

  const {
    data: leaves,
    loading: leaveLoading,
  } = useCollection(
    "leaveRequests",
    leaveConstraints
  );

  const {
    data: holidays,
    loading: holLoading,
  } = useHolidays();

  // ── Filter Logic ───────────────────────────
  const filteredData = useMemo(() => {
    let start, end;

    const now = new Date();

    if (dateRange === "today") {
      const today = new Date()
        .toISOString()
        .split("T")[0];

      start = today;
      end = today;
    } else if (dateRange === "week") {
      const day = now.getDay();

      const diff =
        now.getDate() -
        day +
        (day === 0 ? -6 : 1);

      const monday = new Date(
        now.setDate(diff)
      );

      start = monday
        .toISOString()
        .split("T")[0];

      end = new Date()
        .toISOString()
        .split("T")[0];
    } else if (dateRange === "month") {
      start = `${now.getFullYear()}-${String(
        now.getMonth() + 1
      ).padStart(2, "0")}-01`;

      end = new Date()
        .toISOString()
        .split("T")[0];
    } else {
      start = customStart;
      end = customEnd;
    }

    if (!start)
      return {
        attendance: [],
        leaves: [],
        holidays: [],
      };

    let att = attendance.filter(
      (a) =>
        a.date >= start &&
        (!end || a.date <= end)
    );

    // Status Filter
    if (statusFilter !== "all") {
      if (statusFilter === "present") {
        att = att.filter((a) => isPresent(a) && !isCheckedOut(a));
      } else if (statusFilter === "absent") {
        att = att.filter((a) => !isPresent(a));
      } else if (statusFilter === "checked-out") {
        att = att.filter(isCheckedOut);
      } else {
        att = att.filter((a) => a.status === statusFilter);
      }
    }

    // Search Filter
    if (searchTerm) {
      att = att.filter((a) =>
        a.date
          ?.toLowerCase()
          .includes(
            searchTerm.toLowerCase()
          )
      );
    }

    const lv = leaves.filter(
      (l) =>
        (l.fromDate >= start &&
          l.fromDate <=
            (end || "9999")) ||
        (l.toDate >= start &&
          l.toDate <= (end || "9999"))
    );

    const hol = holidays.filter(
      (h) =>
        h.date >= start &&
        (!end || h.date <= end)
    );

    return {
      attendance: att,
      leaves: lv,
      holidays: hol,
      start,
      end,
    };
  }, [
    attendance,
    leaves,
    holidays,
    dateRange,
    customStart,
    customEnd,
    statusFilter,
    searchTerm,
  ]);

  // ── Stats ──────────────────────────────────
  const stats = useMemo(() => {
    const {
      attendance: att,
      leaves: lv,
      start,
      end,
    } = filteredData;

    if (!start || !end)
      return {
        present: 0,
        absent: 0,
        leaves: 0,
        rate: 0,
      };

    const presentDays = att.filter(isPresent).length;

    const approvedLeaves = lv.filter(
      (l) => l.status === "approved"
    ).length;

    let workingDays = 0;

    let curr = new Date(start);

    const stop = new Date(end);

    while (curr <= stop) {
      const day = curr.getDay();

      if (day !== 0 && day !== 6) {
        const dateStr = curr
          .toISOString()
          .split("T")[0];

        if (
          !holidays.find(
            (h) => h.date === dateStr
          )
        ) {
          workingDays++;
        }
      }

      curr.setDate(curr.getDate() + 1);
    }

    const absentDays = Math.max(
      0,
      workingDays -
        presentDays -
        approvedLeaves
    );

    const rate =
      workingDays > 0
        ? Math.round(
            (presentDays / workingDays) *
              100
          )
        : 0;

    return {
      present: presentDays,
      absent: absentDays,
      leaves: approvedLeaves,
      rate,
    };
  }, [filteredData, holidays]);

  // ── Excel Export ───────────────────────────
  const exportCSV = () => {
    const headers = [
      "Date",
      "Check-In",
      "Check-Out",
      "Hours",
      "Mode",
      "Status",
    ];

    const rows =
      filteredData.attendance.map((a) => [
        a.date,
        formatTime(a.checkIn),
        formatTime(a.checkOut),
        a.hoursWorked || 0,
        a.mode,
        a.status,
      ]);

    const csvContent = [headers, ...rows]
      .map((e) => e.join(","))
      .join("\n");

    const blob = new Blob([csvContent], {
      type: "text/csv;charset=utf-8;",
    });

    const link =
      document.createElement("a");

    const url =
      URL.createObjectURL(blob);

    link.setAttribute("href", url);

    link.setAttribute(
      "download",
      `attendance_history_${uid}.csv`
    );

    document.body.appendChild(link);

    link.click();

    document.body.removeChild(link);
  };

  // ── PDF Export ─────────────────────────────
  const exportPDF = () => {
    window.print();
  };

  const loading =
    attLoading ||
    leaveLoading ||
    holLoading;

  return (
    <Layout
      navItems={navItems}
      panelLabel={panelLabel}
    >
      <div className="page-header">
        <div>
          <h1 className="page-title">
            My Attendance
          </h1>

          <p className="page-subtitle">
            Track attendance history and
            analytics
          </p>
        </div>

        <div
          style={{
            display: "flex",
            gap: "0.75rem",
          }}
        >
          <select
            className="filter-select"
            value={exportType}
            onChange={(e) =>
              setExportType(
                e.target.value
              )
            }
          >
            <option value="excel">
              Export Excel
            </option>

            <option value="pdf">
              Export PDF
            </option>
          </select>

          <button
  className="btn-primary"
  onClick={() => {
    if (exportType === "pdf") {
      exportPDF();
    } else {
      exportCSV();
    }
  }}
  style={{
    display: "flex",
    alignItems: "center",
    gap: "0.5rem",
  }}
>
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth={1.5}
    stroke="currentColor"
    width="18"
    height="18"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3"
    />
  </svg>

  Download
</button>
        </div>
      </div>

      {/* KPI */}
      <div className="kpi-grid">
        <div className="kpi-card kpi-card--blue">
  <div className="kpi-icon">
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      width="24"
      height="24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"
      />
    </svg>
  </div>

  <div className="kpi-body">
    <span className="kpi-value">{stats.present}</span>

    <span className="kpi-label">
      Days Present
    </span>
  </div>
</div>

<div className="kpi-card kpi-card--red">
  <div className="kpi-icon">
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      width="24"
      height="24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6 18 18 6M6 6l12 12"
      />
    </svg>
  </div>

  <div className="kpi-body">
    <span className="kpi-value">{stats.absent}</span>

    <span className="kpi-label">
      Days Absent
    </span>
  </div>
</div>

<div className="kpi-card kpi-card--amber">
  <div className="kpi-icon">
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      width="24"
      height="24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9"
      />
    </svg>
  </div>

  <div className="kpi-body">
    <span className="kpi-value">{stats.leaves}</span>

    <span className="kpi-label">
      Leaves Taken
    </span>
  </div>
</div>

<div className="kpi-card kpi-card--green">
  <div className="kpi-icon">
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      width="24"
      height="24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M7.5 14.25v2.25m3-4.5v4.5m3-6.75v6.75m3-9v9M6 20.25h12A2.25 2.25 0 0 0 20.25 18V6A2.25 2.25 0 0 0 18 3.75H6A2.25 2.25 0 0 0 3.75 6v12A2.25 2.25 0 0 0 6 20.25Z"
      />
    </svg>
  </div>

  <div className="kpi-body">
    <span className="kpi-value">
      {stats.rate}%
    </span>

    <span className="kpi-label">
      Attendance Rate
    </span>
  </div>
</div>
      </div>

      {/* FILTERS + HISTORY */}
      <div className="dashboard-card">
        <div className="card-header">
          <h3 className="card-title">
            Attendance History
          </h3>
        </div>

        {/* Filters */}
        <div className="attendance-toolbar">
          <div className="attendance-filters">
            <select
              className="form-input"
              value={dateRange}
              onChange={(e) =>
                setDateRange(
                  e.target.value
                )
              }
            >
              <option value="today">
                Today
              </option>

              <option value="week">
                This Week
              </option>

              <option value="month">
                This Month
              </option>

              <option value="custom">
                Custom Range
              </option>
            </select>

            <select
              className="form-input"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value
                )
              }
            >
              <option value="all">
                All Status
              </option>

              <option value="present">
                Present
              </option>

              <option value="checked-out">
                Completed
              </option>

              <option value="absent">
                Absent
              </option>
            </select>

            <input
              type="text"
              className="form-input"
              placeholder="Search date..."
              value={searchTerm}
              onChange={(e) =>
                setSearchTerm(
                  e.target.value
                )
              }
            />

            {dateRange ===
              "custom" && (
              <>
                <input
                  type="date"
                  className="form-input"
                  value={customStart}
                  max={new Date().toISOString().split("T")[0]}
                  onChange={(e) =>
                    setCustomStart(
                      e.target.value
                    )
                  }
                />

                <input
                  type="date"
                  className="form-input"
                  value={customEnd}
                     max={new Date().toISOString().split("T")[0]}
                  onChange={(e) =>
                    setCustomEnd(
                      e.target.value
                    )
                  }
                />
              </>
            )}
          </div>
        </div>

        {/* Table */}
        {loading ? (
          <div className="card-loading">
            Loading...
          </div>
        ) : filteredData.attendance
            .length === 0 ? (
          <div className="card-empty">
            No attendance records found.
          </div>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Check-In</th>
                  <th>Check-Out</th>
                  <th>Hours</th>
                  <th>Mode</th>
                  <th>Status</th>
                  <th>Late?</th>
                </tr>
              </thead>

              <tbody>
                {filteredData.attendance.map(
                  (a) => (
                    <tr key={a.id}>
                      <td>
                        {formatDate(
                          a.date
                        )}
                      </td>

                      <td>
                        {formatTime(
                          a.checkIn
                        )}
                      </td>

                      <td>
                        {formatTime(
                          a.checkOut
                        )}
                      </td>

                      <td>
                        {a.hoursWorked
                          ? `${a.hoursWorked.toFixed(
                              1
                            )}h`
                          : "—"}
                      </td>

                      <td>
                        {a.mode}
                      </td>

                      <td>
                        <span
                          className={`status-pill status-pill--${
                            isWorking(a)
                              ? "green"
                              : isCheckedOut(a)
                              ? "blue"
                              : !isPresent(a)
                              ? "red"
                              : "gray"
                          }`}
                        >
                          {isCheckedOut(a) && (a.status === "AUTO-CHECKED-OUT" || a.status === "auto-checked-out") ? "Auto Checked-Out" : isCheckedOut(a) ? "Checked-Out" : isWorking(a) ? "Working" : a.status}
                        </span>
                      </td>

                      <td>
                        {a.isLate ? (
                          <span className="status-pill status-pill--red">
                            +
                            {
                              a.lateByMinutes
                            }
                            m
                          </span>
                        ) : (
                          <span className="status-pill status-pill--green">
                            On Time
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Layout>
  );
}