/**
 * HostelSaviour - Trusted Backend Cloud Functions (Phase 1)
 * Uses Firestore users/{uid}.role as the single source of truth for roles.
 */

const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

initializeApp();

const db = getFirestore();
const adminAuth = getAuth();
const VALID_ROLES = ["student", "warden", "staff", "admin"];

/**
 * Assign or update a user's role in Firestore users/{targetUid}.
 * Callable only by an authenticated user whose users/{uid}.role == "admin".
 */
exports.setUserRole = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Authentication is required.");
  }

  const callerUid = request.auth.uid;
  const callerSnap = await db.collection("users").doc(callerUid).get();

  if (!callerSnap.exists || callerSnap.data().role !== "admin") {
    throw new HttpsError(
      "permission-denied",
      "Only administrators can assign or modify user roles."
    );
  }

  const data = request.data || {};
  const targetUid = typeof data.targetUid === "string" ? data.targetUid.trim() : "";
  const newRole = typeof data.newRole === "string" ? data.newRole.trim() : "";

  if (!targetUid) {
    throw new HttpsError("invalid-argument", "A valid targetUid is required.");
  }

  if (!VALID_ROLES.includes(newRole)) {
    throw new HttpsError(
      "invalid-argument",
      "Role must be one of: student, warden, staff, admin."
    );
  }

  if (targetUid === callerUid) {
    throw new HttpsError(
      "failed-precondition",
      "Administrators cannot change their own role."
    );
  }

  // Verify the target account exists in Firebase Authentication
  let targetUser;
  try {
    targetUser = await adminAuth.getUser(targetUid);
  } catch (error) {
    if (error && error.code === "auth/user-not-found") {
      throw new HttpsError("not-found", "Target Firebase Auth user does not exist.");
    }
    throw new HttpsError("internal", "Failed to verify target user account.");
  }

  // Update Firestore users/{targetUid}.role as the single source of truth
  await db.collection("users").doc(targetUid).set(
    {
      email: targetUser.email || "",
      role: newRole,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: callerUid
    },
    { merge: true }
  );

  return {
    success: true,
    targetUid: targetUid,
    role: newRole
  };
});
