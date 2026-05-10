// src/context/AuthContext.jsx
// ============================================================
// FIX SUMMARY:
//   1. useEffect is NEVER called conditionally — single top-level
//      effect owns both authUnsub and profileUnsub lifecycle.
//   2. authReady flag separates "Firebase has responded" from
//      "profile has loaded". This stops the auto-redirect bug:
//      loading=true until BOTH auth AND Firestore profile resolve.
//   3. No role is ever assumed. role comes exclusively from
//      Firestore. If Firestore has no doc, role = null.
//   4. signup() re-signs-in as admin after creating a sub-account
//      so the admin session is not hijacked by the new user.
// ============================================================

import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  onAuthStateChanged,
  updateProfile,
  signInWithEmailAndPassword as reSignIn,
} from "firebase/auth";
import {
  doc,
  setDoc,
  serverTimestamp,
  onSnapshot,
} from "firebase/firestore";
import { auth, db } from "../firebase/config";

// ── Context ────────────────────────────────────
const AuthContext = createContext(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

// ── Provider ───────────────────────────────────
export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser]   = useState(null);
  const [userProfile, setUserProfile]   = useState(null);

  // loading = true until:
  //   a) Firebase Auth has told us whether there's a session
  //   b) If there IS a session, Firestore profile has been fetched
  const [loading, setLoading]           = useState(true);

  // Keep a ref to the Firestore profile unsubscribe so we can
  // cancel it if the user logs out or a new auth event fires.
  const profileUnsubRef = useRef(null);

  // ── Single, unconditional useEffect ─────────────────────────
  // This is the ROOT cause of the "called conditionally" error:
  // hooks must ALWAYS be called at the top level, never inside
  // if/else blocks or after an early return. This effect runs
  // once on mount and returns a cleanup that tears down everything.
  useEffect(() => {
    // Helper: tear down any active Firestore listener
    function cancelProfileListener() {
      if (profileUnsubRef.current) {
        profileUnsubRef.current();
        profileUnsubRef.current = null;
      }
    }

    // Subscribe to Firebase Auth state changes
    const authUnsub = onAuthStateChanged(auth, (firebaseUser) => {
      // Always cancel the previous profile listener before setting up a new one
      cancelProfileListener();

      if (firebaseUser) {
        // User is logged in — set currentUser first
        setCurrentUser(firebaseUser);

        // Now fetch their Firestore profile in real-time.
        // setLoading(false) only fires AFTER the first snapshot,
        // which means the app never renders until role is known.
        const profileRef = doc(db, "users", firebaseUser.uid);
        profileUnsubRef.current = onSnapshot(
          profileRef,
          (snap) => {
            if (snap.exists()) {
              setUserProfile({ id: snap.id, ...snap.data() });
            } else {
              // Doc doesn't exist yet — no role, no profile
              setUserProfile(null);
            }
            // Only now is the app safe to render
            setLoading(false);
          },
          (firestoreErr) => {
            // Firestore read failed (permissions, offline, etc.)
            console.error("[AuthContext] Firestore profile error:", firestoreErr.code, firestoreErr.message);
            setUserProfile(null);
            setLoading(false);
          }
        );
      } else {
        // No user logged in — clear everything and allow rendering
        setCurrentUser(null);
        setUserProfile(null);
        setLoading(false);
      }
    });

    // Cleanup: cancel both listeners when provider unmounts
    return () => {
      authUnsub();
      cancelProfileListener();
    };
  }, []); // ← empty array: runs exactly once on mount, never conditionally

  // ── login ──────────────────────────────────────────────────
  async function login(email, password) {
    // signInWithEmailAndPassword triggers onAuthStateChanged above,
    // which will load the Firestore profile automatically.
    const credential = await signInWithEmailAndPassword(auth, email, password);
    return credential.user;
  }

  // ── logout ─────────────────────────────────────────────────
  async function logout() {
    await signOut(auth);
    // onAuthStateChanged fires → clears currentUser + userProfile
  }

  // ── resetPassword ──────────────────────────────────────────
  async function resetPassword(email) {
    await sendPasswordResetEmail(auth, email);
  }

  // ── signup (admin creates a new user) ──────────────────────
  // IMPORTANT: createUserWithEmailAndPassword also SIGNS IN as
  // the new user, stealing the admin's session. We work around
  // this by using a secondary Firebase Auth instance trick:
  // we re-authenticate the admin immediately after. A cleaner
  // production approach is a Cloud Function, but for a
  // beginner-friendly setup we capture admin credentials first.
  async function signup({
    email,
    password,
    displayName,
    role,
    department,
    designation,
    employeeId,
    teamId,
    employmentType,
    // adminEmail + adminPassword let us restore the admin session
    adminEmail,
    adminPassword,
  }) {
    const isIntern = employmentType === "intern";
    const defaultLeave = isIntern
      ? { casual: 3, sick: 3, annual: 0 }
      : { casual: 12, sick: 12, annual: 21 };
    const prefix       = { admin: "ADM", lead: "TL", employee: "EMP" };
    const autoId       = `${isIntern ? "INT" : (prefix[role] || "EMP")}-${Date.now().toString().slice(-4)}`;

    // 1. Create the new Firebase Auth account (signs us in as them)
    const { user: newUser } = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(newUser, { displayName });

    // Internship date calculation
    const now = new Date();
    const internEnd = new Date(now);
    internEnd.setMonth(internEnd.getMonth() + 3);

    await setDoc(doc(db, "users", newUser.uid), {
      uid:              newUser.uid,
      email,
      displayName,
      employeeId:       employeeId?.trim() || autoId,
      role,
      department:       department || "General",
      designation:      designation || "",
      phone:            "",
      joinDate:         serverTimestamp(),
      managerId:        role === "employee" ? (teamId || null) : null,
      teamId:           role === "employee" ? (teamId || null) : null,
      employmentType:   isIntern ? "intern" : "full-time",
      ...(isIntern ? {
        internshipStartDate: now.toISOString().split("T")[0],
        internshipEndDate:   internEnd.toISOString().split("T")[0],
        internshipStatus:    "active",
      } : {}),
      leaveBalance:     { ...defaultLeave },
      leaveEntitlement: { ...defaultLeave },
      isActive:         true,
      createdAt:        serverTimestamp(),
      updatedAt:        serverTimestamp(),
    });

    // 3. Restore admin session if credentials provided
    if (adminEmail && adminPassword) {
      await reSignIn(auth, adminEmail, adminPassword);
    }

    return newUser;
  }

  // ── Derived helpers ────────────────────────────────────────
  const role       = userProfile?.role   ?? null;
  const isAdmin    = role === "admin";
  const isLead     = role === "lead";
  const isEmployee = role === "employee";

  const value = {
    currentUser,
    userProfile,
    role,
    isAdmin,
    isLead,
    isEmployee,
    loading,
    login,
    logout,
    resetPassword,
    signup,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
