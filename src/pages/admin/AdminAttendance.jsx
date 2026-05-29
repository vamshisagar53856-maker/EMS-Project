// src/pages/admin/AdminAttendance.jsx
// ============================================================
// Three-tab attendance view for admins:
//   1. Today        — live view of today (original behaviour)
//   2. By Date      — pick any past/future date, see + download
//   3. Monthly      — pick month/year, per-employee summary + download
// ============================================================

import React, { useState, useMemo } from "react";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  useAllTodayAttendance,
  useAttendanceByDate,
  useAllMonthlyAttendance,
  useAllUsers,
  useAllLeaveRequests,
  formatTime,
  getTodayStr,
} from "../../hooks/useFirestore";
import {
  useHolidays,
  useHolidaysInMonth,
  isHoliday,
  resolveEmployeeStatus,
  useAllShiftAssignments,
  useShifts,
} from "../../hooks/useFirestoreExtensions";
import { isPresent } from "../../utils/attendanceStatus";
import { ADMIN_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";

// ── Utility: CSV download ──────────────────────────────────
function downloadCSV(filename, headers, rows) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const body = [headers, ...rows].map((r) => r.map(esc).join(",")).join("\n");
  const blob = new Blob([body], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ── Utility: count Mon–Fri working days in a month, excluding holidays ──
function getWorkDaysInMonth(year, month, holidayDates = new Set()) {
  const now = new Date();
  const isCurrentMonth =
    now.getFullYear() === year && now.getMonth() + 1 === month;
  const lastDay = isCurrentMonth
    ? now.getDate()
    : new Date(year, month, 0).getDate();

  let count = 0;
  for (let d = 1; d <= lastDay; d++) {
    const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const day = new Date(year, month - 1, d).getDay();
    if (day !== 0 && day !== 6 && !holidayDates.has(dateStr)) count++;
  }
  return count;
}

// ── Utility: format Timestamp → "HH:MM" text for CSV ─────
function tsToStr(ts) {
  if (!ts) return "—";
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

// ═══════════════════════════════════════════════════════════
// Main Component
// ═══════════════════════════════════════════════════════════
export default function AdminAttendance() {
  const [tab, setTab] = useState("today");

  // Shared data
  const { data: users, loading: uLoad } = useAllUsers();
  const { data: holidays, loading: hLoad } = useHolidays();
  const { data: allLeaves } = useAllLeaveRequests();
  const employees = users.filter(
    (u) => u.role === "employee" || u.role === "lead",
  );

  // ── Tab 1: Today ─────────────────────────────────────────
  const { data: todayAtt, loading: aLoad } = useAllTodayAttendance();
  const { data: assignments } = useAllShiftAssignments();
  const { data: shifts } = useShifts();
  
  const [filterDept, setFilterDept] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterShift, setFilterShift] = useState("all");

  const todayStr = getTodayStr();
  const todayHoliday = isHoliday(todayStr, holidays);

  const depts = useMemo(
    () => [...new Set(users.map((u) => u.department))].filter(Boolean).sort(),
    [users],
  );

  const employeeShiftMap = useMemo(() => {
    const map = {};
    if (!assignments || !shifts) return map;
    const activeAssignments = assignments.filter(a => a.status === "APPROVED");
    for (const a of activeAssignments) {
      const shift = shifts.find(s => s.id === a.shiftId);
      if (shift) map[a.userId] = shift;
    }
    return map;
  }, [assignments, shifts]);

  // Build today rows using resolveEmployeeStatus (holiday + leave aware)
  const todayRows = useMemo(() => {
    const attMap = {};
    for (const a of todayAtt) attMap[a.userId] = a;

    return employees.map((emp) => {
      const att = attMap[emp.uid] || null;
      const leaves = allLeaves.filter(
        (l) => l.userId === emp.uid && l.status === "approved",
      );
      const resolved = resolveEmployeeStatus(
        emp,
        att,
        leaves,
        todayHoliday,
        todayStr,
      );

      return att
        ? { ...att, _hasRecord: true, _resolved: resolved, _shift: employeeShiftMap[emp.uid] }
        : {
            userId: emp.uid,
            displayName: emp.displayName,
            department: emp.department,
            employeeId: emp.employeeId,
            status: resolved.status,
            mode: "—",
            checkIn: null,
            checkOut: null,
            hoursWorked: 0,
            _hasRecord: false,
            _resolved: resolved,
            _shift: employeeShiftMap[emp.uid]
          };
    });
  }, [todayAtt, employees, allLeaves, todayHoliday, todayStr, employeeShiftMap]);

  const todayFiltered = useMemo(
    () =>
      todayRows.filter((r) => {
        const d = filterDept === "all" || r.department === filterDept;
        const resolvedStatus = r._resolved?.status || r.status;
        const s = filterStatus === "all" || resolvedStatus === filterStatus;
        
        let shiftMatch = true;
        if (filterShift !== "all") {
          if (filterShift === "unassigned") {
            shiftMatch = !r._shift;
          } else {
            if (!r._shift) {
              shiftMatch = false;
            } else {
              const sName = (r._shift.name || "").toLowerCase();
              const f = filterShift; // "morning", "afternoon", "night", "general"
              shiftMatch = sName.includes(f) || 
                           (f === "afternoon" && sName.includes("evening")) || 
                           (f === "general" && sName.includes("custom")) ||
                           (sName === f + " shift");
            }
          }
        }
        return d && s && shiftMatch;
      }),
    [todayRows, filterDept, filterStatus, filterShift],
  );

  // Download today's CSV
  function downloadTodayCSV() {
    const today = getTodayStr();
    const headers = [
      "Name",
      "Employee ID",
      "Department",
      "Status",
      "Check-In",
      "Check-Out",
      "Hours",
      "Mode",
      "Late",
      "Late By (min)",
    ];
    const rows = todayFiltered.map((r) => [
      r.displayName,
      r.employeeId,
      r.department,
      r.status,
      tsToStr(r.checkIn),
      tsToStr(r.checkOut),
      r.hoursWorked > 0 ? r.hoursWorked : "—",
      r.mode || "—",
      r.isLate ? "Yes" : r._hasRecord ? "No" : "—",
      r.isLate ? r.lateByMinutes : "—",
    ]);
    downloadCSV(`attendance_${today}.csv`, headers, rows);
  }
  function downloadTodayExcel() {
  const data = todayFiltered.map((r) => ({
    Name: r.displayName,
    EmployeeID: r.employeeId,
    Department: r.department,
    Status: r.status,
    CheckIn: tsToStr(r.checkIn),
    CheckOut: tsToStr(r.checkOut),
    Hours: r.hoursWorked > 0 ? r.hoursWorked : "—",
    Mode: r.mode || "—",
    Late: r.isLate ? "Yes" : "No",
  }));

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(
    workbook,
    worksheet,
    "Attendance"
  );

  XLSX.writeFile(
    workbook,
    `attendance_${todayStr}.xlsx`
  );
}

function downloadTodayPDF() {
  const doc = new jsPDF();

  doc.text("Attendance Report", 14, 15);

  autoTable(doc, {
    startY: 25,
    head: [[
      "Name",
      "Employee ID",
      "Department",
      "Status",
      "Check-In",
      "Check-Out",
      "Hours",
      "Mode",
    ]],
    body: todayFiltered.map((r) => [
      r.displayName,
      r.employeeId,
      r.department,
      r.status,
      tsToStr(r.checkIn),
      tsToStr(r.checkOut),
      r.hoursWorked > 0 ? r.hoursWorked : "—",
      r.mode || "—",
    ]),
  });

  doc.save(`attendance_${todayStr}.pdf`);
}
  // ── Tab 2: By Date ───────────────────────────────────────
  const [selectedDate, setSelectedDate] = useState(getTodayStr());
  const { data: dateAtt, loading: dLoad } = useAttendanceByDate(selectedDate);

  const dateRows = useMemo(() => {
    const presentIds = new Set(dateAtt.map((a) => a.userId));
    return [
      ...dateAtt.map((a) => ({ ...a, _hasRecord: true })),
      ...employees
        .filter((u) => !presentIds.has(u.uid))
        .map((u) => ({
          userId: u.uid,
          displayName: u.displayName,
          department: u.department,
          employeeId: u.employeeId,
          status: "absent",
          mode: "—",
          checkIn: null,
          checkOut: null,
          hoursWorked: 0,
          _hasRecord: false,
        })),
    ];
  }, [dateAtt, employees]);

  const dateSummary = useMemo(
    () => ({
      present: dateRows.filter(isPresent).length,
      absent: dateRows.filter((r) => !isPresent(r)).length,
      wfh: dateRows.filter((r) => r.mode === "remote").length,
      late: dateRows.filter((r) => r.isLate).length,
    }),
    [dateRows],
  );

  function downloadDateCSV() {
    const headers = [
      "Name",
      "Employee ID",
      "Department",
      "Status",
      "Check-In",
      "Check-Out",
      "Hours",
      "Mode",
      "Late",
      "Late By (min)",
    ];
    const rows = dateRows.map((r) => [
      r.displayName,
      r.employeeId,
      r.department,
      r.status,
      tsToStr(r.checkIn),
      tsToStr(r.checkOut),
      r.hoursWorked > 0 ? r.hoursWorked : "—",
      r.mode || "—",
      r.isLate ? "Yes" : r._hasRecord ? "No" : "—",
      r.isLate ? r.lateByMinutes : "—",
    ]);
    downloadCSV(`attendance_${selectedDate}.csv`, headers, rows);
  }

  // ── Tab 3: Monthly Report ────────────────────────────────
  const now = new Date();
  const [selYear, setSelYear] = useState(now.getFullYear());
  const [selMonth, setSelMonth] = useState(now.getMonth() + 1);

  const { data: monthAtt, loading: mLoad } = useAllMonthlyAttendance(
    selYear,
    selMonth,
  );

  const { data: monthHolidays } = useHolidaysInMonth(selYear, selMonth);

  const monthlyReport = useMemo(() => {
    const holidayDates = new Set(monthHolidays.map((h) => h.date));
    const workDays = getWorkDaysInMonth(selYear, selMonth, holidayDates);
    return employees.map((emp) => {
      const records = monthAtt.filter((a) => a.userId === emp.uid);
      const presentDays = records.filter(isPresent).length;
      const wfhDays = records.filter((a) => a.mode === "remote").length;
      const lateDays = records.filter((a) => a.isLate).length;
      const totalHours = records.reduce((s, a) => s + (a.hoursWorked || 0), 0);
      const absentDays = Math.max(0, workDays - presentDays);
      const attendRate =
        workDays > 0 ? Math.round((presentDays / workDays) * 100) : 0;
      return {
        displayName: emp.displayName,
        employeeId: emp.employeeId || "—",
        department: emp.department || "—",
        presentDays,
        absentDays,
        wfhDays,
        lateDays,
        totalHours: Math.round(totalHours * 10) / 10,
        attendRate,
      };
    });
  }, [employees, monthAtt, selYear, selMonth]);

  const MONTHS = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];

  const yearOptions = useMemo(() => {
    const y = [];
    for (let i = now.getFullYear(); i >= 2023; i--) y.push(i);
    return y;
  }, []);

  function downloadMonthlyCSV() {
    const label = `${MONTHS[selMonth - 1]}_${selYear}`;
    const headers = [
      "Name",
      "Employee ID",
      "Department",
      "Days Present",
      "Days Absent",
      "WFH Days",
      "Late Days",
      "Total Hours",
      "Attendance %",
    ];
    const rows = monthlyReport.map((r) => [
      r.displayName,
      r.employeeId,
      r.department,
      r.presentDays,
      r.absentDays,
      r.wfhDays,
      r.lateDays,
      r.totalHours,
      `${r.attendRate}%`,
    ]);
    downloadCSV(`monthly_attendance_${label}.csv`, headers, rows);
  }

  // ── Shared sub-components ────────────────────────────────
  const todayLabel = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <Layout navItems={ADMIN_NAV} panelLabel="Admin Panel">
      <div className="page-header">
        <div>
          <h1 className="page-title">Attendance</h1>
          <p className="page-subtitle">{todayLabel}</p>
        </div>
      </div>

      {/* ── Tab bar ──────────────────────────────────────── */}
      <div className="att-tab-bar">
  {[
    {
      key: "today",
      label: (
        <>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
            width="18"
            height="18"
            style={{ marginRight: "6px" }}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"
            />
          </svg>
          Today
        </>
      ),
    },

    {
      key: "date",
      label: (
        <>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
            width="18"
            height="18"
            style={{ marginRight: "6px" }}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"
            />
          </svg>
          By Date
        </>
      ),
    },

    {
      key: "monthly",
      label: (
        <>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
            width="20"
            height="20"
            style={{ marginRight: "6px" }}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M7.5 14.25v2.25m3-4.5v4.5m3-6.75v6.75m3-9v9M6 20.25h12A2.25 2.25 0 0 0 20.25 18V6A2.25 2.25 0 0 0 18 3.75H6A2.25 2.25 0 0 0 3.75 6v12A2.25 2.25 0 0 0 6 20.25Z"
            />
          </svg>
          Monthly Report
        </>
      ),
    },
  ].map(({ key, label }) => (
    <button
      key={key}
      className={`att-tab-btn ${tab === key ? "att-tab-btn--active" : ""}`}
      onClick={() => setTab(key)}
    >
      {label}
    </button>
  ))}
</div>

      {/* ════════════════════════════════════════════════════
          TAB 1: TODAY
          ════════════════════════════════════════════════════ */}
      {tab === "today" && (
        <>
          {/* Summary pills */}
          <div className="attendance-summary-row">
            <SummaryChip
              label="On Break"
              count={
                todayFiltered.filter((r) => r._resolved?.status === "on_break").length
              }
              color="blue"
            />
            <SummaryChip
              label="Active"
              count={
                todayFiltered.filter((r) => r._resolved?.status === "active").length
              }
              color="green"
            />
            <SummaryChip
              label="Absent"
              count={
                todayFiltered.filter((r) => r._resolved?.status === "absent").length
              }
              color="red"
            />
            <SummaryChip
              label="On Leave"
              count={
                todayFiltered.filter((r) => r._resolved?.status === "on_leave")
                  .length
              }
              color="amber"
            />
            <SummaryChip
              label="Remote"
              count={todayFiltered.filter((r) => r.mode === "remote").length}
              color="blue"
            />
            <SummaryChip
              label="Late"
              count={todayFiltered.filter((r) => r.isLate).length}
              color="amber"
            />
            {todayHoliday && (
              <div
                style={{
                  background: "var(--purple-bg, #f3e8ff)",
                  borderRadius: "var(--radius)",
                  padding: "0.5rem 1rem",
                  fontSize: "0.82rem",
                  fontWeight: 700,
                  color: "var(--purple, #7c3aed)",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.4rem",
                }}
              >
                <div
  style={{
    display: "flex",
    alignItems: "center",
    gap: "0.4rem",
  }}
>
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth="1.5"
    stroke="currentColor"
    className="size-6"
    style={{
      width: "1rem",
      height: "1rem",
    }}
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9"
    />
  </svg>

  <span>Holiday: {todayHoliday.name}</span>
</div>
              </div>
            )}
          </div>

          {/* Filters + download */}
          <div className="table-filters">
            <select
              className="filter-select"
              value={filterDept}
              onChange={(e) => setFilterDept(e.target.value)}
            >
              <option value="all">All Departments</option>
              {depts.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
            <select
              className="filter-select"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="on_break">On Break</option>
              <option value="absent">Absent</option>
              <option value="on_leave">On Leave</option>
              <option value="holiday">Holiday</option>
              <option value="weekend">Weekend</option>
            </select>
            <select
              className="filter-select"
              value={filterShift}
              onChange={(e) => setFilterShift(e.target.value)}
            >
              <option value="all">All Shifts</option>
              <option value="morning">Morning Shift</option>
              <option value="afternoon">Afternoon Shift</option>
              <option value="night">Night Shift</option>
              <option value="general">General Shift</option>
              <option value="unassigned">Unassigned</option>
            </select>
            <div className="download-dropdown">
  <button
    className="btn-download"
    disabled={todayFiltered.length === 0}
  >
    ⬇ Download Report
  </button>

  <div className="download-dropdown-content">
    <button onClick={downloadTodayCSV}>
      Download CSV
    </button>

    <button onClick={downloadTodayExcel}>
      Download Excel
    </button>

    <button onClick={downloadTodayPDF}>
      Download PDF
    </button>
  </div>
</div>
          </div>

          {aLoad || uLoad ? (
            <div className="card-loading">Loading attendance…</div>
          ) : (
            <AttTable rows={todayFiltered} />
          )}
        </>
      )}

      {/* ════════════════════════════════════════════════════
          TAB 2: BY DATE
          ════════════════════════════════════════════════════ */}
      {tab === "date" && (
        <>
          <div className="report-controls">
            <div className="report-controls-left">
              <label className="report-label">Select Date</label>
              <input
                type="date"
                className="report-date-input"
                value={selectedDate}
                max={getTodayStr()}
                onChange={(e) => setSelectedDate(e.target.value)}
              />
            </div>
            <button
              className="btn-download"
              onClick={downloadDateCSV}
              disabled={!selectedDate || dLoad || dateRows.length === 0}
            >
              ⬇ Download CSV
            </button>
          </div>

          {selectedDate && (
            <>
              <div
                className="attendance-summary-row"
                style={{ marginTop: "1rem" }}
              >
                <SummaryChip
                  label="Present"
                  count={dateSummary.present}
                  color="green"
                />
                <SummaryChip
                  label="Absent"
                  count={dateSummary.absent}
                  color="red"
                />
                <SummaryChip
                  label="Remote"
                  count={dateSummary.wfh}
                  color="blue"
                />
                <SummaryChip
                  label="Late"
                  count={dateSummary.late}
                  color="amber"
                />
              </div>

              {dLoad || uLoad ? (
                <div className="card-loading">
                  Loading attendance for {selectedDate}…
                </div>
              ) : (
                <AttTable rows={dateRows} />
              )}
            </>
          )}

          {!selectedDate && (
            <div className="card-empty" style={{ marginTop: "2rem" }}>
              Pick a date above to view attendance.
            </div>
          )}
        </>
      )}

      {/* ════════════════════════════════════════════════════
          TAB 3: MONTHLY REPORT
          ════════════════════════════════════════════════════ */}
      {tab === "monthly" && (
        <>
          <div className="report-controls">
            <div className="report-controls-left">
              <label className="report-label">Month</label>
              <select
                className="report-select"
                value={selMonth}
                onChange={(e) => setSelMonth(Number(e.target.value))}
              >
                {MONTHS.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>

              <label className="report-label" style={{ marginLeft: "0.75rem" }}>
                Year
              </label>
              <select
                className="report-select"
                value={selYear}
                onChange={(e) => setSelYear(Number(e.target.value))}
              >
                {yearOptions.map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
            </div>

            <button
              className="btn-download"
              onClick={downloadMonthlyCSV}
              disabled={mLoad || monthlyReport.length === 0}
            >
              ⬇ Download CSV
            </button>
          </div>

          {/* Month summary KPIs */}
          {!mLoad && !uLoad && (
            <div className="kpi-grid" style={{ marginTop: "1rem" }}>
              <KpiChip
  label="Total Employees"
  value={monthlyReport.length}
  color="blue"
  icon={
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
        d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z"
      />
    </svg>
  }
/>

<KpiChip
  label="Avg Attendance"
  value={
    monthlyReport.length > 0
      ? `${Math.round(
          monthlyReport.reduce((s, r) => s + r.attendRate, 0) /
            monthlyReport.length
        )}%`
      : "—"
  }
  color="green"
  icon={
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
        d="M7.5 14.25v2.25m3-4.5v4.5m3-6.75v6.75m3-9v9M6 20.25h12A2.25 2.25 0 0 0 20.25 18V6A2.25 2.25 0 0 0 18 3.75H6A2.25 2.25 0 0 0 3.75 6v12A2.25 2.25 0 0 0 6 20.25Z"
      />
    </svg>
  }
/>

<KpiChip
  label="Work Days"
  value={getWorkDaysInMonth(selYear, selMonth)}
  color="amber"
  icon={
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
        d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"
      />
    </svg>
  }
/>

<KpiChip
  label="Total Late"
  value={monthlyReport.reduce((s, r) => s + r.lateDays, 0)}
  color="red"
  icon={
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
        d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
      />
    </svg>
  }
/>
            </div>
          )}

          {mLoad || uLoad ? (
            <div className="card-loading">Loading monthly report…</div>
          ) : monthlyReport.length === 0 ? (
            <div className="card-empty">No employees found.</div>
          ) : (
            <div className="data-table-wrap" style={{ marginTop: "1rem" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>ID</th>
                    <th>Department</th>
                    <th>Present</th>
                    <th>Absent</th>
                    <th>Remote</th>
                    <th>Late Days</th>
                    <th>Hours Worked</th>
                    <th>Attendance %</th>
                  </tr>
                </thead>
                <tbody>
                  {monthlyReport.map((r, i) => (
                    <tr key={i}>
                      <td>
                        <div className="table-user-cell">
                          <div className="table-avatar">
                            {r.displayName?.slice(0, 2).toUpperCase()}
                          </div>
                          {r.displayName}
                        </div>
                      </td>
                      <td
                        style={{
                          fontFamily: "var(--font-mono)",
                          fontSize: "0.8rem",
                        }}
                      >
                        {r.employeeId}
                      </td>
                      <td>{r.department}</td>
                      <td>
                        <span className="status-pill status-pill--green">
                          {r.presentDays}d
                        </span>
                      </td>
                      <td>
                        {r.absentDays > 0 ? (
                          <span className="status-pill status-pill--red">
                            {r.absentDays}d
                          </span>
                        ) : (
                          <span className="status-pill status-pill--green">
                            0d
                          </span>
                        )}
                      </td>
                      <td>
                        {r.wfhDays > 0 ? (
                          <span className="status-pill status-pill--blue">
                            {r.wfhDays}d
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        {r.lateDays > 0 ? (
                          <span className="status-pill status-pill--amber">
                            {r.lateDays}d
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td style={{ fontFamily: "var(--font-mono)" }}>
                        {r.totalHours}h
                      </td>
                      <td>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "0.5rem",
                          }}
                        >
                          <div className="month-att-bar">
                            <div
                              className="month-att-fill"
                              style={{
                                width: `${r.attendRate}%`,
                                background:
                                  r.attendRate >= 90
                                    ? "var(--green)"
                                    : r.attendRate >= 70
                                      ? "var(--amber)"
                                      : "var(--red)",
                              }}
                            />
                          </div>
                          <span
                            style={{
                              fontSize: "0.8rem",
                              fontWeight: 700,
                              minWidth: "36px",
                            }}
                          >
                            {r.attendRate}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Layout>
  );
}

// ── Sub-components ─────────────────────────────────────────

function AttTable({ rows }) {
  if (rows.length === 0) {
    return <div className="card-empty">No records match your filters.</div>;
  }
  return (
    <div className="data-table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>Employee</th>
            <th>ID</th>
            <th>Department</th>
            <th>Status</th>
            <th>Check-In</th>
            <th>Check-Out</th>
            <th>Hours</th>
            <th>Mode</th>
            <th>Breaks</th>
            <th>Late?</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.userId + i}>
              <td>
                <div className="table-user-cell">
                  <div className="table-avatar">
                    {r.displayName?.slice(0, 2).toUpperCase()}
                  </div>
                  {r.displayName}
                </div>
              </td>
              <td>{r.employeeId}</td>
              <td>{r.department}</td>
              <td>
                <StatusPill resolved={r._resolved} fallback={r.status} />
              </td>
              <td>{formatTime(r.checkIn)}</td>
              <td>{formatTime(r.checkOut)}</td>
              <td>{r.hoursWorked > 0 ? `${r.hoursWorked}h` : "—"}</td>
              <td style={{ textTransform: "capitalize" }}>{r.mode || "—"}</td>
              <td>
                {(r.breaks || []).length === 0 ? (
                  "—"
                ) : (
                  <div style={{ fontSize: "0.75rem", lineHeight: 1.5 }}>
                    {(r.breaks || []).map((b, bi) => (
                      <div key={bi} style={{ whiteSpace: "nowrap" }}>
                        <span style={{ fontWeight: 600 }}>
                          {b.breakType === "tea1" ? "Tea1" : b.breakType === "tea2" ? "Tea2" : "Lunch"}
                        </span>{" "}
                        {tsToStr(b.startTime)}
                        {b.endTime ? (
                          <span style={{ color: "#6c757d" }}>
                            {" → "}{tsToStr(b.endTime)}{" "}
                            <span style={{ color: b.duration > (b.breakType === "lunch" ? 45 : 30) ? "#e74c3c" : "#2ecc71" }}>
                              ({b.duration}m)
                            </span>
                          </span>
                        ) : (
                          <span style={{ color: "#f39c12", fontWeight: 700 }}> (Active)</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </td>
              <td>
                {r.isLate ? (
                  <span className="status-pill status-pill--red">
                    +{r.lateByMinutes}m
                  </span>
                ) : r._hasRecord ? (
                  <span className="status-pill status-pill--green">
                    On time
                  </span>
                ) : (
                  "—"
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SummaryChip({ label, count, color }) {
  return (
    <div className={`summary-chip summary-chip--${color}`}>
      <span className="summary-chip-count">{count}</span>
      <span className="summary-chip-label">{label}</span>
    </div>
  );
}

function KpiChip({ label, value, color, icon }) {
  return (
    <div className={`kpi-card kpi-card--${color}`}>
      <div className="kpi-icon">{icon}</div>
      <div className="kpi-body">
        <span className="kpi-value">{value}</span>
        <span className="kpi-label">{label}</span>
      </div>
    </div>
  );
}

function StatusPill({ resolved, fallback }) {
  // Priority: use the resolved smart status first
  const status = resolved?.status || fallback;
  const label = resolved?.label || fallback;

  const colorMap = {
    active: "green",
    absent: "red",
    on_leave: "amber",
    on_break: "blue",
    completed: "blue",
    holiday: "purple",
    weekend: "gray",
    present: "green",
    wfh: "blue",
    leave: "amber",
  };

  return (
    <span className={`status-pill status-pill--${colorMap[status] || "gray"}`}>
      {label || status}
    </span>
  );
}