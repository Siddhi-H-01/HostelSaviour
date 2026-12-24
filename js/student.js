/* ==========================================================================
   HostelSaviour - Student Dashboard Script
   Handles complaint submission, filtering, stats, and rendering the list.
   ========================================================================== */

import { HostelSaviour } from "./data.js";

function initStudentDashboard() {
  HostelSaviour.initTheme();
  HostelSaviour.initNavbar();

  // Grab DOM elements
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

  let cachedComplaints = [];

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
    }
    const allComplaints = cachedComplaints;
    renderStats(allComplaints);

    const searchTerm = searchInput.value.trim().toLowerCase();
    const selectedCategory = categoryFilter.value;
    const selectedStatus = statusFilter.value;

    const filtered = allComplaints.filter(function (item) {
      const matchesCategory =
        selectedCategory === "All" || item.category === selectedCategory;
      const matchesStatus =
        selectedStatus === "All" || item.status === selectedStatus;
      const matchesSearch =
        !searchTerm ||
        item.title.toLowerCase().indexOf(searchTerm) !== -1 ||
        item.description.toLowerCase().indexOf(searchTerm) !== -1 ||
        item.building.toLowerCase().indexOf(searchTerm) !== -1 ||
        item.roomNumber.toLowerCase().indexOf(searchTerm) !== -1 ||
        item.id.toLowerCase().indexOf(searchTerm) !== -1;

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
        return (
          '<article class="complaint-card">' +
            '<div class="complaint-top">' +
              "<div>" +
                '<div class="complaint-meta-top">' +
                  '<span class="complaint-id">' + HostelSaviour.escapeHTML(item.id) + "</span>" +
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
              "<span>" + HostelSaviour.escapeHTML(item.createdAt) + "</span>" +
            "</div>" +
          "</article>"
        );
      })
      .join("");
  }

  async function loadComplaints() {
    const complaints = await HostelSaviour.getComplaints();
    renderComplaints(complaints);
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
    if (submitBtn) submitBtn.disabled = true;

    try {
      const created = await HostelSaviour.addComplaint({
        title: title,
        category: category,
        building: building,
        roomNumber: roomNumber,
        description: description
      });

      complaintForm.reset();
      // Reset filters so the student immediately sees their newly submitted complaint
      searchInput.value = "";
      categoryFilter.value = "All";
      statusFilter.value = "All";

      await loadComplaints();
      HostelSaviour.showToast("Complaint " + created.id + " submitted!");
    } finally {
      if (submitBtn) submitBtn.disabled = false;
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

  // Reset demo data button
  resetDemoBtn.addEventListener("click", async function () {
    const freshData = await HostelSaviour.resetDemoData();
    searchInput.value = "";
    categoryFilter.value = "All";
    statusFilter.value = "All";
    renderComplaints(freshData);
    HostelSaviour.showToast("Demo data has been reset.");
  });

  // Initial load and real-time Firestore subscription
  loadComplaints();
  HostelSaviour.subscribeComplaints(function (complaints) {
    renderComplaints(complaints);
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initStudentDashboard);
} else {
  initStudentDashboard();
}
