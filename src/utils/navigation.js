// src/utils/navigation.js
export const ADMIN_NAV = [
  {
    section: "Main",
    items: [
      { to: "/admin/dashboard",     icon: "📊", label: "Dashboard"      },
      { to: "/admin/attendance",    icon: "📋", label: "Attendance"     },
      { to: "/admin/my-attendance", icon: "👤", label: "My Attendance"  },
      { to: "/admin/employees",     icon: "👥", label: "Employees"      },
      { to: "/admin/tasks",         icon: "✅", label: "Tasks"          },
      { to: "/admin/taskboard",     icon: "📌", label: "Task Board"     },
      { to: "/admin/meetings",      icon: "📅", label: "Meetings"       },
      { to: "/admin/leave",         icon: "🌴", label: "Leave Requests" },
      { to: "/admin/announcements", icon: "📢", label: "Announcements"  },
      { to: "/admin/holidays",      icon: "🎉", label: "Holidays"       },
      { to: "/admin/shifts",        icon: "🔄", label: "Shifts"         },
    ],
  },
  {
    section: "Reports",
    items: [
      { to: "/admin/reports",   icon: "📈", label: "Analytics" },
      { to: "/admin/settings",  icon: "⚙️", label: "Settings"  },
    ],
  },
];

export const LEAD_NAV = [
  {
    section: "My Team",
    items: [
      { to: "/lead/dashboard",     icon: "📊", label: "Team Dashboard"  },
      { to: "/lead/attendance",    icon: "📋", label: "Team Attendance" },
      { to: "/lead/my-attendance",  icon: "👤", label: "My Attendance"   },
      { to: "/lead/team",          icon: "👥", label: "My Team"         },
      { to: "/lead/tasks",         icon: "✅", label: "Tasks"           },
      { to: "/lead/taskboard",     icon: "📌", label: "Task Board"      },
      { to: "/lead/meetings",      icon: "📅", label: "Meetings"        },
      { to: "/lead/leave",         icon: "🌴", label: "Leave Requests"  },
      { to: "/lead/shifts",        icon: "🔄", label: "Shift Assign"    },
      { to: "/lead/announcements", icon: "📢", label: "Announcements"   },
    ],
  },
];

export const EMPLOYEE_NAV = [
  {
    section: "Main",
    items: [
      { to: "/employee/dashboard",     icon: "📊", label: "Dashboard"      },
      { to: "/employee/my-attendance", icon: "👤", label: "My Attendance"  },
      { to: "/employee/tasks",         icon: "✅", label: "My Tasks"       },
      { to: "/employee/taskboard",     icon: "📌", label: "Task Board"     },
      { to: "/employee/meetings",      icon: "📅", label: "Meetings"       },
      { to: "/employee/leave",         icon: "🌴", label: "Leave Requests" },
      { to: "/employee/announcements", icon: "📢", label: "Announcements"  },
    ],
  },
];