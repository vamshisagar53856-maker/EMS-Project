// src/components/common/Layout.jsx
import React, { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { leaveMeeting } from "../../hooks/useFirestore";

function getInitials(name = "") {
  return name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
}

function getAvatarColor(name = "") {
  const colors = ["#4f46e5","#0ea5e9","#10b981","#f59e0b","#ef4444","#8b5cf6","#ec4899"];
  let hash = 0;
  for (let c of name) hash = c.charCodeAt(0) + hash * 31;
  return colors[Math.abs(hash) % colors.length];
}

export default function Layout({ navItems, panelLabel, children }) {
  const { userProfile, logout } = useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleLogout() {
    // If user is in a meeting, clear status on logout
    if (userProfile?.inMeeting) {
      await leaveMeeting(userProfile.uid);
    }
    await logout();
    navigate("/login", { replace: true });
  }

  async function handleLeaveMeeting() {
    await leaveMeeting(userProfile.uid);
  }

  const avatarBg = getAvatarColor(userProfile?.displayName || "");
  const initials  = getInitials(userProfile?.displayName);
  const isInMeeting = userProfile?.inMeeting === true;

  return (
    <div className={`layout ${collapsed ? "layout--collapsed" : ""}`}>
      {mobileOpen && (
        <div className="layout-overlay" onClick={() => setMobileOpen(false)} />
      )}

      {/* ── Sidebar ─────────────────────────────── */}
      <aside className={`sidebar ${mobileOpen ? "sidebar--open" : ""}`}>
        {/* Branding */}
        <div className="sidebar-brand">
          <div className="sidebar-logo">
  <img
    src="/logo.png"
    alt="Logo"
    className="sidebar-logo-img"
  />
</div>
          {!collapsed && (
            <div className="sidebar-brand-text">
              <span className="sidebar-brand-name">Samriddhi</span>
              <span className="sidebar-brand-sub">Anveshana</span>
            </div>
          )}
          <button
            className="sidebar-collapse-btn"
            onClick={() => setCollapsed(!collapsed)}
            title={collapsed ? "Expand" : "Collapse"}
          >
            {collapsed ? "▶" : "◀"}
          </button>
        </div>

        {/* Panel label */}
        {!collapsed && (
          <div className="sidebar-panel-label">{panelLabel}</div>
        )}

        {/* Navigation */}
        <nav className="sidebar-nav">
          {navItems.map((section) => (
            <div key={section.section} className="sidebar-section">
              {!collapsed && (
                <span className="sidebar-section-label">{section.section}</span>
              )}
              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `sidebar-nav-item ${isActive ? "sidebar-nav-item--active" : ""}`
                  }
                  title={collapsed ? item.label : ""}
                  onClick={() => setMobileOpen(false)}
                >
                  <span className="sidebar-nav-icon">{item.icon}</span>
                  {!collapsed && (
                    <span className="sidebar-nav-label">{item.label}</span>
                  )}
                  {!collapsed && item.badge ? (
                    <span className="sidebar-badge">{item.badge}</span>
                  ) : null}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        {/* In-meeting banner (collapsed: icon only) */}
        {isInMeeting && (
          <div className={`sidebar-meeting-banner ${collapsed ? "sidebar-meeting-banner--collapsed" : ""}`}>
            {!collapsed ? (
              <>
                <span className="sidebar-meeting-pulse" />
                <span className="sidebar-meeting-text">In Meeting</span>
                <button
                  className="sidebar-meeting-leave"
                  onClick={handleLeaveMeeting}
                  title="Leave meeting"
                >
                  ✕
                </button>
              </>
            ) : (
              <span
                className="sidebar-meeting-pulse"
                title="In Meeting — click to leave"
                onClick={handleLeaveMeeting}
                style={{ cursor: "pointer" }}
              />
            )}
          </div>
        )}

        {/* User profile + logout */}
        <div className="sidebar-user">
          {/* Avatar with green dot if in meeting */}
          <div className="sidebar-avatar-wrap">
            <div
              className="sidebar-avatar"
              style={{ backgroundColor: avatarBg }}
            >
              {initials}
            </div>
            {isInMeeting && <span className="sidebar-meeting-dot" />}
          </div>

          {!collapsed && (
            <div className="sidebar-user-info">
              <span className="sidebar-user-name">
                {userProfile?.displayName || "Loading…"}
              </span>
              <span className="sidebar-user-id">
                {isInMeeting
                  ? <span className="sidebar-inmeet-label">● In Meeting</span>
                  : userProfile?.employeeId || ""}
              </span>
            </div>
          )}
          <button
            className="sidebar-logout-btn"
            onClick={handleLogout}
            title="Sign out"
          >
            ⏻
          </button>
        </div>
      </aside>

      {/* ── Main content ────────────────────────── */}
      <div className="layout-main">
        <header className="layout-topbar">
          <button
            className="topbar-menu-btn"
            onClick={() => setMobileOpen(true)}
          >
            ☰
          </button>
          <span className="topbar-title">{panelLabel}</span>
          <div className="topbar-avatar-wrap">
            <div
              className="topbar-avatar"
              style={{ backgroundColor: avatarBg }}
            >
              {initials}
            </div>
            {isInMeeting && <span className="topbar-meeting-dot" />}
          </div>
        </header>

        <main className="layout-content">{children}</main>
      </div>
    </div>
  );
}