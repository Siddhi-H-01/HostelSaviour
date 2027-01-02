/* ==========================================================================
   HostelSaviour - Firestore Data Layer & Shared Helper Functions
   Stores and syncs complaints in Cloud Firestore ("complaints" collection)
   using ./firebase-config.js, and keeps theme preference in localStorage.
   ========================================================================== */

import { auth, db } from "./firebase-config.js";
import {
  addDoc,
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

const THEME_STORAGE_KEY = "hostelsaviour_theme_v1";
const DEFAULT_THEME = "dark";
const COMPLAINTS_COLLECTION = "complaints";

// Realistic sample complaints for an engineering college hostel (used for Demo Reset / initial seed)
const SAMPLE_COMPLAINTS = [
  {
    complaintCode: "HS-1006",
    title: "No water supply on 3rd floor since morning",
    category: "Water",
    building: "Aryabhatta Block",
    roomNumber: "308",
    description:
      "All taps in the 3rd-floor wing have had zero water pressure since 6:30 AM. Drinking water cooler is also dry.",
    status: "Pending",
    createdAtMs: 1797216300000
  },
  {
    complaintCode: "HS-1005",
    title: "Frequent Wi-Fi disconnections during lab submissions",
    category: "Wi-Fi",
    building: "Kalpana Chawla Block",
    roomNumber: "214",
    description:
      "The corridor router (KC-2F-03) drops packets every 5 minutes, making it hard to attend online Viva and push GitHub assignments.",
    status: "In Progress",
    createdAtMs: 1797178200000
  },
  {
    complaintCode: "HS-1004",
    title: "Tube light flickering and switchboard sparking",
    category: "Electricity",
    building: "Visvesvaraya Block",
    roomNumber: "112",
    description:
      "The main study desk switchboard makes a mild sparking sound when turning on the fan. Please send an electrician urgently.",
    status: "Pending",
    createdAtMs: 1797162600000
  },
  {
    complaintCode: "HS-1003",
    title: "2nd floor east washroom drain is clogged",
    category: "Washroom cleanliness",
    building: "CV Raman Block",
    roomNumber: "204",
    description:
      "Water is stagnating near the washbasins in the 2nd floor east washroom and needs thorough cleaning and drain unclogging.",
    status: "In Progress",
    createdAtMs: 1797064800000
  },
  {
    complaintCode: "HS-1002",
    title: "Broken window latch and loose door hinge",
    category: "Room maintenance",
    building: "Aryabhatta Block",
    roomNumber: "119",
    description:
      "The balcony window latch does not lock properly and the main room door hinge has come loose.",
    status: "Resolved",
    createdAtMs: 1796967300000
  },
  {
    complaintCode: "HS-1001",
    title: "RO water purifier leaking near staircase",
    category: "Water",
    building: "Homi Bhabha Block",
    roomNumber: "402",
    description:
      "Continuous dripping from the outlet pipe of the 4th-floor RO dispenser is making the corridor floor slippery.",
    status: "Resolved",
    createdAtMs: 1796900400000
  }
];

function mapSnapshotDocs(snapshot) {
  const list = [];
  snapshot.forEach(function (docSnap) {
    const data = docSnap.data();
    list.push(
      Object.assign({}, data, {
        id: docSnap.id,
        complaintCode: data.complaintCode || docSnap.id
      })
    );
  });
  return list;
}

// Seed sample complaints into Firestore when the collection is empty or reset
async function seedFirestoreSampleData() {
  const batch = writeBatch(db);
  SAMPLE_COMPLAINTS.forEach(function (item) {
    const ref = doc(collection(db, COMPLAINTS_COLLECTION));
    const ts = Timestamp.fromMillis(item.createdAtMs);
    batch.set(ref, {
      title: item.title,
      category: item.category,
      building: item.building,
      roomNumber: item.roomNumber,
      description: item.description,
      status: item.status,
      complaintCode: item.complaintCode,
      createdAt: ts,
      updatedAt: ts
    });
  });
  await batch.commit();
}

// Build a role-scoped Firestore query:
// - Wardens and Admins read all complaints ordered by newest first.
// - Maintenance Staff read only complaints assigned to them (assignedTo == uid).
// - Students read only their own complaints (createdBy == uid) ordered by newest first.
function buildComplaintsQuery(options) {
  const role = options && options.role;
  const uid =
    (options && options.uid) ||
    (auth.currentUser ? auth.currentUser.uid : null);

  if (role === "warden" || role === "admin") {
    return query(
      collection(db, COMPLAINTS_COLLECTION),
      orderBy("createdAt", "desc")
    );
  }

  if (!uid) {
    throw new Error("User must be signed in to query complaints.");
  }

  if (role === "staff") {
    return query(
      collection(db, COMPLAINTS_COLLECTION),
      where("assignedTo", "==", uid),
      orderBy("createdAt", "desc")
    );
  }

  return query(
    collection(db, COMPLAINTS_COLLECTION),
    where("createdBy", "==", uid),
    orderBy("createdAt", "desc")
  );
}

// Fetch complaints from Firestore scoped to the caller's role
async function getComplaints(options) {
  const q = buildComplaintsQuery(options);
  const snapshot = await getDocs(q);
  return mapSnapshotDocs(snapshot);
}

// Subscribe to real-time complaint updates from Firestore via onSnapshot
function subscribeComplaints(onUpdate, onError, options) {
  let q;
  try {
    q = buildComplaintsQuery(options);
  } catch (error) {
    if (typeof onError === "function") {
      onError(error);
    }
    return function () {};
  }

  return onSnapshot(
    q,
    function (snapshot) {
      onUpdate(mapSnapshotDocs(snapshot));
    },
    function (error) {
      if (typeof onError === "function") {
        onError(error);
      }
    }
  );
}

// Reset Firestore demo data back to the original sample complaints (warden-only)
async function resetDemoData() {
  const existing = await getDocs(collection(db, COMPLAINTS_COLLECTION));
  const batch = writeBatch(db);
  existing.forEach(function (docSnap) {
    batch.delete(docSnap.ref);
  });
  await batch.commit();
  await seedFirestoreSampleData();
  return getComplaints({ role: "warden" });
}

// Generate a unique, readable complaintCode (e.g., HS-8K4M29) without scanning all docs
function generateComplaintCode() {
  const timePart = Date.now().toString(36).toUpperCase().slice(-4);
  const randomPart = Math.floor(10 + Math.random() * 90);
  return "HS-" + timePart + randomPart;
}

// Format a Firestore Timestamp (or Date/ms/string) nicely
function formatTimestamp(value) {
  if (!value) return "Just now";
  let date = null;
  if (typeof value.toDate === "function") {
    date = value.toDate();
  } else if (value instanceof Date) {
    date = value;
  } else if (typeof value === "number") {
    date = new Date(value);
  } else {
    return String(value);
  }
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  });
}

// Add a new complaint to Firestore without reading other users' documents
async function addComplaint(formData) {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error("You must be signed in to submit a complaint.");
  }

  const complaintCode = generateComplaintCode();

  const payload = {
    title: formData.title.trim(),
    category: formData.category,
    building: formData.building,
    roomNumber: formData.roomNumber.trim(),
    description: formData.description.trim(),
    status: "Pending",
    complaintCode: complaintCode,
    createdBy: currentUser.uid,
    createdByEmail: currentUser.email || "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  const docRef = await addDoc(collection(db, COMPLAINTS_COLLECTION), payload);
  return Object.assign({}, payload, { id: docRef.id });
}

// Update the status of a complaint in Firestore by document ID
async function updateComplaintStatus(docId, newStatus) {
  const allowed = ["Pending", "In Progress", "Resolved"];
  if (allowed.indexOf(newStatus) === -1) {
    throw new Error("Invalid status: " + newStatus);
  }

  const ref = doc(db, COMPLAINTS_COLLECTION, docId);
  await updateDoc(ref, {
    status: newStatus,
    updatedAt: serverTimestamp()
  });

  return { id: docId, status: newStatus };
}

// Count total, pending, in-progress, and resolved complaints
function getStats(complaints) {
  return complaints.reduce(
    function (counts, item) {
      counts.total += 1;
      if (item.status === "Pending") counts.pending += 1;
      else if (item.status === "In Progress") counts.inProgress += 1;
      else if (item.status === "Resolved") counts.resolved += 1;
      return counts;
    },
    { total: 0, pending: 0, inProgress: 0, resolved: 0 }
  );
}

// Return CSS class for each status badge
function getStatusClass(status) {
  if (status === "In Progress") return "status-in-progress";
  if (status === "Resolved") return "status-resolved";
  return "status-pending";
}

// Safely escape user text before inserting into HTML
function escapeHTML(text) {
  const div = document.createElement("div");
  div.textContent = text == null ? "" : String(text);
  return div.innerHTML;
}

// Show a brief notification toast at the bottom-right corner
let toastTimer = null;
function showToast(message) {
  const toast = document.getElementById("toast");
  if (!toast) return;

  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () {
    toast.classList.remove("show");
  }, 3000);
}

// Mobile navigation toggle
function initNavbar() {
  const toggleBtn = document.getElementById("navToggle");
  const navLinks = document.getElementById("navLinks");
  if (!toggleBtn || !navLinks) return;

  toggleBtn.addEventListener("click", function () {
    const isOpen = navLinks.classList.toggle("open");
    toggleBtn.setAttribute("aria-expanded", String(isOpen));
  });
}

// Read saved theme from localStorage (defaults to Dark Mode)
function getTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark") {
      return saved;
    }
  } catch (error) {
    console.error("Could not read theme from localStorage:", error);
  }
  return DEFAULT_THEME;
}

// Apply theme to <html>, save to localStorage, and sync toggle button UI
function applyTheme(theme) {
  const validTheme = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", validTheme);

  try {
    localStorage.setItem(THEME_STORAGE_KEY, validTheme);
  } catch (error) {
    console.error("Could not save theme to localStorage:", error);
  }

  const themeBtn = document.getElementById("themeToggle");
  if (themeBtn) {
    const isDark = validTheme === "dark";
    themeBtn.setAttribute(
      "aria-label",
      isDark ? "Switch to light mode" : "Switch to dark mode"
    );
    themeBtn.setAttribute("aria-pressed", String(!isDark));
    themeBtn.setAttribute(
      "title",
      isDark ? "Switch to Light Mode" : "Switch to Dark Mode"
    );
    const labelEl = themeBtn.querySelector(".theme-label");
    if (labelEl) {
      labelEl.textContent = isDark ? "Light" : "Dark";
    }
  }
}

// Toggle between dark and light themes
function toggleTheme() {
  const current =
    document.documentElement.getAttribute("data-theme") || getTheme();
  const nextTheme = current === "dark" ? "light" : "dark";
  applyTheme(nextTheme);
}

// Initialize theme switcher button and sync initial theme
function initTheme() {
  applyTheme(getTheme());
  const themeBtn = document.getElementById("themeToggle");
  if (!themeBtn) return;

  themeBtn.addEventListener("click", toggleTheme);
}

export const HostelSaviour = {
  getComplaints: getComplaints,
  subscribeComplaints: subscribeComplaints,
  addComplaint: addComplaint,
  updateComplaintStatus: updateComplaintStatus,
  resetDemoData: resetDemoData,
  formatTimestamp: formatTimestamp,
  getStats: getStats,
  getStatusClass: getStatusClass,
  escapeHTML: escapeHTML,
  showToast: showToast,
  initNavbar: initNavbar,
  getTheme: getTheme,
  applyTheme: applyTheme,
  toggleTheme: toggleTheme,
  initTheme: initTheme
};

if (typeof window !== "undefined") {
  window.HostelSaviour = HostelSaviour;
}
