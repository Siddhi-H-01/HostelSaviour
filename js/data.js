/* ==========================================================================
   HostelSaviour - Data Layer & Shared Helper Functions
   Uses Cloud Firestore (via ./firebase-config.js) so Student, Warden, and
   Home views stay in sync, with localStorage as an offline fallback.
   ========================================================================== */

import { db } from "./firebase-config.js";
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  writeBatch
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

const STORAGE_KEY = "hostelsaviour_complaints_v1";
const THEME_STORAGE_KEY = "hostelsaviour_theme_v1";
const DEFAULT_THEME = "dark";
const COMPLAINTS_COLLECTION = "complaints";

// Realistic sample complaints for an engineering college hostel
const SAMPLE_COMPLAINTS = [
  {
    id: "HS-1006",
    title: "No water supply on 3rd floor since morning",
    category: "Water",
    building: "Aryabhatta Block",
    roomNumber: "308",
    description:
      "All taps in the 3rd-floor wing have had zero water pressure since 6:30 AM. Drinking water cooler is also dry.",
    status: "Pending",
    createdAt: "14 Dec 2026, 08:15 AM",
    createdAtMs: 1797216300000
  },
  {
    id: "HS-1005",
    title: "Frequent Wi-Fi disconnections during lab submissions",
    category: "Wi-Fi",
    building: "Kalpana Chawla Block",
    roomNumber: "214",
    description:
      "The corridor router (KC-2F-03) drops packets every 5 minutes, making it hard to attend online Viva and push GitHub assignments.",
    status: "In Progress",
    createdAt: "13 Dec 2026, 09:40 PM",
    createdAtMs: 1797178200000
  },
  {
    id: "HS-1004",
    title: "Tube light flickering and switchboard sparking",
    category: "Electricity",
    building: "Visvesvaraya Block",
    roomNumber: "112",
    description:
      "The main study desk switchboard makes a mild sparking sound when turning on the fan. Please send an electrician urgently.",
    status: "Pending",
    createdAt: "13 Dec 2026, 05:20 PM",
    createdAtMs: 1797162600000
  },
  {
    id: "HS-1003",
    title: "2nd floor east washroom drain is clogged",
    category: "Washroom cleanliness",
    building: "CV Raman Block",
    roomNumber: "204",
    description:
      "Water is stagnating near the washbasins in the 2nd floor east washroom and needs thorough cleaning and drain unclogging.",
    status: "In Progress",
    createdAt: "12 Dec 2026, 02:10 PM",
    createdAtMs: 1797064800000
  },
  {
    id: "HS-1002",
    title: "Broken window latch and loose door hinge",
    category: "Room maintenance",
    building: "Aryabhatta Block",
    roomNumber: "119",
    description:
      "The balcony window latch does not lock properly and the main room door hinge has come loose.",
    status: "Resolved",
    createdAt: "11 Dec 2026, 11:05 AM",
    createdAtMs: 1796967300000
  },
  {
    id: "HS-1001",
    title: "RO water purifier leaking near staircase",
    category: "Water",
    building: "Homi Bhabha Block",
    roomNumber: "402",
    description:
      "Continuous dripping from the outlet pipe of the 4th-floor RO dispenser is making the corridor floor slippery.",
    status: "Resolved",
    createdAt: "10 Dec 2026, 04:30 PM",
    createdAtMs: 1796900400000
  }
];

function cloneSampleData() {
  return SAMPLE_COMPLAINTS.map(function (item) {
    return Object.assign({}, item);
  });
}

function getLocalComplaints() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      const initial = cloneSampleData();
      saveLocalComplaints(initial);
      return initial;
    }
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) {
      const initial = cloneSampleData();
      saveLocalComplaints(initial);
      return initial;
    }
    return parsed;
  } catch (error) {
    console.error("Could not read localStorage:", error);
    return cloneSampleData();
  }
}

function saveLocalComplaints(complaints) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(complaints));
  } catch (error) {
    console.error("Could not save to localStorage:", error);
  }
}

function mapSnapshotDocs(snapshot) {
  const list = [];
  snapshot.forEach(function (docSnap) {
    const data = docSnap.data();
    list.push(
      Object.assign({ id: docSnap.id }, data)
    );
  });
  return list;
}

// Seed sample complaints into Firestore if the collection is empty
async function seedFirestoreSampleData() {
  const batch = writeBatch(db);
  SAMPLE_COMPLAINTS.forEach(function (item) {
    const ref = doc(db, COMPLAINTS_COLLECTION, item.id);
    batch.set(ref, item);
  });
  await batch.commit();
}

// Read complaints from Firestore (seeding sample data if empty), with localStorage fallback
async function getComplaints() {
  try {
    const q = query(
      collection(db, COMPLAINTS_COLLECTION),
      orderBy("createdAtMs", "desc")
    );
    const snapshot = await getDocs(q);

    if (snapshot.empty) {
      await seedFirestoreSampleData();
      const seeded = cloneSampleData();
      saveLocalComplaints(seeded);
      return seeded;
    }

    const complaints = mapSnapshotDocs(snapshot);
    saveLocalComplaints(complaints);
    return complaints;
  } catch (error) {
    console.warn("Firestore read failed, falling back to localStorage:", error);
    return getLocalComplaints();
  }
}

// Subscribe to real-time complaint updates from Firestore
function subscribeComplaints(onUpdate, onError) {
  const q = query(
    collection(db, COMPLAINTS_COLLECTION),
    orderBy("createdAtMs", "desc")
  );

  return onSnapshot(
    q,
    function (snapshot) {
      if (snapshot.empty) {
        // Seed sample data on first run if collection is empty
        seedFirestoreSampleData().catch(function (err) {
          console.warn("Could not seed Firestore sample data:", err);
        });
        return;
      }
      const complaints = mapSnapshotDocs(snapshot);
      saveLocalComplaints(complaints);
      onUpdate(complaints);
    },
    function (error) {
      console.warn("Firestore real-time listener error:", error);
      if (typeof onError === "function") {
        onError(error);
      }
    }
  );
}

// Reset demo data in Firestore and localStorage back to the original sample complaints
async function resetDemoData() {
  const freshData = cloneSampleData();
  saveLocalComplaints(freshData);

  try {
    const existing = await getDocs(collection(db, COMPLAINTS_COLLECTION));
    const batch = writeBatch(db);
    existing.forEach(function (docSnap) {
      batch.delete(docSnap.ref);
    });
    freshData.forEach(function (item) {
      batch.set(doc(db, COMPLAINTS_COLLECTION, item.id), item);
    });
    await batch.commit();
  } catch (error) {
    console.warn("Firestore reset failed, reset localStorage only:", error);
  }

  return freshData;
}

// Generate a readable ID like HS-1007
function generateComplaintId(complaints) {
  let maxNumber = 1000;
  complaints.forEach(function (item) {
    const match = String(item.id || "").match(/HS-(\d+)/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxNumber) {
        maxNumber = num;
      }
    }
  });
  return "HS-" + (maxNumber + 1);
}

// Format current date & time nicely (e.g., "14 Dec 2026, 12:05 PM")
function formatCurrentTimestamp() {
  const now = new Date();
  return now.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  });
}

// Add a new complaint to Firestore and localStorage cache
async function addComplaint(formData) {
  const complaints = await getComplaints();
  const newId = generateComplaintId(complaints);
  const newComplaint = {
    id: newId,
    title: formData.title.trim(),
    category: formData.category,
    building: formData.building,
    roomNumber: formData.roomNumber.trim(),
    description: formData.description.trim(),
    status: "Pending",
    createdAt: formatCurrentTimestamp(),
    createdAtMs: Date.now()
  };

  try {
    await setDoc(doc(db, COMPLAINTS_COLLECTION, newId), newComplaint);
  } catch (error) {
    console.warn("Firestore write failed, saving to localStorage only:", error);
  }

  complaints.unshift(newComplaint);
  saveLocalComplaints(complaints);
  return newComplaint;
}

// Update the status of a complaint by its ID in Firestore and localStorage cache
async function updateComplaintStatus(id, newStatus) {
  const allowed = ["Pending", "In Progress", "Resolved"];
  if (allowed.indexOf(newStatus) === -1) {
    return null;
  }

  try {
    await updateDoc(doc(db, COMPLAINTS_COLLECTION, id), {
      status: newStatus
    });
  } catch (error) {
    console.warn("Firestore update failed, updating localStorage only:", error);
  }

  const complaints = getLocalComplaints();
  let updatedItem = null;

  const updatedList = complaints.map(function (item) {
    if (item.id === id) {
      updatedItem = Object.assign({}, item, { status: newStatus });
      return updatedItem;
    }
    return item;
  });

  saveLocalComplaints(updatedList);
  return updatedItem || { id: id, status: newStatus };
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
