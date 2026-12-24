/* ==========================================================================
   HostelSaviour - Warden Dashboard Script
   Handles filtering, overview counts, and updating complaint statuses.
   ========================================================================== */

import { HostelSaviour } from "./data.js";

function initWardenDashboard() {
  HostelSaviour.initTheme();
  HostelSaviour.initNavbar();

  // Grab DOM elements
  const searchInput = document.getElementById("searchInput");
  const statusFilter = document.getElementById("statusFilter");
  const categoryFilter = document.getElementById("categoryFilter");
  const buildingFilter = document.getElementById("buildingFilter");
  const clearFiltersBtn = document.getElementById("clearFiltersBtn");
  const resetDemoBtn = document.getElementById("resetDemoBtn");

  const listEl = document.getElementById("wardenComplaintList");
  const visibleCountEl = document.getElementById("visibleCount");

  let cachedComplaints = [];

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
    }
    const allComplaints = cachedComplaints;
    renderStats(allComplaints);

    const searchTerm = searchInput.value.trim().toLowerCase();
    const selectedStatus = statusFilter.value;
    const selectedCategory = categoryFilter.value;
    const selectedBuilding = buildingFilter.value;

    const filtered = allComplaints.filter(function (item) {
      const matchesStatus =
        selectedStatus === "All" || item.status === selectedStatus;
      const matchesCategory =
        selectedCategory === "All" || item.category === selectedCategory;
      const matchesBuilding =
        selectedBuilding === "All" || item.building === selectedBuilding;
      const matchesSearch =
        !searchTerm ||
        item.title.toLowerCase().indexOf(searchTerm) !== -1 ||
        item.description.toLowerCase().indexOf(searchTerm) !== -1 ||
        item.building.toLowerCase().indexOf(searchTerm) !== -1 ||
        item.roomNumber.toLowerCase().indexOf(searchTerm) !== -1 ||
        item.id.toLowerCase().indexOf(searchTerm) !== -1;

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
        const safeId = HostelSaviour.escapeHTML(item.id);

        return (
          '<article class="complaint-card">' +
            '<div class="complaint-top">' +
              "<div>" +
                '<div class="complaint-meta-top">' +
                  '<span class="complaint-id">' + safeId + "</span>" +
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
                "<span><strong>Logged:</strong> " + HostelSaviour.escapeHTML(item.createdAt) + "</span>" +
              "</div>" +
              '<div class="warden-actions">' +
                '<label for="status-' + safeId + '">Update Status:</label>' +
                '<select id="status-' + safeId + '" class="form-control status-select" data-complaint-id="' + safeId + '">' +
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

  async function loadComplaints() {
    const complaints = await HostelSaviour.getComplaints();
    renderWardenList(complaints);
  }

  // Listen for status dropdown changes (event delegation)
  listEl.addEventListener("change", async function (event) {
    const select = event.target;
    if (!select.matches(".status-select")) return;

    const complaintId = select.getAttribute("data-complaint-id");
    const newStatus = select.value;

    select.disabled = true;
    try {
      const updated = await HostelSaviour.updateComplaintStatus(
        complaintId,
        newStatus
      );
      if (updated) {
        await loadComplaints();
        HostelSaviour.showToast(
          "Complaint " + complaintId + " marked as " + newStatus + "."
        );
      }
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
    const freshData = await HostelSaviour.resetDemoData();
    clearAllFilters();
    renderWardenList(freshData);
    HostelSaviour.showToast("Demo data has been reset.");
  });

  // Initial load and real-time Firestore subscription
  loadComplaints();
  HostelSaviour.subscribeComplaints(function (complaints) {
    renderWardenList(complaints);
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initWardenDashboard);
} else {
  initWardenDashboard();
}
