/* ==========================================================================
   HostelSaviour - Student Dashboard Script
   Handles Firebase Authentication, role checks, async Firestore complaint
   submission, real-time updates, filtering, stats, and loading/error states.
   ========================================================================== */

import { HostelSaviour } from "./data.js";
import {
  getAuthErrorMessage,
  loginUser,
  logoutUser,
  registerStudent,
  subscribeAuthState
} from "./auth.js";

function initStudentDashboard() {
  HostelSaviour.initTheme();
  HostelSaviour.initNavbar();

  // Auth DOM elements
  const authGate = document.getElementById("studentAuthGate");
  const authLoadingState = document.getElementById("authLoadingState");
  const authCard = document.getElementById("studentAuthCard");
  const authRoleBlocked = document.getElementById("authRoleBlocked");
  const authForm = document.getElementById("studentAuthForm");
  const authTitle = document.getElementById("studentAuthTitle");
  const authEmail = document.getElementById("authEmail");
  const authPassword = document.getElementById("authPassword");
  const authSubmitBtn = document.getElementById("authSubmitBtn");
  const authErrorBox = document.getElementById("authErrorBox");
  const tabSignIn = document.getElementById("tabSignIn");
  const tabSignUp = document.getElementById("tabSignUp");

  const userSessionBar = document.getElementById("userSessionBar");
  const userEmailLabel = document.getElementById("userEmailLabel");
  const userRoleBadge = document.getElementById("userRoleBadge");
  const logoutBtn = document.getElementById("logoutBtn");
  const blockedLogoutBtn = document.getElementById("blockedLogoutBtn");
  const studentWorkspace = document.getElementById("studentWorkspace");

  // Dashboard DOM elements
  const complaintForm = document.getElementById("complaintForm");
  const titleInput = document.getElementById("title");
  const categoryInput = document.getElementById("category");
  const buildingInput = document.getElementById("building");
  const roomInput = document.getElementById("roomNumber");
  const descriptionInput = document.getElementById("description");

  const searchInput = document.getElementById("searchInput");
  const categoryFilter = document.getElementById("categoryFilter");
  const statusFilter = document.getElementById("statusFilter");
  const complaintListEl = document.getElementById("complaintList");
  const visibleCountEl = document.getElementById("visibleCount");
  const resetDemoBtn = document.getElementById("resetDemoBtn");

  let authMode = "signin";
  let currentAuth = { role: null, uid: null };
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

  function setAuthMode(mode) {
    authMode = mode === "signup" ? "signup" : "signin";
    clearAuthError();
    const isSignUp = authMode === "signup";
    tabSignIn.classList.toggle("active", !isSignUp);
    tabSignUp.classList.toggle("active", isSignUp);
    tabSignIn.setAttribute("aria-selected", String(!isSignUp));
    tabSignUp.setAttribute("aria-selected", String(isSignUp));
    authTitle.textContent = isSignUp ? "Create Student Account" : "Student Sign In";
    authSubmitBtn.textContent = isSignUp ? "Create Student Account" : "Sign In";
    authPassword.setAttribute(
      "autocomplete",
      isSignUp ? "new-password" : "current-password"
    );
  }

  tabSignIn.addEventListener("click", function () {
    setAuthMode("signin");
  });

  tabSignUp.addEventListener("click", function () {
    setAuthMode("signup");
  });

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
    authSubmitBtn.textContent =
      authMode === "signup" ? "Creating account..." : "Signing in...";

    try {
      if (authMode === "signup") {
        await registerStudent(email, password);
        HostelSaviour.showToast("Student account created! Welcome.");
      } else {
        await loginUser(email, password);
        HostelSaviour.showToast("Signed in successfully.");
      }
      authForm.reset();
    } catch (error) {
      console.error("Student auth error:", error);
      showAuthError(getAuthErrorMessage(error));
    } finally {
      authSubmitBtn.disabled = false;
      authSubmitBtn.textContent =
        authMode === "signup" ? "Create Student Account" : "Sign In";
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
    complaintListEl.innerHTML =
      '<div class="loading-state" role="status" aria-live="polite">' +
        '<div class="spinner" aria-hidden="true"></div>' +
        "<h3>Loading complaints...</h3>" +
        "<p>Connecting to Firebase Firestore for live updates.</p>" +
      "</div>";
  }

  function renderErrorState(message) {
    visibleCountEl.textContent = "0";
    complaintListEl.innerHTML =
      '<div class="error-state" role="alert">' +
        "<h3>Unable to load complaints</h3>" +
        "<p>" + HostelSaviour.escapeHTML(message) + "</p>" +
        '<button type="button" id="retryStudentLoadBtn" class="btn btn-secondary btn-sm" style="margin-top: 14px;">Retry</button>' +
      "</div>";

    const retryBtn = document.getElementById("retryStudentLoadBtn");
    if (retryBtn) {
      retryBtn.addEventListener("click", startRealtimeListener);
    }
  }

  // Update the 4 summary stat cards at the top
  function renderStats(complaints) {
    const stats = HostelSaviour.getStats(complaints);
    document.getElementById("statTotal").textContent = stats.total;
    document.getElementById("statPending").textContent = stats.pending;
    document.getElementById("statProgress").textContent = stats.inProgress;
    document.getElementById("statResolved").textContent = stats.resolved;
  }

  // Filter and display the complaint cards
  function renderComplaints(complaints) {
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
    const selectedCategory = categoryFilter.value;
    const selectedStatus = statusFilter.value;

    const filtered = allComplaints.filter(function (item) {
      const code = String(item.complaintCode || item.id || "").toLowerCase();
      const matchesCategory =
        selectedCategory === "All" || item.category === selectedCategory;
      const matchesStatus =
        selectedStatus === "All" || item.status === selectedStatus;
      const matchesSearch =
        !searchTerm ||
        String(item.title || "").toLowerCase().indexOf(searchTerm) !== -1 ||
        String(item.description || "").toLowerCase().indexOf(searchTerm) !== -1 ||
        String(item.building || "").toLowerCase().indexOf(searchTerm) !== -1 ||
        String(item.roomNumber || "").toLowerCase().indexOf(searchTerm) !== -1 ||
        code.indexOf(searchTerm) !== -1;

      return matchesCategory && matchesStatus && matchesSearch;
    });

    visibleCountEl.textContent = filtered.length;

    if (filtered.length === 0) {
      complaintListEl.innerHTML =
        '<div class="empty-state">' +
          "<h3>No matching complaints found</h3>" +
          "<p>Try clearing your filters or submit a new complaint using the form.</p>" +
        "</div>";
      return;
    }

    complaintListEl.innerHTML = filtered
      .map(function (item) {
        const statusClass = HostelSaviour.getStatusClass(item.status);
        const displayCode = item.complaintCode || item.id;
        const formattedTime = HostelSaviour.formatTimestamp(item.createdAt);

        return (
          '<article class="complaint-card">' +
            '<div class="complaint-top">' +
              "<div>" +
                '<div class="complaint-meta-top">' +
                  '<span class="complaint-id">' + HostelSaviour.escapeHTML(displayCode) + "</span>" +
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
              "</div>" +
              "<span>" + HostelSaviour.escapeHTML(formattedTime) + "</span>" +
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
        renderComplaints(complaints);
      },
      function (error) {
        console.error("Firestore subscription failed:", error);
        isLoading = false;
        if (error && error.code === "failed-precondition") {
          loadError =
            "Firestore composite index required for student queries (createdBy + createdAt). Check the browser console link to create it.";
        } else {
          loadError =
            "Could not connect to Firestore. Please check your internet connection or Firestore security rules.";
        }
        renderErrorState(loadError);
        HostelSaviour.showToast("Failed to sync complaints from Firestore.");
      },
      { role: currentAuth.role, uid: currentAuth.uid }
    );
  }

  // Handle new complaint submission
  complaintForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const title = titleInput.value.trim();
    const category = categoryInput.value;
    const building = buildingInput.value;
    const roomNumber = roomInput.value.trim();
    const description = descriptionInput.value.trim();

    if (!title || !category || !building || !roomNumber || !description) {
      HostelSaviour.showToast("Please fill in all fields before submitting.");
      return;
    }

    const submitBtn = complaintForm.querySelector('button[type="submit"]');
    const originalBtnText = submitBtn ? submitBtn.textContent : "";
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Submitting...";
    }

    try {
      const created = await HostelSaviour.addComplaint({
        title: title,
        category: category,
        building: building,
        roomNumber: roomNumber,
        description: description
      });

      complaintForm.reset();
      searchInput.value = "";
      categoryFilter.value = "All";
      statusFilter.value = "All";

      HostelSaviour.showToast("Complaint " + created.complaintCode + " submitted!");
    } catch (error) {
      console.error("Failed to submit complaint:", error);
      HostelSaviour.showToast(getAuthErrorMessage(error));
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = originalBtnText;
      }
    }
  });

  // Re-render whenever search or filters change
  searchInput.addEventListener("input", function () {
    renderComplaints();
  });
  categoryFilter.addEventListener("change", function () {
    renderComplaints();
  });
  statusFilter.addEventListener("change", function () {
    renderComplaints();
  });

  // Reset demo data button (only visible to wardens)
  resetDemoBtn.addEventListener("click", async function () {
    resetDemoBtn.disabled = true;
    try {
      await HostelSaviour.resetDemoData();
      searchInput.value = "";
      categoryFilter.value = "All";
      statusFilter.value = "All";
      HostelSaviour.showToast("Demo data has been reset in Firestore.");
    } catch (error) {
      console.error("Failed to reset demo data:", error);
      HostelSaviour.showToast("Only wardens can reset demo data.");
    } finally {
      resetDemoBtn.disabled = false;
    }
  });

  // Watch Firebase Authentication state
  subscribeAuthState(function (authState) {
    authLoadingState.hidden = true;

    if (!authState.user) {
      stopRealtimeListener();
      currentAuth = { role: null, uid: null };
      cachedComplaints = [];
      studentWorkspace.hidden = true;
      userSessionBar.hidden = true;
      resetDemoBtn.hidden = true;
      authRoleBlocked.hidden = true;
      authGate.hidden = false;
      authCard.hidden = false;
      return;
    }

    userEmailLabel.textContent = authState.user.email || "";
    userSessionBar.hidden = false;

    if (authState.role === "student" || authState.role === "warden") {
      currentAuth = { role: authState.role, uid: authState.user.uid };
      userRoleBadge.textContent = authState.role === "warden" ? "Warden" : "Student";
      resetDemoBtn.hidden = authState.role !== "warden";
      authGate.hidden = true;
      authCard.hidden = true;
      authRoleBlocked.hidden = true;
      studentWorkspace.hidden = false;
      startRealtimeListener();
    } else {
      stopRealtimeListener();
      currentAuth = { role: null, uid: null };
      studentWorkspace.hidden = true;
      resetDemoBtn.hidden = true;
      authGate.hidden = false;
      authCard.hidden = true;
      authRoleBlocked.hidden = false;
    }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initStudentDashboard);
} else {
  initStudentDashboard();
}
