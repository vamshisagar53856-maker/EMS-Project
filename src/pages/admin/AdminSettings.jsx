// src/pages/admin/AdminSettings.jsx
import React, { useState, useEffect } from "react";
import { useOrgSettings } from "../../hooks/useFirestore";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../../firebase/config";
import { createAdminProfile, createOrgSettings } from "../../firebase/schema";
import { useAuth } from "../../context/AuthContext";
import { ADMIN_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";

export default function AdminSettings() {
  const { data: settings, loading } = useOrgSettings();
  const { userProfile } = useAuth();
  const [form, setForm] = useState({
    orgName: "Samriddhi Anveshana",
    workHoursPerDay: 8,
    lateThresholdMinutes: 15,
    financialYearStart: "April",
    leavePolicy: {
      casual: 12,
      sick: 12,
      annual: 21,
      autoApproveAfterDays: 3,
      maxCarryForward: 10,
    },
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    if (settings) {
      setForm({
        orgName: settings.orgName || "Samriddhi Anveshana",
        workHoursPerDay: settings.workHoursPerDay || 8,
        lateThresholdMinutes: settings.lateThresholdMinutes || 15,
        financialYearStart: settings.financialYearStart || "April",
        leavePolicy: settings.leavePolicy || {
          casual: 12,
          sick: 12,
          annual: 21,
          autoApproveAfterDays: 3,
          maxCarryForward: 10,
        },
      });
    }
  }, [settings]);

  function handleChange(e) {
    const { name, value } = e.target;
    if (name.startsWith("lp_")) {
      const field = name.replace("lp_", "");
      setForm((p) => ({
        ...p,
        leavePolicy: { ...p.leavePolicy, [field]: Number(value) },
      }));
    } else {
      setForm((p) => ({
        ...p,
        [name]:
          name === "workHoursPerDay" || name === "lateThresholdMinutes"
            ? Number(value)
            : value,
      }));
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    try {
      await setDoc(doc(db, "orgSettings", "config"), {
        ...form,
        updatedAt: serverTimestamp(),
      });
      setMsg("✅ Settings saved!");
    } catch (err) {
      setMsg("❌ " + err.message);
    }
    setSaving(false);
  }

  // One-time seed function — run once on fresh deploy
  async function handleSeedDefaults() {
    setSeeding(true);
    try {
      await createOrgSettings();
      setMsg("✅ Default org settings created!");
    } catch (err) {
      setMsg("❌ " + err.message);
    }
    setSeeding(false);
  }

  return (
    <Layout navItems={ADMIN_NAV} panelLabel="Admin Panel">
      <div className="page-header">
        <h1 className="page-title">Settings</h1>
      </div>

      {!settings && !loading && (
        <div className="form-card" style={{ marginBottom: "1.5rem" }}>
          <h3 className="form-card-title">🚀 First-Time Setup</h3>
          <p style={{ marginBottom: "1rem", color: "#666" }}>
            No org settings found. Click below to create default settings.
          </p>
          <button
            className="btn-primary"
            onClick={handleSeedDefaults}
            disabled={seeding}
          >
            {seeding ? "Creating…" : "Initialize Default Settings"}
          </button>
        </div>
      )}

      <div className="two-col-layout">
        <div className="form-card">
          <h3 className="form-card-title">Organization Settings</h3>
          {msg && (
            <div
              className={msg.startsWith("✅") ? "form-success" : "form-error"}
            >
              {msg}
            </div>
          )}
          <form onSubmit={handleSave}>
            <div className="form-group">
              <label>Organization Name</label>
              <input
                name="orgName"
                value={form.orgName}
                onChange={handleChange}
              />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Work Hours / Day</label>
                <input
                  name="workHoursPerDay"
                  type="number"
                  value={form.workHoursPerDay}
                  onChange={handleChange}
                  min={1}
                  max={24}
                />
              </div>
              <div className="form-group">
                <label>Late Threshold (min after 9 AM)</label>
                <input
                  name="lateThresholdMinutes"
                  type="number"
                  value={form.lateThresholdMinutes}
                  onChange={handleChange}
                  min={0}
                  max={120}
                />
              </div>
            </div>
            <div className="form-group">
              <label>Financial Year Start</label>
              <select
                name="financialYearStart"
                value={form.financialYearStart}
                onChange={handleChange}
              >
                {[
                  "January",
                  "February",
                  "March",
                  "April",
                  "July",
                  "October",
                ].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Saving…" : "Save Settings"}
            </button>
          </form>
        </div>

        <div className="form-card">
          <h3 className="form-card-title">Leave Policy</h3>
          <div className="form-grid">
            {[
              { key: "casual", label: "Casual Leave (days/year)" },
              { key: "sick", label: "Sick Leave (days/year)" },
              { key: "annual", label: "Annual Leave (days/year)" },
              {
                key: "autoApproveAfterDays",
                label: "Auto-approve after (days)",
              },
              { key: "maxCarryForward", label: "Max carry-forward (days)" },
            ].map(({ key, label }) => (
              <div key={key} className="form-group">
                <label>{label}</label>
                <input
                  name={`lp_${key}`}
                  type="number"
                  value={form.leavePolicy[key] ?? 0}
                  onChange={handleChange}
                  min={0}
                />
              </div>
            ))}
            <div className="form-group form-group--full">
              <button
                className="btn-primary"
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? "Saving…" : "Update Policy"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
