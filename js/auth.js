/* ==========================================================================
   HostelSaviour - Firebase Authentication & Role Helpers
   Uses Firebase Auth (Email/Password) and Firestore users/{uid} role profiles.
   Students can self-register as "student" only; "warden" roles are provisioned
   in Firebase Console and enforced by Firestore Security Rules.
   ========================================================================== */

import { auth, db } from "./firebase-config.js";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

const USERS_COLLECTION = "users";
export const VALID_ROLES = ["student", "warden", "staff", "admin"];

export function formatRoleLabel(role) {
  switch (role) {
    case "warden":
      return "Warden";
    case "staff":
      return "Maintenance Staff";
    case "admin":
      return "Admin";
    case "student":
      return "Student";
    default:
      return "No Role";
  }
}

export async function getUserRole(uid) {
  if (!uid) return null;
  const userDocRef = doc(db, USERS_COLLECTION, uid);
  const snapshot = await getDoc(userDocRef);
  if (!snapshot.exists()) {
    return null;
  }
  const role = snapshot.data().role;
  if (VALID_ROLES.indexOf(role) !== -1) {
    return role;
  }
  return null;
}

export async function registerStudent(email, password) {
  const credential = await createUserWithEmailAndPassword(
    auth,
    email.trim(),
    password
  );
  const user = credential.user;

  // Firestore Security Rules enforce that client-created profiles can only have role: "student"
  await setDoc(doc(db, USERS_COLLECTION, user.uid), {
    email: user.email,
    role: "student",
    createdAt: serverTimestamp()
  });

  return { user: user, role: "student" };
}

export async function loginUser(email, password) {
  const credential = await signInWithEmailAndPassword(
    auth,
    email.trim(),
    password
  );
  const user = credential.user;
  const role = await getUserRole(user.uid);
  return { user: user, role: role };
}

export async function logoutUser() {
  await signOut(auth);
}

export function subscribeAuthState(callback) {
  return onAuthStateChanged(auth, async function (user) {
    if (!user) {
      callback({ user: null, role: null, error: null });
      return;
    }

    try {
      const role = await getUserRole(user.uid);
      callback({ user: user, role: role, error: null });
    } catch (error) {
      console.error("Failed to fetch user role:", error);
      callback({ user: user, role: null, error: error });
    }
  });
}

export function getAuthErrorMessage(error) {
  const code = error && error.code ? error.code : "";
  switch (code) {
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/user-disabled":
      return "This account has been disabled. Contact your hostel administrator.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "Invalid email or password. Please check your credentials and try again.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Try signing in instead.";
    case "auth/weak-password":
      return "Password is too weak. Please use at least 6 characters.";
    case "auth/too-many-requests":
      return "Too many failed attempts. Please wait a moment and try again.";
    case "auth/network-request-failed":
      return "Network error. Please check your internet connection.";
    case "permission-denied":
      return "Permission denied by Firestore rules. Please contact your administrator.";
    default:
      return (error && error.message) || "Authentication failed. Please try again.";
  }
}
