/* ==========================================================================
   HostelSaviour - Sample Data & Shared Helper Functions
   Uses the browser's localStorage so Student and Warden dashboards stay in sync
   without needing a backend or Firebase yet.
   ========================================================================== */

(function (window) {
  "use strict";

  const STORAGE_KEY = "hostelsaviour_complaints_v1";
  const THEME_STORAGE_KEY = "hostelsaviour_theme_v1";
  const DEFAULT_THEME = "dark";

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
      createdAt: "14 Dec 2026, 08:15 AM"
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
      createdAt: "13 Dec 2026, 09:40 PM"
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
      createdAt: "13 Dec 2026, 05:20 PM"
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
      createdAt: "12 Dec 2026, 02:10 PM"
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
      createdAt: "11 Dec 2026, 11:05 AM"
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
      createdAt: "10 Dec 2026, 04:30 PM"
    }
  ];

  // Read complaints from localStorage, or load sample data on first visit
  function getComplaints() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) {
        const initial = cloneSampleData();
        saveComplaints(initial);
        return initial;
      }
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) {
        const initial = cloneSampleData();
        saveComplaints(initial);
        return initial;
      }
      return parsed;
    } catch (error) {
      console.error("Could not read localStorage:", error);
      return cloneSampleData();
    }
  }

  // Save complaints array to localStorage
  function saveComplaints(complaints) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(complaints));
    } catch (error) {
      console.error("Could not save to localStorage:", error);
    }
  }

  // Create a clean copy of the sample complaints
  function cloneSampleData() {
    return SAMPLE_COMPLAINTS.map(function (item) {
      return Object.assign({}, item);
    });
  }

  // Reset demo data back to the original sample complaints
  function resetDemoData() {
    const freshData = cloneSampleData();
    saveComplaints(freshData);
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

  // Add a new complaint and save it
  function addComplaint(formData) {
    const complaints = getComplaints();
    const newComplaint = {
      id: generateComplaintId(complaints),
      title: formData.title.trim(),
      category: formData.category,
      building: formData.building,
      roomNumber: formData.roomNumber.trim(),
      description: formData.description.trim(),
      status: "Pending",
      createdAt: formatCurrentTimestamp()
    };

    // Put the newest complaint at the top of the list
    complaints.unshift(newComplaint);
    saveComplaints(complaints);
    return newComplaint;
  }

  // Update the status of a complaint by its ID
  function updateComplaintStatus(id, newStatus) {
    const allowed = ["Pending", "In Progress", "Resolved"];
    if (allowed.indexOf(newStatus) === -1) {
      return null;
    }

    const complaints = getComplaints();
    let updatedItem = null;

    const updatedList = complaints.map(function (item) {
      if (item.id === id) {
        updatedItem = Object.assign({}, item, { status: newStatus });
        return updatedItem;
      }
      return item;
    });

    saveComplaints(updatedList);
    return updatedItem;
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

  // Expose functions cleanly so other JS files can use them
  window.HostelSaviour = {
    getComplaints: getComplaints,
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
})(window);
