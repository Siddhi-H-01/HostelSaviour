/* ==========================================================================
   HostelSaviour - Warden Dashboard Script
   Handles Firebase Authentication, warden role enforcement, real-time
   Firestore retrieval, filtering, stats, loading/error states, and status updates.
   ========================================================================== */

import { HostelSaviour } from "./data.js";
import {
  getAuthErrorMessage,
  loginUser,
  logoutUser,
  subscribeAuthState
} from "./auth.js";

function initWardenDashboard() {
  HostelSaviour.initTheme();
  HostelSaviour.initNavbar();

  // Auth DOM elements
  const authGate = document.getElementById("wardenAuthGate");
  const authLoadingState = document.getElementById("authLoadingState");
  const authCard = document.getElementById("wardenAuthCard");
  const roleBlocked = document.getElementById("wardenRoleBlocked");
  const authForm = document.getElementById("wardenAuthForm");
  const authEmail = document.getElementById("authEmail");
  const authPassword = document.getElementById("authPassword");
  const authSubmitBtn = document.getElementById("authSubmitBtn");
  const authErrorBox = document.getElementById("authErrorBox");

  const userSessionBar = document.getElementById("userSessionBar");
  const userEmailLabel = document.getElementById("userEmailLabel");
  const userRoleBadge = document.getElementById("userRoleBadge");
  const logoutBtn = document.getElementById("logoutBtn");
  const blockedLogoutBtn = document.getElementById("blockedLogoutBtn");
  const wardenWorkspace = document.getElementById("wardenWorkspace");

  // Dashboard DOM elements
  const searchInput = document.getElementById("searchInput");
  const statusFilter = document.getElementById("statusFilter");
  const categoryFilter = document.getElementById("categoryFilter");
  const buildingFilter = document.getElementById("buildingFilter");
  const clearFiltersBtn = document.getElementById("clearFiltersBtn");
  const resetDemoBtn = document.getElementById("resetDemoBtn");

  const listEl = document.getElementById("wardenComplaintList");
  const visibleCountEl = document.getElementById("visibleCount");

  let currentWardenUid = null;
  let cachedComplaints = [];
  let isLoading = true;
  let loadError = null;
  let unsubscribeComplaints = null;

  function showAuthError(message) {
    authErrorBox.textContent = message;
    authErrorBox.hidden = false;
  }

  function clearAuthError() {
    authErrorBox.textContent = "";
    authErrorBox.hidden = true;
  }

  authForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    clearAuthError();

    const email = authEmail.value.trim();
    const password = authPassword.value;
    if (!email || !password) {
      showAuthError("Please enter both email and password.");
      return;
    }

    authSubmitBtn.disabled = true;
    authSubmitBtn.textContent = "Signing in...";

    try {
      const result = await loginUser(email, password);
      if (result.role !== "warden") {
        showAuthError("This account does not have warden privileges.");
      } else {
        HostelSaviour.showToast("Signed in as Warden.");
      }
      authForm.reset();
    } catch (error) {
      console.error("Warden auth error:", error);
      showAuthError(getAuthErrorMessage(error));
    } finally {
      authSubmitBtn.disabled = false;
      authSubmitBtn.textContent = "Sign In as Warden";
    }
  });

  async function handleLogout() {
    try {
      await logoutUser();
      HostelSaviour.showToast("Signed out.");
    } catch (error) {
      console.error("Sign out error:", error);
      HostelSaviour.showToast("Could not sign out. Please try again.");
    }
  }

  logoutBtn.addEventListener("click", handleLogout);
  blockedLogoutBtn.addEventListener("click", handleLogout);

  function renderLoadingState() {
    visibleCountEl.textContent = "0";
    listEl.innerHTML =
      '<div class="loading-state" role="status" aria-live="polite">' +
        '<div class="spinner" aria-hidden="true"></div>' +
        "<h3>Loading complaints...</h3>" +
        "<p>Connecting to Firebase Firestore for live updates.</p>" +
      "</div>";
  }

  function renderErrorState(message) {
    visibleCountEl.textContent = "0";
    listEl.innerHTML =
      '<div class="error-state" role="alert">' +
        "<h3>Unable to load complaints</h3>" +
        "<p>" + HostelSaviour.escapeHTML(message) + "</p>" +
        '<button type="button" id="retryWardenLoadBtn" class="btn btn-secondary btn-sm" style="margin-top: 14px;">Retry</button>' +
      "</div>";

    const retryBtn = document.getElementById("retryWardenLoadBtn");
    if (retryBtn) {
      retryBtn.addEventListener("click", startRealtimeListener);
    }
  }

  // Update the 4 summary stat cards
  function renderStats(complaints) {
    const stats = HostelSaviour.getStats(complaints);
    document.getElementById("statTotal").textContent = stats.total;
    document.getElementById("statPending").textContent = stats.pending;
    document.getElementById("statProgress").textContent = stats.inProgress;
    document.getElementById("statResolved").textContent = stats.resolved;
  }

  // Render filtered complaints with status management dropdowns
  function renderWardenList(complaints) {
    if (Array.isArray(complaints)) {
      cachedComplaints = complaints;
      isLoading = false;
      loadError = null;
    }

    if (isLoading) {
      renderLoadingState();
      return;
    }

    if (loadError) {
      renderErrorState(loadError);
      return;
    }

    const allComplaints = cachedComplaints;
    renderStats(allComplaints);

    const searchTerm = searchInput.value.trim().toLowerCase();
    const selectedStatus = statusFilter.value;
    const selectedCategory = categoryFilter.value;
    const selectedBuilding = buildingFilter.value;

    const filtered = allComplaints.filter(function (item) {
      const code = String(item.complaintCode || item.id || "").toLowerCase();
      const matchesStatus =
        selectedStatus === "All" || item.status === selectedStatus;
      const matchesCategory =
        selectedCategory === "All" || item.category === selectedCategory;
      const matchesBuilding =
        selectedBuilding === "All" || item.building === selectedBuilding;
      const matchesSearch =
        !searchTerm ||
        String(item.title || "").toLowerCase().indexOf(searchTerm) !== -1 ||
        String(item.description || "").toLowerCase().indexOf(searchTerm) !== -1 ||
        String(item.building || "").toLowerCase().indexOf(searchTerm) !== -1 ||
        String(item.roomNumber || "").toLowerCase().indexOf(searchTerm) !== -1 ||
        code.indexOf(searchTerm) !== -1;

      return (
        matchesStatus &&
        matchesCategory &&
        matchesBuilding &&
        matchesSearch
      );
    });

    visibleCountEl.textContent = filtered.length;

    if (filtered.length === 0) {
      listEl.innerHTML =
        '<div class="empty-state">' +
          "<h3>No complaints match these filters</h3>" +
          "<p>Click Clear Filters or wait for students to submit new issues.</p>" +
        "</div>";
      return;
    }

    listEl.innerHTML = filtered
      .map(function (item) {
        const statusClass = HostelSaviour.getStatusClass(item.status);
        const safeDocId = HostelSaviour.escapeHTML(item.id);
        const safeCode = HostelSaviour.escapeHTML(item.complaintCode || item.id);
        const formattedTime = HostelSaviour.formatTimestamp(item.createdAt);

        return (
          '<article class="complaint-card">' +
            '<div class="complaint-top">' +
              "<div>" +
                '<div class="complaint-meta-top">' +
                  '<span class="complaint-id">' + safeCode + "</span>" +
                  '<span class="category-pill">' + HostelSaviour.escapeHTML(item.category) + "</span>" +
                "</div>" +
                '<h3 class="complaint-title">' + HostelSaviour.escapeHTML(item.title) + "</h3>" +
              "</div>" +
              '<span class="status-badge ' + statusClass + '">' + HostelSaviour.escapeHTML(item.status) + "</span>" +
            "</div>" +
            '<p class="complaint-desc">' + HostelSaviour.escapeHTML(item.description) + "</p>" +
            '<div class="complaint-footer">' +
              '<div class="complaint-location">' +
                "<span><strong>Building:</strong> " + HostelSaviour.escapeHTML(item.building) + "</span>" +
                "<span><strong>Room:</strong> " + HostelSaviour.escapeHTML(item.roomNumber) + "</span>" +
                "<span><strong>Logged:</strong> " + HostelSaviour.escapeHTML(formattedTime) + "</span>" +
              "</div>" +
              '<div class="warden-actions">' +
                '<label for="status-' + safeDocId + '">Update Status:</label>' +
                '<select id="status-' + safeDocId + '" class="form-control status-select" data-complaint-id="' + safeDocId + '" data-complaint-code="' + safeCode + '" data-prev-status="' + HostelSaviour.escapeHTML(item.status) + '">' +
                  '<option value="Pending"' + (item.status === "Pending" ? " selected" : "") + ">Pending</option>" +
                  '<option value="In Progress"' + (item.status === "In Progress" ? " selected" : "") + ">In Progress</option>" +
                  '<option value="Resolved"' + (item.status === "Resolved" ? " selected" : "") + ">Resolved</option>" +
                "</select>" +
              "</div>" +
            "</div>" +
          "</article>"
        );
      })
      .join("");
  }

  function stopRealtimeListener() {
    if (typeof unsubscribeComplaints === "function") {
      unsubscribeComplaints();
      unsubscribeComplaints = null;
    }
  }

  function startRealtimeListener() {
    stopRealtimeListener();

    isLoading = true;
    loadError = null;
    renderLoadingState();

    unsubscribeComplaints = HostelSaviour.subscribeComplaints(
      function (complaints) {
        renderWardenList(complaints);
      },
      function (error) {
        console.error("Firestore subscription failed:", error);
        isLoading = false;
        loadError =
          "Could not connect to Firestore. Please check your internet connection or Firestore security rules.";
        renderErrorState(loadError);
        HostelSaviour.showToast("Failed to sync complaints from Firestore.");
      },
      { role: "warden", uid: currentWardenUid }
    );
  }

  // Listen for status dropdown changes (event delegation)
  listEl.addEventListener("change", async function (event) {
    const select = event.target;
    if (!select.matches(".status-select")) return;

    const docId = select.getAttribute("data-complaint-id");
    const complaintCode = select.getAttribute("data-complaint-code") || docId;
    const prevStatus = select.getAttribute("data-prev-status");
    const newStatus = select.value;

    select.disabled = true;
    try {
      await HostelSaviour.updateComplaintStatus(docId, newStatus);
      select.setAttribute("data-prev-status", newStatus);
      HostelSaviour.showToast(
        "Complaint " + complaintCode + " marked as " + newStatus + "."
      );
    } catch (error) {
      console.error("Failed to update status:", error);
      if (prevStatus) {
        select.value = prevStatus;
      }
      HostelSaviour.showToast(getAuthErrorMessage(error));
    } finally {
      select.disabled = false;
    }
  });

  // Reset all filters
  function clearAllFilters() {
    searchInput.value = "";
    statusFilter.value = "All";
    categoryFilter.value = "All";
    buildingFilter.value = "All";
    renderWardenList();
  }

  // Filter event listeners
  searchInput.addEventListener("input", function () {
    renderWardenList();
  });
  statusFilter.addEventListener("change", function () {
    renderWardenList();
  });
  categoryFilter.addEventListener("change", function () {
    renderWardenList();
  });
  buildingFilter.addEventListener("change", function () {
    renderWardenList();
  });
  clearFiltersBtn.addEventListener("click", clearAllFilters);

  // Reset demo data button
  resetDemoBtn.addEventListener("click", async function () {
    resetDemoBtn.disabled = true;
    try {
      await HostelSaviour.resetDemoData();
      clearAllFilters();
      HostelSaviour.showToast("Demo data has been reset in Firestore.");
    } catch (error) {
      console.error("Failed to reset demo data:", error);
      HostelSaviour.showToast(getAuthErrorMessage(error));
    } finally {
      resetDemoBtn.disabled = false;
    }
  });

  // Watch Firebase Authentication state
  subscribeAuthState(function (authState) {
    authLoadingState.hidden = true;

    if (!authState.user) {
      stopRealtimeListener();
      currentWardenUid = null;
      cachedComplaints = [];
      wardenWorkspace.hidden = true;
      userSessionBar.hidden = true;
      resetDemoBtn.hidden = true;
      roleBlocked.hidden = true;
      authGate.hidden = false;
      authCard.hidden = false;
      return;
    }

    userEmailLabel.textContent = authState.user.email || "";
    userSessionBar.hidden = false;

    if (authState.role === "warden") {
      currentWardenUid = authState.user.uid;
      userRoleBadge.textContent = "Warden";
      resetDemoBtn.hidden = false;
      authGate.hidden = true;
      authCard.hidden = true;
      roleBlocked.hidden = true;
      wardenWorkspace.hidden = false;
      startRealtimeListener();
    } else {
      stopRealtimeListener();
      currentWardenUid = null;
      userRoleBadge.textContent = authState.role === "student" ? "Student" : "No Role";
      wardenWorkspace.hidden = true;
      resetDemoBtn.hidden = true;
      authGate.hidden = false;
      authCard.hidden = true;
      roleBlocked.hidden = false;
    }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initWardenDashboard);
} else {
  initWardenDashboard();
}
