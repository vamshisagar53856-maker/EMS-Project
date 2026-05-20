/**
 * Utility functions for calculating employee status
 * Status: Active (present), On Leave, Absent, or Holiday
 */

/**
 * Determine employee status for a given date
 * @param {Object} attendance - Attendance record for the date
 * @param {Object[]} holidays - Array of holiday records
 * @param {Object[]} leaveRequests - Array of approved leave requests for the date
 * @param {string} dateStr - Date string "YYYY-MM-DD"
 * @returns {string} - "Active", "On Leave", "Absent", or "Holiday"
 */
export function calculateEmployeeStatus(
  attendance,
  holidays,
  leaveRequests,
  dateStr,
) {
  // Check if date is a holiday
  const isHoliday = holidays.some((h) => h.date === dateStr && !h.isOptional);
  if (isHoliday) {
    return "Holiday";
  }

  // Check if employee has approved leave for this date
  const hasApprovedLeave = leaveRequests.some((lr) => {
    if (lr.status !== "approved") return false;
    const fromDate = new Date(lr.fromDate);
    const toDate = new Date(lr.toDate);
    const checkDate = new Date(dateStr);
    return checkDate >= fromDate && checkDate <= toDate;
  });

  if (hasApprovedLeave) {
    return "On Leave";
  }

  // Check if attendance record exists with valid check-in
  if (attendance && attendance.checkIn) {
    return "Active";
  }

  // Otherwise, mark as absent
  return "Absent";
}

/**
 * Get status badge styling
 * @param {string} status - Status string
 * @returns {Object} - { backgroundColor, textColor, label }
 */
export function getStatusBadgeStyle(status) {
  const styles = {
    Active: {
      backgroundColor: "#10b981",
      textColor: "white",
      label: "✓ Active",
    },
    "On Leave": {
      backgroundColor: "#f59e0b",
      textColor: "white",
      label: "🌴 On Leave",
    },
    Absent: {
      backgroundColor: "#ef4444",
      textColor: "white",
      label: "✗ Absent",
    },
    Holiday: {
  backgroundColor: "#8b5cf6",
  textColor: "white",
  label: (
    <span
      style={{
        display: "flex",
        alignItems: "center",
        gap: "0.35rem",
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

      Holiday
    </span>
  ),
},
  };

  return styles[status] || styles.Absent;
}

/**
 * Calculate attendance statistics for a month
 * @param {Object[]} attendanceRecords - Array of attendance records for the month
 * @param {Object[]} holidays - Array of all holidays
 * @param {Object[]} leaveRequests - Array of approved leave requests
 * @param {number} year
 * @param {number} month
 * @returns {Object} - { present, absent, leave, holiday, working_days }
 */
export function calculateMonthlyStats(
  attendanceRecords,
  holidays,
  leaveRequests,
  year,
  month,
) {
  const monthStr = String(month).padStart(2, "0");
  const now = new Date();
  const isCurrentMonth =
    now.getFullYear() === year && now.getMonth() + 1 === month;

  let present = 0;
  let absent = 0;
  let onLeave = 0;
  let holiday = 0;
  let workingDays = 0;

  // Get the last day of the month
  const lastDay = isCurrentMonth
    ? now.getDate()
    : new Date(year, month, 0).getDate();

  // Iterate through each day in the month
  for (let d = 1; d <= lastDay; d++) {
    const dd = String(d).padStart(2, "0");
    const dateStr = `${year}-${monthStr}-${dd}`;
    const dayOfWeek = new Date(year, month - 1, d).getDay();

    // Skip weekends (Saturday = 6, Sunday = 0)
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      continue;
    }

    workingDays++;

    // Find attendance record for this date
    const attRec = attendanceRecords.find((a) => a.date === dateStr);

    // Check status
    const status = calculateEmployeeStatus(
      attRec,
      holidays,
      leaveRequests,
      dateStr,
    );

    switch (status) {
      case "Active":
        present++;
        break;
      case "On Leave":
        onLeave++;
        break;
      case "Holiday":
        holiday++;
        workingDays--; // Don't count holidays in working days
        break;
      case "Absent":
      default:
        absent++;
        break;
    }
  }

  return {
    present,
    absent,
    onLeave,
    holiday,
    workingDays,
  };
}

/**
 * Generate status report for all employees
 * @param {Object[]} employees - Array of employee records
 * @param {Object[]} attendanceRecords - Attendance records for the date
 * @param {Object[]} holidays - Array of holidays
 * @param {Object[]} leaveRequests - Array of leave requests
 * @param {string} dateStr - Date string "YYYY-MM-DD"
 * @returns {Object[]} - Array of { userId, employeeId, displayName, status, checkInTime }
 */
export function generateDailyStatusReport(
  employees,
  attendanceRecords,
  holidays,
  leaveRequests,
  dateStr,
) {
  return employees.map((emp) => {
    const attRec = attendanceRecords.find((a) => a.userId === emp.uid);
    const empLeaveRequests = leaveRequests.filter(
      (lr) => lr.userId === emp.uid,
    );

    const status = calculateEmployeeStatus(
      attRec,
      holidays,
      empLeaveRequests,
      dateStr,
    );

    return {
      userId: emp.uid,
      employeeId: emp.employeeId,
      displayName: emp.displayName,
      department: emp.department,
      status,
      checkInTime: attRec ? attRec.checkIn : null,
      checkOutTime: attRec ? attRec.checkOut : null,
      hoursWorked: attRec ? attRec.hoursWorked : 0,
    };
  });
}
