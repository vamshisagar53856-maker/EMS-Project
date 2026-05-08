# HRMS Features - Quick Start Guide

## 🎯 Overview

Your HRMS now has three new powerful features:

1. **Active/Inactive Status** - Automatic employee status tracking
2. **Holiday Management** - Define company holidays
3. **Shift Management** - Create and assign work shifts

---

## 🎉 Feature 1: Active/Inactive Status

### What It Does

Employees are automatically marked as:

- ✓ **Active** - Employee checked in today
- 🌴 **On Leave** - Has approved leave request for today
- 🎉 **Holiday** - Today is a company holiday
- ✗ **Absent** - No check-in and not on leave/holiday

### Where to See It

**Admin Panel → Attendance → Today Tab**

### How It Works

The system automatically:

1. Checks if employee has attendance (check-in)
2. Checks if it's a company holiday
3. Checks if employee has approved leave
4. Assigns appropriate status

### Example

- **Scenario**: Jan 26 is Republic Day (holiday)
- **Before**: Employees marked "Absent" unless they checked in
- **After**: Automatically marked "Holiday" (no absent penalty)

### Filtering

Use the Status filter dropdown to view:

- All Status
- Active only
- Absent only
- On Leave only
- Holiday only

---

## 🎉 Feature 2: Holiday Management

### Access

**Admin Panel → Holidays** (new menu item)

### Quick Steps

#### Step 1: Go to Holidays Page

1. Click "Admin Panel" button
2. Look for "🎉 Holidays" in navigation menu
3. Click to open Holiday Management

#### Step 2: Add a Holiday

1. Click **"+ Add Holiday"** button
2. Fill in the form:
   - **Date**: Pick the date (2025-01-26)
   - **Holiday Name**: "Republic Day"
   - **Description**: Optional notes
   - **Type**:
     - Uncheck "Optional" for **Mandatory Holiday** (everyone gets day off)
     - Check "Optional" for **Casual Holiday** (optional observance)
3. Click **"Add Holiday"**
4. Holiday appears in the list

#### Step 3: View Holidays

- **Upcoming Holidays**: Shows future holidays
- **Past Holidays**: Shows historical holidays
- **Filter by Year**: Use dropdown to filter by year

### Holiday Types

**Mandatory Holiday** (Recommended for national holidays)

- All employees automatically get this day off
- No absence penalty
- No leave balance deduction
- Example: Republic Day, Independence Day

**Optional Holiday** (For optional observances)

- Employees can choose to work or not
- Still tracked as "Holiday" if not worked
- Good for cultural/religious holidays
- Example: Diwali, Eid, Christmas

### Typical Holidays to Add

```
2025-01-26: Republic Day (Mandatory)
2025-03-08: Maha Shivaratri (Optional)
2025-03-25: Holi (Optional)
2025-04-11: Good Friday (Optional)
2025-04-14: Ambedkar Jayanti (Mandatory)
2025-08-15: Independence Day (Mandatory)
2025-10-02: Gandhi Jayanti (Mandatory)
2025-10-20: Diwali (Optional)
2025-12-25: Christmas (Optional)
```

### CSV Download

After adding holidays:

1. Filter by year using dropdown
2. Click "⬇ Download CSV"
3. Get list of all holidays for record-keeping

---

## ⏰ Feature 3: Shift Management

### Access

**Admin Panel → Shifts** (new menu item)

### Part 1: Define Shifts (Shift Definitions)

#### What It Does

Create different work shift templates that employees can be assigned to.

#### Pre-defined Shifts

The system includes 3 standard shifts:

- **Morning Shift**: 09:00 - 17:00 (9 to 5)
- **Evening Shift**: 14:00 - 22:00 (2 PM to 10 PM)
- **Night Shift**: 22:00 - 06:00 (10 PM to 6 AM)

#### Create Custom Shift

1. Go to **Admin Panel → Shifts**
2. Make sure you're on **"Shift Definitions"** tab
3. Click **"+ Create Shift"**
4. Fill form:
   - **Shift Name**: "Custom Shift" or "Second Shift"
   - **Start Time**: 10:00 (24-hour format)
   - **End Time**: 18:00
   - **Break Duration**: 60 minutes
   - **Description**: Optional notes
5. Click **"Create Shift"**
6. Shift is now available for assignment

#### Example Shifts

```
Morning Shift:     09:00 - 17:00 (60 min break)
Evening Shift:     14:00 - 22:00 (45 min break)
Night Shift:       22:00 - 06:00 (60 min break)
Split Shift:       09:00 - 13:00 + 16:00 - 20:00
Flexible Shift:    08:00 - 18:00 (60 min break, flexible timing)
```

### Part 2: Assign Shifts to Employees (Shift Assignments)

#### What It Does

Assign created shifts to individual employees with date ranges.

#### How to Assign

**Step 1**: Go to **Admin Panel → Shifts**

**Step 2**: Click on **"Shift Assignments"** tab

**Step 3**: Click **"+ Assign Shift"**

**Step 4**: Fill the form:

```
Employee:   Select from dropdown (John Doe)
Shift:      Select from list (Morning Shift: 09:00-17:00)
From Date:  When does employee start this shift (2025-01-01)
To Date:    When does employee stop this shift (leave blank for ongoing)
```

**Step 5**: Click **"Assign Shift"**

**Step 6**: Assignment is now active

#### Examples

**Example 1: Permanent Assignment**

```
Employee: Rajesh Kumar
Shift: Morning Shift
From Date: 2025-01-01
To Date: (leave blank)
Effect: Rajesh works morning shift indefinitely starting Jan 1
```

**Example 2: Time-bound Assignment**

```
Employee: Priya Singh
Shift: Night Shift
From Date: 2025-02-01
To Date: 2025-02-28
Effect: Priya works night shift only in February
```

**Example 3: Shift Change**

```
Original: Amit - Morning Shift (2024-01-01 to now)
Action: Click "End" to deactivate
New: Create new assignment: Amit - Evening Shift (2025-02-01 onwards)
Effect: Amit switches from morning to evening shift
```

#### View Active Assignments

- "Shift Assignments" tab shows all active assignments
- Shows employee name, assigned shift, and timing
- Shows "From Date" and "To Date" (or "Ongoing")
- Shows current status (Active/Inactive)

#### Deactivate Assignment

1. Find assignment in list
2. Click **"End"** button
3. Assignment becomes inactive
4. Employee is unassigned from shift

### Typical Shift Setup

For a 24/7 operation:

```
Create Shifts:
- Morning Shift: 06:00-14:00
- Evening Shift: 14:00-22:00
- Night Shift: 22:00-06:00

Assign based on team:
- Team A: Morning (Jan-Mar)
- Team B: Evening (Jan-Mar)
- Team C: Night (Jan-Mar)
Then rotate quarterly
```

For standard office:

```
Create Shifts:
- Morning: 08:00-16:00
- Standard: 09:00-17:00
- Evening: 11:00-19:00

Assign:
- Senior staff: Standard (flexible)
- Support team: Morning
- Customer service: Morning & Evening (both groups)
```

---

## 📊 Integration Examples

### Example 1: Complete Workflow for a Day

**Scenario**: Monday, August 15 (Independence Day), 2025

**Setup Done Earlier**:

- Created Holiday: 2025-08-15 "Independence Day" (Mandatory)
- Created Shift: Morning Shift (09:00-17:00)
- Assigned: Employees to shifts

**What Happens on August 15**:

- Employee Rajesh: No check-in (holiday)
  - Status: **Holiday** ✓ (not marked absent)
- Employee Priya: On leave request approved for Aug 14-16
  - Status: **On Leave** ✓ (takes precedence)
- Employee Amit: Checked in at 09:15
  - Status: **Active** ✓ (working on optional holiday)
- Employee Meera: No check-in, no special status
  - Status: **Absent** ✗ (but it's a holiday!)

**Admin View**:

- Attendance page shows mix of: Holiday, On Leave, Active, Absent
- Download CSV shows all statuses correctly
- Holiday doesn't unfairly mark mandatory holiday observers as absent

### Example 2: Shift-based Check-in

**Setup**:

- Rajesh assigned to Night Shift (22:00-06:00)
- System knows he should check-in between 21:45-22:00

**What Happens**:

- Rajesh checks in at 21:55: **Valid** (within shift time)
- Rajesh checks in at 08:00: **Potentially late** (after shift end)
- System can flag or allow based on policy

### Example 3: Monthly Attendance Report

**Inputs**:

- Holidays: 2 days (Aug 15, Aug 30)
- Employee A: 18 days present, 1 day on leave, 2 days holiday
- Employee B: 17 days present, 3 days absent, 2 days holiday

**Calculation**:

```
Working days in August: 22 (22 Sat-Sun excluded)
- Minus 2 holidays: 20 effective working days

Employee A:
- Present: 18 days
- On Leave: 1 day (deducted from leave balance)
- Holiday: 2 days (not counted against them)
- Attendance %: 18/20 = 90%

Employee B:
- Present: 17 days
- Absent: 3 days
- Holiday: 2 days (not counted)
- Attendance %: 17/20 = 85%
```

---

## 🚀 Next Steps (In Future)

These features can be extended with:

1. **Leave Integration**
   - Link leaves to shift-based calculations
   - Show remaining leave balance by leave type
   - Holiday calendar sync

2. **Shift Rotation**
   - Automatic shift rotation schedules
   - Notification for upcoming shift changes
   - Shift swap requests between employees

3. **Advanced Reports**
   - Shift-wise attendance analysis
   - Holiday impact on metrics
   - Leave utilization trends
   - Department-wise status dashboard

4. **Performance Metrics**
   - Attendance scoring (with holiday-adjusted calculations)
   - Department rankings
   - Holiday observance tracking
   - Leave vs Absent distinction in reports

5. **Mobile Integration**
   - View assigned shift on mobile app
   - Holiday alerts
   - Shift swap notifications

---

## ❓ FAQs

**Q: Do I need to manually update status?**
A: No! Status is calculated automatically based on attendance, leaves, and holidays.

**Q: What if employee works on a holiday?**
A: They still show as "Holiday" status but have an attendance record. Use CSV export to see who worked.

**Q: Can I change a shift timing after assigning?**
A: Yes. Edit the shift in "Shift Definitions" tab. It affects future attendance calculations.

**Q: How do I remove an employee from a shift?**
A: Click "End" button next to their assignment in "Shift Assignments" tab.

**Q: What if a date has both holiday and leave?**
A: Leave status takes priority if employee requested leave. You'll see "On Leave" status.

**Q: Can employees see holidays?**
A: Future feature. Currently admin-only. You can share the holiday calendar separately.

**Q: Do I need Firestore permission changes?**
A: Recommended but optional. New collections: `holidays`, `shifts`, `shiftAssignments`. Only admins write, all can read.

---

## 📞 Support

For issues or questions:

1. Check the FEATURE_IMPLEMENTATION_GUIDE.md file
2. Review Firebase schema.js for data structure
3. Check browser console for errors
4. Ensure all Firestore collections are created

---

## ✅ Verification Checklist

After implementation, verify:

- [ ] Can add holidays in Admin → Holidays
- [ ] Holiday appears in status calculation
- [ ] Can create shifts in Admin → Shifts
- [ ] Can assign shifts to employees
- [ ] Attendance shows correct status (Active/On Leave/Holiday/Absent)
- [ ] CSV download includes all new statuses
- [ ] Employees with approved leave show "On Leave" status
- [ ] Holiday employees don't show as "Absent"
- [ ] Shift assignments can be ended/deactivated
- [ ] Year filter works in Holiday page

---

Good luck with your HRMS system! 🎉
