// IMPLEMENTATION GUIDE: New HRMS Features
// ============================================================
// This document explains the three new features added to your HRMS
// ============================================================

/\*\*

- FEATURE 1: ACTIVE/INACTIVE STATUS (Active/On Leave/Absent/Holiday)
- ================================================================
-
- What Changed:
- - Employee status is now intelligently calculated based on:
- 1.  Attendance record (check-in/check-out)
- 2.  Approved leave requests
- 3.  Company holidays
-
- Status Values:
- - "Active" (✓) - Employee has checked in OR has attendance record
- - "On Leave" (🌴) - Employee has approved leave for this date
- - "Holiday" (🎉) - Date is a company holiday (automatic, no absent mark)
- - "Absent" (✗) - No attendance record and not on leave/holiday
-
- Implementation Files:
- - src/utils/statusCalculations.js - Status calculation logic
- - src/hooks/useFirestore.js - calculateEmployeeStatus function
- - src/pages/admin/AdminAttendance.jsx - Updated to show new status
-
- How to Use:
- - Admin goes to Attendance → Today tab
- - Status column now shows: Active, On Leave, Absent, or Holiday
- - Filter by status using the Status dropdown
- - Example: "Holiday" employees won't be marked absent
    \*/

/\*\*

- FEATURE 2: HOLIDAY MANAGEMENT
- =============================
-
- What Changed:
- - Admins can now define company holidays
- - Holidays automatically prevent "Absent" marking for employees
- - Two types: Mandatory and Optional holidays
-
- Mandatory Holiday:
- - All employees get the day off
- - Absence automatically marked as "Holiday"
- - No leave balance deduction needed
-
- Optional Holiday:
- - Employees can work if they want
- - Still marked as "Holiday" in attendance but shows as optional
- - Helps track casual holidays or religious observances
-
- Admin Interface:
- - Path: /admin/holidays
- - Button: "+ Add Holiday"
- - Fields:
- - Date: YYYY-MM-DD format
- - Holiday Name: e.g., "Independence Day", "Diwali"
- - Description: Optional notes
- - Type: Mandatory or Optional checkbox
-
- Database Structure:
- Collection: holidays/{holidayId}
- {
- date: "2025-01-26",
- name: "Republic Day",
- isOptional: false,
- description: "National holiday",
- createdAt: Timestamp,
- updatedAt: Timestamp
- }
-
- Usage Example:
- 1.  Go to Admin Panel → Holidays
- 2.  Click "+ Add Holiday"
- 3.  Enter: Date = 2025-08-15, Name = "Independence Day"
- 4.  Toggle "Optional Holiday" if needed
- 5.  Click "Add Holiday"
- 6.  On that date, all employees marked absent → "Holiday" status
- 7.  Download attendance CSV will show "Holiday" status, not "Absent"
-
- Hooks Available:
- - useHolidays() - Get all active holidays
- - isHolidayDate(dateStr) - Check if date is a holiday
- - addHoliday(date, name, isOptional, description) - Add new holiday
- - updateHoliday(holidayId, updates) - Update holiday
- - deleteHoliday(holidayId) - Soft delete (update status)
    \*/

/\*\*

- FEATURE 3: SHIFT MANAGEMENT
- ===========================
-
- What Changed:
- - Admins and Team Leads can define work shifts
- - Shifts are assigned to individual employees
- - Shift timing linked with attendance records
- - Supports multiple shift types (morning, evening, night, custom)
-
- Components:
- A) SHIFT DEFINITIONS
- - Define different shift timings
- - Specify start time, end time, break duration
- - Admin Panel → Shifts → "Shift Definitions" tab
-
- B) SHIFT ASSIGNMENTS
- - Assign shifts to employees
- - Set effective date ranges
- - Track shift history
- - Admin Panel → Shifts → "Shift Assignments" tab
-
- Shift Definition Structure:
- Collection: shifts/{shiftId}
- {
- name: "Morning Shift",
- description: "Standard 9 to 5 shift",
- startTime: "09:00", // 24-hour format
- endTime: "17:00",
- breakDuration: 60, // minutes
- isActive: true,
- createdAt: Timestamp,
- updatedAt: Timestamp
- }
-
- Shift Assignment Structure:
- Collection: shiftAssignments/{assignmentId}
- {
- userId: "uid123",
- employeeId: "EMP-001",
- displayName: "John Doe",
- shiftId: "shift123",
- shiftName: "Morning Shift",
- startTime: "09:00",
- endTime: "17:00",
- fromDate: "2025-01-01",
- toDate: null, // null = ongoing
- isActive: true,
- createdAt: Timestamp,
- updatedAt: Timestamp
- }
-
- How to Create Shifts:
- 1.  Go to Admin Panel → Shifts
- 2.  Click on "Shift Definitions" tab
- 3.  Click "+ Create Shift"
- 4.  Fill form:
- - Shift Name: "Morning", "Evening", "Night", or custom
- - Start Time: 09:00 (24-hour format)
- - End Time: 17:00
- - Break Duration: 60 minutes
- - Description: Optional
- 5.  Click "Create Shift"
- 6.  System stores in shifts collection
-
- Pre-defined Shift Templates:
- - Morning Shift: 09:00-17:00 (60 min break)
- - Evening Shift: 14:00-22:00 (45 min break)
- - Night Shift: 22:00-06:00 (60 min break)
- - Can create custom shifts as needed
-
- How to Assign Shifts to Employees:
- 1.  Go to Admin Panel → Shifts
- 2.  Click on "Shift Assignments" tab
- 3.  Click "+ Assign Shift"
- 4.  Fill form:
- - Employee: Select from dropdown
- - Shift: Select predefined shift
- - From Date: When assignment starts
- - To Date: When assignment ends (optional for ongoing)
- 5.  Click "Assign Shift"
- 6.  Employee now assigned to this shift
- 7.  Can end assignment anytime by clicking "End" button
-
- Active Shift Lookup:
- - When employee checks in, system finds active shift for that date
- - Used to validate check-in/check-out times
- - Can support flexible check-in within shift window
-
- Hooks Available:
- - useShifts() - Get all active shift definitions
- - useAllShifts() - Get all shifts including inactive
- - addShift(name, desc, start, end, breakDuration) - Create shift
- - updateShift(shiftId, updates) - Update shift
-
- - useEmployeeShiftAssignments(userId) - Get employee's shifts
- - useAllShiftAssignments() - Get all assignments
- - getActiveShiftForDate(userId, dateStr) - Find active shift on date
- - assignShiftToEmployee({...params}) - Assign shift
- - updateShiftAssignment(assignmentId, updates) - Update assignment
- - deactivateShiftAssignment(assignmentId) - End assignment
-
- Future Enhancements:
- - Shift-based late detection (calculate lateness from shift start)
- - Shift rotation management
- - Shift swapping between employees
- - Shift preference/bidding system
- - Shift cost/incentive calculations
    \*/

/\*\*

- INTEGRATION POINTS
- ==================
-
- 1.  Attendance Check-In/Out:
- - Now considers shift timings
- - Can extend to validate check-in within shift window
- - Late detection can be based on shift start time
-
- 2.  Leave Request Processing:
- - Leave requests now considered in status calculation
- - Approved leave → "On Leave" status (no absent mark)
- - Integrates with leaveBalance deduction
-
- 3.  Dashboard Reports:
- - Can show shift-wise attendance
- - Holiday impact on attendance metrics
- - Leave vs Absent distinction
-
- 4.  Employee Self-Service:
- - Can view assigned shift and timings
- - Can request shift changes (future feature)
- - Can see holiday calendar
    \*/

/\*\*

- DATABASE MIGRATION
- =================
-
- New Collections Created:
- - holidays
- - shifts
- - shiftAssignments
-
- Changes to Existing Collections:
- - No changes to attendance collection needed
- - No changes to users collection needed
- - Status calculation happens at application level
-
- Firestore Rules:
- Add these rules for new collections (optional):
-
- match /holidays/{document=\*\*} {
- allow read: if request.auth != null;
- allow write: if request.auth.token.role == "admin";
- }
-
- match /shifts/{document=\*\*} {
- allow read: if request.auth != null;
- allow write: if request.auth.token.role == "admin" || request.auth.token.role == "lead";
- }
-
- match /shiftAssignments/{document=\*\*} {
- allow read: if request.auth != null;
- allow write: if request.auth.token.role == "admin" || request.auth.token.role == "lead";
- }
  \*/

/\*\*

- API REFERENCE - STATUS CALCULATIONS
- ===================================
-
- calculateEmployeeStatus(attendance, holidays, leaveRequests, dateStr)
- Returns: "Active" | "On Leave" | "Holiday" | "Absent"
-
- getStatusBadgeStyle(status)
- Returns: { backgroundColor, textColor, label }
- Used for UI styling
-
- calculateMonthlyStats(attendanceRecords, holidays, leaveRequests, year, month)
- Returns: { present, absent, onLeave, holiday, workingDays }
-
- generateDailyStatusReport(employees, attendance, holidays, leaveRequests, dateStr)
- Returns: Array of daily status for all employees
  \*/

/\*\*

- EXAMPLES
- ========
-
- Example 1: Check Employee Status for Today
- import { useAllTodayAttendance, useHolidays, useAllLeaveRequests } from '../../hooks/useFirestore';
- import { calculateEmployeeStatus } from '../../utils/statusCalculations';
-
- const { data: attendance } = useAllTodayAttendance();
- const { data: holidays } = useHolidays();
- const { data: leaves } = useAllLeaveRequests();
-
- const empAttendance = attendance.find(a => a.userId === userId);
- const empLeaves = leaves.filter(l => l.userId === userId);
- const status = calculateEmployeeStatus(empAttendance, holidays, empLeaves, getTodayStr());
- // Returns: "Active", "On Leave", "Holiday", or "Absent"
-
- Example 2: Get All Holidays for Display
- const { data: holidays } = useHolidays();
- holidays.forEach(h => {
- console.log(`${h.date}: ${h.name} (${h.isOptional ? 'Optional' : 'Mandatory'})`);
- });
-
- Example 3: Assign Shift to Employee
- const selectedShift = shifts.find(s => s.id === shiftId);
- await assignShiftToEmployee({
- userId: employee.uid,
- employeeId: employee.employeeId,
- displayName: employee.displayName,
- shiftId: selectedShift.id,
- shiftName: selectedShift.name,
- startTime: selectedShift.startTime,
- endTime: selectedShift.endTime,
- fromDate: "2025-01-01",
- toDate: null, // ongoing
- });
-
- Example 4: Get Employee's Current Shift
- const currentShift = await getActiveShiftForDate(userId, getTodayStr());
- if (currentShift) {
- console.log(`Working shift: ${currentShift.startTime} - ${currentShift.endTime}`);
- }
  \*/

/\*\*

- TROUBLESHOOTING
- ===============
-
- Q: Holiday is created but not showing in status?
- A: Make sure:
- 1. Holiday date is exact format "YYYY-MM-DD"
- 2. Holiday.isOptional is false for mandatory holiday
- 3. No attendance record exists for that date
- 4. Hard refresh browser cache
-
- Q: Shift assignment not taking effect?
- A: Check:
- 1. Shift assignment fromDate <= today
- 2. Shift assignment toDate is null or >= today
- 3. isActive field is true
- 4. Employee hasn't been assigned overlapping shifts
-
- Q: Employee still showing "Absent" on holiday?
- A: Verify:
- 1. Holiday exists in holidays collection
- 2. Holiday date exactly matches attendance date
- 3. Status calculation includes this holiday
- 4. Check browser console for errors
-
- Q: Leave showing as "Absent" instead of "On Leave"?
- A: Ensure:
- 1. Leave request status is "approved"
- 2. Leave date range includes current date
- 3. useAllLeaveRequests hook is properly loading data
- 4. Firestore query permissions allow reading leaveRequests
     \*/
