// src/pages/lead/LeadAnnouncements.jsx
import React, { useState, useRef } from "react";
import { useAuth } from "../../context/AuthContext";
import { useLeadData } from "../../context/LeadContext";
import {
  formatDate,
  formatTime,
} from "../../hooks/useFirestore";
import {
  doc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  addDoc,
  collection,
} from "firebase/firestore";
import {
  ref as storageRef,
  uploadBytes,
  getDownloadURL,
} from "firebase/storage";
import { db, storage } from "../../firebase/config";
import { LEAD_NAV } from "../../utils/navigation";
import Layout from "../../components/common/Layout";

const ACCEPT = "image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt";
const MAX_MB = 10;

function fileIcon(name = "") {
  if (/\.(jpg|jpeg|png|gif|webp|svg)$/i.test(name)) return "🖼️";
  if (/\.pdf$/i.test(name)) return "📄";
  if (/\.(doc|docx)$/i.test(name)) return "📝";
  if (/\.(xls|xlsx)$/i.test(name)) return "📊";
  if (/\.(ppt|pptx)$/i.test(name)) return "📑";
  return "📎";
}

async function uploadAttachment(file, announcementId) {
  const path = `announcements/${announcementId}/${Date.now()}_${file.name}`;
  const sRef = storageRef(storage, path);
  await uploadBytes(sRef, file);
  const url = await getDownloadURL(sRef);
  return { name: file.name, url, type: file.type };
}

const priorityIcon = { high: "🔴", medium: "🟡", low: "🟢" };
const emptyForm = { title: "", message: "", priority: "medium" };

export default function LeadAnnouncements() {
  const { userProfile } = useAuth();
  const { announcements, announcementsLoading: loading, members: users } = useLeadData();

  const [form, setForm] = useState(emptyForm);
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const [files, setFiles] = useState([]);
  const fileRef = useRef();

  const [expandedId, setExpandedId] = useState(null);
  const [deleting, setDeleting] = useState({});

  const [editItem, setEditItem] = useState(null);
  const [editForm, setEditForm] = useState(emptyForm);
  const [editSaving, setEditSaving] = useState(false);
  const [editMsg, setEditMsg] = useState("");

  function handleFileChange(e) {
    const selected = Array.from(e.target.files || []);
    const valid = selected.filter((f) => f.size <= MAX_MB * 1024 * 1024);
    if (valid.length < selected.length) {
      setMsg(`Some files exceeded ${MAX_MB}MB and were skipped.`);
    }
    setFiles((p) => [...p, ...valid]);
  }

  async function handlePost(e) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    try {
      const docRef = await addDoc(collection(db, "announcements"), {
        ...form,
        postedBy: userProfile.uid,
        postedByName: userProfile.displayName,
        audience: "all",
        readBy: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (files.length > 0) {
  const uploaded = await Promise.all(
    files.map((f) => uploadAttachment(f, docRef.id))
  );

  await updateDoc(doc(db, "announcements", docRef.id), {
    attachments: uploaded,
    updatedAt: serverTimestamp(),
  });
}

      setMsg("✅ Posted successfully!");
      setForm(emptyForm);
      setFiles([]);
    } catch (err) {
      setMsg("❌ " + err.message);
    }
    setSaving(false);
  }

  function openEdit(a) {
    setEditItem(a);
    setEditForm({ title: a.title, message: a.message, priority: a.priority });
    setEditMsg("");
  }

  async function handleEditSave() {
    setEditSaving(true);
    try {
      await updateDoc(doc(db, "announcements", editItem.id), {
        ...editForm,
        updatedAt: serverTimestamp(),
      });
      setEditMsg("✅ Updated!");
      setTimeout(() => {
        setEditItem(null);
        setEditMsg("");
      }, 900);
    } catch (err) {
      setEditMsg("❌ " + err.message);
    }
    setEditSaving(false);
  }

  async function handleDelete(id) {
    if (!window.confirm("Delete this announcement?")) return;
    setDeleting((d) => ({ ...d, [id]: true }));
    try {
      await deleteDoc(doc(db, "announcements", id));
    } catch (err) {
      console.error(err);
    }
    setDeleting((d) => ({ ...d, [id]: false }));
  }

  function getReadStatus(a) {
    const readSet = new Set(a.readBy || []);
    const relevant = users.filter((u) => u.role !== "admin");
    return {
      read: relevant.filter((u) => readSet.has(u.uid)),
      unread: relevant.filter((u) => !readSet.has(u.uid)),
    };
  }

  return (
    <Layout navItems={LEAD_NAV} panelLabel="Team Lead Panel">
      <div className="page-header">
        <h1 className="page-title">Announcements</h1>
      </div>

      <div className="two-col-layout">
        <div className="form-card">
          <h3 className="form-card-title">Post Team Announcement</h3>
          {msg && (
            <div className={msg.startsWith("✅") ? "form-success" : "form-error"}>
              {msg}
            </div>
          )}
          <form onSubmit={handlePost}>
            <div className="form-group">
              <label>Title *</label>
              <input
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                required
                placeholder="Announcement title"
              />
            </div>
            <div className="form-group">
              <label>Message *</label>
              <textarea
                value={form.message}
                onChange={(e) => setForm((p) => ({ ...p, message: e.target.value }))}
                required
                rows={4}
              />
            </div>
            <div className="form-group">
              <label>Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}
              >
                <option value="high">🔴 High</option>
                <option value="medium">🟡 Medium</option>
                <option value="low">🟢 Low</option>
              </select>
            </div>
            <div className="form-group">
              <label>Attachments (images / docs, max {MAX_MB} MB each)</label>
              <div className="attachment-drop-zone" onClick={() => fileRef.current?.click()}>
                <span>📎 Click to attach files</span>
                <input
                  ref={fileRef}
                  type="file"
                  multiple
                  accept={ACCEPT}
                  style={{ display: "none" }}
                  onChange={handleFileChange}
                />
              </div>
              {files.length > 0 && (
                <div className="attachment-preview-list">
                  {files.map((f, i) => (
                    <div key={i} className="attachment-chip">
                      <span>{fileIcon(f.name)}</span>
                      <span className="attachment-chip-name">{f.name}</span>
                      <button
                        type="button"
                        className="attachment-chip-remove"
                        onClick={() => setFiles((p) => p.filter((_, j) => j !== i))}
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Posting…" : "Post Announcement"}
            </button>
          </form>
        </div>

        <div className="dashboard-card">
          <div className="card-header">
            <h3 className="card-title">All Announcements</h3>
          </div>
          {loading ? (
            <div className="card-loading">Loading…</div>
          ) : announcements.length === 0 ? (
            <div className="card-empty">No announcements.</div>
          ) : (
            <div className="announcements-full-list">
              {announcements.map((a) => {
                const { read, unread } = getReadStatus(a);
                const isExpanded = expandedId === a.id;
                const isOwnPost = a.postedBy === userProfile?.uid;
                return (
                  <div key={a.id} className={`announcement-card priority-${a.priority}`}>
                    <div className="announcement-card-header">
                      <span>{priorityIcon[a.priority]} {a.title}</span>
                      <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                        {isOwnPost && (
                          <>
                            <button className="ann-icon-btn" onClick={() => openEdit(a)} title="Edit">✏️</button>
                            <button
                              className="ann-icon-btn ann-icon-btn--danger"
                              onClick={() => handleDelete(a.id)}
                              disabled={deleting[a.id]}
                              title="Delete"
                            >
                              {deleting[a.id] ? "…" : "🗑️"}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    <p className="announcement-card-msg">{a.message}</p>
                    {(a.attachments || []).length > 0 && (
                      <div className="attachment-list">
                        {a.attachments.map((att, i) => (
                          <a key={i} href={att.url} target="_blank" rel="noreferrer" className={att.type?.startsWith("image/") ? "" : "attachment-doc-chip"}>
                            {att.type?.startsWith("image/") ? (
                              <img src={att.url} alt={att.name} className="attachment-thumb" />
                            ) : (
                              <>{fileIcon(att.name)} {att.name}</>
                            )}
                          </a>
                        ))}
                      </div>
                    )}
                    <div className="announcement-card-meta">
                      <span>By {a.postedByName}</span>
                      <span>{formatDate(a.createdAt)}</span>
                    </div>
                    <button className="ann-read-toggle" onClick={() => setExpandedId(isExpanded ? null : a.id)}>
                      👁️ {read.length} seen · 🚫 {unread.length} unseen
                      <span style={{ marginLeft: "0.3rem" }}>{isExpanded ? "▲" : "▼"}</span>
                    </button>
                    {isExpanded && (
                      <div className="ann-read-panel">
                        <div className="ann-read-section">
                          <div className="ann-read-section-title">👁️ Seen ({read.length})</div>
                          {read.length === 0 ? <div className="ann-read-empty">No one has seen this yet.</div> : (
                            read.map((u) => (
                              <div key={u.uid} className="ann-read-row ann-read-row--seen">
                                <span className="ann-read-avatar">{u.displayName?.slice(0, 2).toUpperCase()}</span>
                                <span className="ann-read-name">{u.displayName}</span>
                                <span className="ann-eye-icon">👁️</span>
                              </div>
                            ))
                          )}
                        </div>
                        <div className="ann-read-section" style={{ marginTop: "0.75rem" }}>
                          <div className="ann-read-section-title">🚫 Not seen ({unread.length})</div>
                          {unread.length === 0 ? <div className="ann-read-empty">Everyone has seen this.</div> : (
                            unread.map((u) => (
                              <div key={u.uid} className="ann-read-row ann-read-row--unseen">
                                <span className="ann-read-avatar">{u.displayName?.slice(0, 2).toUpperCase()}</span>
                                <span className="ann-read-name">{u.displayName}</span>
                                <span className="ann-eye-icon">🚫</span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {editItem && (
        <div className="modal-overlay" onClick={() => setEditItem(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">Edit Announcement</h2>
              <button className="modal-close" onClick={() => setEditItem(null)}>✕</button>
            </div>
            {editMsg && <div className={editMsg.startsWith("✅") ? "form-success" : "form-error"}>{editMsg}</div>}
            <div className="form-group">
              <label className="form-label">Title *</label>
              <input className="form-input" value={editForm.title} onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))} />
            </div>
            <div className="form-group">
              <label className="form-label">Message *</label>
              <textarea className="form-input" rows={4} value={editForm.message} onChange={(e) => setEditForm((f) => ({ ...f, message: e.target.value }))} />
            </div>
            <div className="form-group">
              <label className="form-label">Priority</label>
              <select className="form-select" value={editForm.priority} onChange={(e) => setEditForm((f) => ({ ...f, priority: e.target.value }))}>
                <option value="high">🔴 High</option>
                <option value="medium">🟡 Medium</option>
                <option value="low">🟢 Low</option>
              </select>
            </div>
            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setEditItem(null)}>Cancel</button>
              <button className="btn-primary" onClick={handleEditSave} disabled={editSaving}>{editSaving ? "Saving…" : "Save Changes"}</button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
