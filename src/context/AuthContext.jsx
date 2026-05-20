// src/context/AuthContext.jsx


import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  onAuthStateChanged,
  updateProfile,
  getAuth,
} from "firebase/auth";
import {
  doc,
  setDoc,
  serverTimestamp,
  onSnapshot,
  collection,
  getDocs,
} from "firebase/firestore";
import app, { auth, db } from "../firebase/config";
import { initializeApp, deleteApp } from "firebase/app";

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

// Valid employment types
const VALID_EMPLOYMENT_TYPES = ["full-time", "paid-intern", "unpaid-intern"];

// Helper: normalize legacy "intern" value to "paid-intern" for safe migration
function normalizeEmploymentType(type) {
  if (type === "intern") return "paid-intern";
  if (VALID_EMPLOYMENT_TYPES.includes(type)) return type;
  return "full-time";
}

// Helper: returns true if the employment type is any intern variant
function isInternType(type) {
  return type === "paid-intern" || type === "unpaid-intern" || type === "intern";
}

// Helper function to generate a guaranteed unique next Employee ID by checking active and archived collections
async function generateUniqueEmployeeId(role, employmentType) {
  let prefix = "EMP-";
  if (isInternType(employmentType)) {
    prefix = "INT-";
  } else if (role === "admin") {
    prefix = "ADMIN-";
  } else if (role === "lead") {
    prefix = "TL-";
  } else {
    prefix = "EMP-";
  }

  // Fetch both active and archived users to never reuse IDs
  const usersSnapshot = await getDocs(collection(db, "users"));
  const archivedSnapshot = await getDocs(collection(db, "archived_users"));

  const allIds = new Set();
  usersSnapshot.forEach(docSnap => {
    const id = docSnap.data().employeeId;
    if (id) allIds.add(id.trim().toUpperCase());
  });
  archivedSnapshot.forEach(docSnap => {
    const id = docSnap.data().employeeId;
    if (id) allIds.add(id.trim().toUpperCase());
  });

  let prefixesToCheck = [prefix];
  if (prefix === "ADMIN-") {
    prefixesToCheck.push("ADM-"); // cover legacy formats if any
  }

  let maxNum = 0;
  for (const id of allIds) {
    for (const p of prefixesToCheck) {
      if (id.startsWith(p)) {
        const numStr = id.slice(p.length);
        const num = parseInt(numStr, 10);
        if (!isNaN(num) && num > maxNum) {
          maxNum = num;
        }
      }
    }
  }

  const nextNum = maxNum + 1;
  return `${prefix}${String(nextNum).padStart(3, "0")}`;
}

  // ── signup (admin creates a new user) ──────────────────────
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
    joiningDate,
    internshipDuration,
    adminEmail,
    adminPassword,
  }) {
    const normalizedEmploymentType = normalizeEmploymentType(employmentType);
    const isIntern = isInternType(normalizedEmploymentType);
    const defaultLeave = isIntern
      ? { casual: 3, sick: 3, annual: 0 }
      : { casual: 12, sick: 12, annual: 21 };

    // Strict validation for required fields
    if (!displayName || !displayName.trim() || 
        !email || !email.trim() || 
        !password || !password.trim() || 
        !department || !department.trim() || 
        !designation || !designation.trim()) {
      throw new Error("All required fields must be filled");
    }

    // Strict email format validation
    const emailRegex = /^[A-Za-z0-9][A-Za-z0-9._%+-]*@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
    if (!emailRegex.test(email.trim())) {
      throw new Error("Please enter a valid email address");
    }

    let tempApp = null;
    try {
      // 1. Generate unique employee ID if auto-generation is enabled (employeeId is blank)
      const finalEmployeeId = employeeId?.trim() 
        ? employeeId.trim() 
        : await generateUniqueEmployeeId(role, normalizedEmploymentType);

      // 2. Pre-verify Employee ID uniqueness in Firestore (both active and archived)
      const usersSnapshot = await getDocs(collection(db, "users"));
      const archivedSnapshot = await getDocs(collection(db, "archived_users"));

      let idExists = false;
      usersSnapshot.forEach((docSnap) => {
        if (docSnap.data().employeeId?.trim().toUpperCase() === finalEmployeeId.toUpperCase()) {
          idExists = true;
        }
      });
      archivedSnapshot.forEach((docSnap) => {
        if (docSnap.data().employeeId?.trim().toUpperCase() === finalEmployeeId.toUpperCase()) {
          idExists = true;
        }
      });

      if (idExists) {
        throw new Error("Employee ID already exists");
      }

      // 3. Initialize temporary Firebase app to authenticate admin and create user safely
      const appName = `TempAdminAuth-${Date.now()}-${Math.random().toString(36).substring(7)}`;
      tempApp = initializeApp(app.options, appName);
      const tempAuth = getAuth(tempApp);

      // Verify admin password properly before creating any account
      try {
        await signInWithEmailAndPassword(tempAuth, adminEmail, adminPassword);
      } catch (err) {
        throw new Error("Admin password is incorrect");
      }

      // Create new user in Firebase Auth via temporary app (admin session remains intact)
      let newUser;
      try {
        const credential = await createUserWithEmailAndPassword(tempAuth, email, password);
        newUser = credential.user;
      } catch (err) {
        if (err.code === "auth/email-already-in-use") {
          throw new Error("Email already exists");
        }
        throw new Error(err.message || "Failed to create user account.");
      }

      // Update new user profile in Firebase Auth via temporary app
      await updateProfile(newUser, { displayName });

      // Joining date: use admin-provided date (required); store as ISO string
      if (!joiningDate) {
        throw new Error("Date of Joining is required");
      }
      const joiningDateISO = joiningDate; // already "YYYY-MM-DD" from form

      // Internship end date: calculated from joiningDate + duration
      const duration = isIntern ? (parseInt(internshipDuration, 10) || 3) : 0;
      let internEndDateISO = null;
      if (isIntern) {
        const jd = new Date(joiningDateISO);
        const internEnd = new Date(jd);
        internEnd.setMonth(internEnd.getMonth() + duration);
        internEndDateISO = internEnd.toISOString().split("T")[0];
      }

      // Create Firestore document
      await setDoc(doc(db, "users", newUser.uid), {
        uid:              newUser.uid,
        email,
        displayName,
        employeeId:       finalEmployeeId,
        role,
        department:       department,
        designation:      designation,
        phone:            "",
        joiningDate:      joiningDateISO,
        managerId:        role === "employee" ? (teamId || null) : null,
        teamId:           role === "employee" ? (teamId || null) : null,
        employmentType:   normalizedEmploymentType,
        ...(isIntern ? {
          internshipStartDate: joiningDateISO,
          internshipEndDate:   internEndDateISO,
          internshipDuration:  duration,
          internshipStatus:    "active",
        } : {}),
        leaveBalance:     { ...defaultLeave },
        leaveEntitlement: { ...defaultLeave },
        isActive:         true,
        createdAt:        serverTimestamp(),
        updatedAt:        serverTimestamp(),
      });

      return newUser;
    } finally {
      if (tempApp) {
        try {
          await deleteApp(tempApp);
        } catch (e) {
          console.error("Error deleting tempApp:", e);
        }
      }
    }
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
