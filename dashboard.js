
import { auth, db } from "./firebase.js";

import {
    collection,
    addDoc,
    onSnapshot,
    serverTimestamp,
    doc,
    updateDoc,
    deleteDoc
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

// Dashboard elements
const totalProjects = document.getElementById("totalProjects");
const ongoingProjects = document.getElementById("ongoingProjects");
const completedProjects = document.getElementById("completedProjects");
const pendingProjects = document.getElementById("pendingProjects");

const totalValue = document.getElementById("totalValue");
const receivedValue = document.getElementById("receivedValue");
const pendingValue = document.getElementById("pendingValue");

const projectsTable = document.getElementById("projectsTable");
const projectCount = document.getElementById("projectCount");
const dashboardMessage = document.getElementById("dashboardMessage");

const projectModal = document.getElementById("projectModal");
// Project Details Elements
const detailsModal = document.getElementById("detailsModal");

const detailName = document.getElementById("detailName");
const detailClient = document.getElementById("detailClient");
const detailStatus = document.getElementById("detailStatus");
const detailProgress = document.getElementById("detailProgress");
const detailProgressBar = document.getElementById("detailProgressBar");

const detailAssigned = document.getElementById("detailAssigned");
const detailTechnology = document.getElementById("detailTechnology");

const detailAmount = document.getElementById("detailAmount");
const detailReceived = document.getElementById("detailReceived");
const detailPending = document.getElementById("detailPending");

const detailStartDate = document.getElementById("detailStartDate");
const detailDeadline = document.getElementById("detailDeadline");
const detailCompletionDate = document.getElementById("detailCompletionDate");

const detailDescription = document.getElementById("detailDescription");
const projectForm = document.getElementById("projectForm");
const saveButton = document.getElementById("saveProject");

let allProjects = [];
let editingProjectId = null;
let unsubscribeProjects = null;

const currency = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
});

// Escape user data before inserting it into HTML
function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

// Authentication check
onAuthStateChanged(auth, user => {

    if (!user) {
        window.location.replace("index.html");
        return;
    }

    const email = user.email || "";

    const name =
        email === "tahakhokharwala5253@gmail.com" ? "Taha" :
        email === "kasimhuzefa521@gmail.com" ? "Huzefa" :
        "Team Member";

    document.getElementById("userName").textContent = name;
    document.getElementById("userEmail").textContent = email;
    document.getElementById("userAvatar").textContent = name.charAt(0);

    listenToProjects();
});

// Real-time database listener
function listenToProjects() {

    const projectsRef = collection(db, "projects");

    unsubscribeProjects = onSnapshot(projectsRef, snapshot => {

        allProjects = snapshot.docs.map(item => ({
            id: item.id,
            ...item.data()
        }));

        updateDashboard();
        dashboardMessage.textContent = "";

    }, error => {

        console.error("Firestore error:", error);

        dashboardMessage.textContent =
            "Unable to load projects. Please check your connection and database rules.";
    });
}

// Update dashboard statistics
function updateDashboard() {

    const total = allProjects.length;

    const ongoing = allProjects.filter(
        p => p.status === "Ongoing"
    ).length;

    const completed = allProjects.filter(
        p => p.status === "Completed"
    ).length;

    const pending = allProjects.filter(
        p => p.status === "Pending"
    ).length;

    const value = allProjects.reduce(
        (sum, p) => sum + Number(p.amount || 0), 0
    );

    const received = allProjects.reduce(
        (sum, p) => sum + Number(p.received || 0), 0
    );

    totalProjects.textContent = total;
    ongoingProjects.textContent = ongoing;
    completedProjects.textContent = completed;
    pendingProjects.textContent = pending;

    totalValue.textContent = currency.format(value);
    receivedValue.textContent = currency.format(received);
    pendingValue.textContent = currency.format(Math.max(0, value - received));

    renderProjects();
}

// Search and filter
function renderProjects() {

    const searchText =
        document.getElementById("projectSearch").value.trim().toLowerCase();

    const selectedStatus =
        document.getElementById("statusFilter").value;

    const filtered = allProjects.filter(project => {

        const matchesSearch =
            String(project.name || "").toLowerCase().includes(searchText) ||
            String(project.client || "").toLowerCase().includes(searchText);

        const matchesStatus =
            selectedStatus === "All" ||
            project.status === selectedStatus;

        return matchesSearch && matchesStatus;
    });

    filtered.sort((a, b) => {
        const dateA = a.createdAt?.toMillis?.() || 0;
        const dateB = b.createdAt?.toMillis?.() || 0;
        return dateB - dateA;
    });

    projectCount.textContent =
        `Showing ${filtered.length} of ${allProjects.length} projects`;

    if (filtered.length === 0) {
        projectsTable.innerHTML = `
            <tr>
                <td colspan="6" class="empty-state">
                    No matching projects found.
                </td>
            </tr>
        `;
        return;
    }

    projectsTable.innerHTML = filtered.map(project => {

        const statusClass =
            String(project.status || "Pending").toLowerCase();

        return `
            <tr>
                <td>${escapeHTML(project.name)}</td>
                <td>${escapeHTML(project.client)}</td>
                <td>${escapeHTML(project.assignedTo)}</td>
                <td>${currency.format(Number(project.amount || 0))}</td>
                <td>
                    <span class="status ${statusClass}">
                        ${escapeHTML(project.status)}
                    </span>
                </td>
                <td>
                    <div class="action-buttons">

    <button class="action-button"
        data-action="view"
        data-id="${escapeHTML(project.id)}">
        View
    </button>

    <button class="action-button edit-button"
        data-action="edit"
        data-id="${escapeHTML(project.id)}">
        Edit
    </button>

    <button class="action-button delete-button"
        data-action="delete"
        data-id="${escapeHTML(project.id)}">
        Delete
    </button>

</div>
                </td>
            </tr>
        `;
    }).join("");
}

// Search and filter events
document.getElementById("projectSearch")
    .addEventListener("input", renderProjects);

document.getElementById("statusFilter")
    .addEventListener("change", renderProjects);

// Modal controls
function openModal() {
    projectModal.classList.add("show");
}

function closeModal() {
    projectModal.classList.remove("show");
    projectForm.reset();

    editingProjectId = null;

    document.getElementById("progressValue").textContent = "0%";

    document.querySelector(".modal-header h2").textContent = "Add New Project";
    saveButton.textContent = "Save Project";
}

document.getElementById("openProjectModal")
    .addEventListener("click", () => {
        closeModal();
        openModal();
    });

document.getElementById("closeProjectModal")
    .addEventListener("click", closeModal);

document.getElementById("cancelProject")
    .addEventListener("click", closeModal);

projectModal.addEventListener("click", event => {
    if (event.target === projectModal) closeModal();
});

// Fill form when editing a project

function editProject(projectId) {

    const project = allProjects.find(p => p.id === projectId);

    if (!project) return;

    editingProjectId = projectId;

    document.getElementById("projectName").value = project.name || "";
    document.getElementById("clientName").value = project.client || "";
    document.getElementById("assignedTo").value = project.assignedTo || "";
    document.getElementById("technology").value = project.technology || "";
    document.getElementById("projectAmount").value = project.amount ?? 0;
    document.getElementById("amountReceived").value = project.received ?? 0;
    document.getElementById("projectStatus").value = project.status || "Pending";
    document.getElementById("projectDeadline").value = project.deadline || "";

    // Load additional project details
    document.getElementById("projectDescription").value =
        project.description || "";

    document.getElementById("startDate").value =
        project.startDate || "";

    document.getElementById("completionDate").value =
        project.completionDate || "";

    document.getElementById("projectProgress").value =
        project.progress ?? 0;

    document.getElementById("progressValue").textContent =
        `${project.progress ?? 0}%`;

    document.querySelector(".modal-header h2").textContent = "Edit Project";
    saveButton.textContent = "Update Project";

    openModal();
}
// View complete project details
function viewProject(projectId) {
    const project = allProjects.find(p => p.id === projectId);

    if (!project) return;

    const progress = Math.min(100, Math.max(0, Number(project.progress || 0)));
    const amount = Number(project.amount || 0);
    const received = Number(project.received || 0);

    detailName.textContent = project.name || "-";
    detailClient.textContent = project.client || "-";

    detailStatus.textContent = project.status || "Pending";
    detailStatus.className =
        `status ${String(project.status || "Pending").toLowerCase()}`;

    detailProgress.textContent = `${progress}%`;
    detailProgressBar.style.width = `${progress}%`;

    detailAssigned.textContent = project.assignedTo || "-";
    detailTechnology.textContent = project.technology || "-";

    detailAmount.textContent = currency.format(amount);
    detailReceived.textContent = currency.format(received);
    detailPending.textContent = currency.format(Math.max(0, amount - received));

    detailStartDate.textContent = project.startDate || "-";
    detailDeadline.textContent = project.deadline || "-";
    detailCompletionDate.textContent = project.completionDate || "-";

    detailDescription.textContent =
        project.description || "No description added.";

    detailsModal.classList.add("show");
}
// Handle edit and delete buttons
projectsTable.addEventListener("click", async event => {

    const button = event.target.closest("button[data-action]");

    if (!button) return;

    const projectId = button.dataset.id;
    const action = button.dataset.action;

    if (action === "edit") {
        editProject(projectId);
    }
    if (action === "view") {
    viewProject(projectId);
}
    

    if (action === "delete") {

        const confirmed = confirm(
            "Are you sure you want to delete this project? This cannot be undone."
        );

        if (!confirmed) return;

        button.disabled = true;

        try {

            await deleteDoc(doc(db, "projects", projectId));

        } catch (error) {

            console.error("Delete error:", error);
            alert("Unable to delete project. Please try again.");
            button.disabled = false;
        }
    }
});

// Save new project or update existing project
projectForm.addEventListener("submit", async event => {

    event.preventDefault();

    const user = auth.currentUser;

    if (!user) {
        alert("Please log in again.");
        return;
    }

    const amount = Number(
        document.getElementById("projectAmount").value
    );

    const received = Number(
        document.getElementById("amountReceived").value || 0
    );

    if (
        !Number.isFinite(amount) ||
        !Number.isFinite(received) ||
        amount < 0 ||
        received < 0 ||
        received > amount
    ) {
        alert("Please enter valid amounts. Received amount cannot exceed project amount.");
        return;
    }

    
const project = {
    name: document.getElementById("projectName").value.trim(),
    client: document.getElementById("clientName").value.trim(),
    assignedTo: document.getElementById("assignedTo").value,
    technology: document.getElementById("technology").value.trim(),
    amount,
    received,
    status: document.getElementById("projectStatus").value,
    deadline: document.getElementById("projectDeadline").value,

    // Additional project details
    description: document.getElementById("projectDescription").value.trim(),
    startDate: document.getElementById("startDate").value,
    completionDate: document.getElementById("completionDate").value,
    progress: Number(document.getElementById("projectProgress").value)
};


    if (!project.name || !project.client || !project.assignedTo) {
        alert("Please complete all required fields.");
        return;
    }

    saveButton.disabled = true;
    saveButton.textContent = editingProjectId ? "Updating..." : "Saving...";

    try {

        if (editingProjectId) {

            await updateDoc(
                doc(db, "projects", editingProjectId),
                {
                    ...project,
                    updatedAt: serverTimestamp(),
                    updatedBy: user.uid
                }
            );

        } else {

            await addDoc(collection(db, "projects"), {
                ...project,
                createdBy: user.uid,
                createdByEmail: user.email,
                createdAt: serverTimestamp()
            });
        }

        closeModal();

    } catch (error) {

        console.error("Save error:", error);
        alert("Unable to save project. Please try again.");

    } finally {

        saveButton.disabled = false;
        saveButton.textContent = editingProjectId
            ? "Update Project"
            : "Save Project";
    }
});

// Logout
document.getElementById("logoutButton")
    .addEventListener("click", async () => {

        if (unsubscribeProjects) unsubscribeProjects();

        try {
            await signOut(auth);
            window.location.replace("index.html");
        } catch (error) {
            console.error("Logout error:", error);
            alert("Unable to sign out. Please try again.");
        }
    });

// Mobile sidebar

/* RESPONSIVE SIDEBAR TOGGLE */
const sidebar = document.getElementById("sidebar");
const menuButton = document.getElementById("menuButton");

function closeSidebar() {
    sidebar.classList.remove("active");
    menuButton.textContent = "☰";
    menuButton.setAttribute("aria-label", "Open menu");
}

menuButton.addEventListener("click", () => {
    const isOpen = sidebar.classList.toggle("active");

    menuButton.textContent = isOpen ? "×" : "☰";
    menuButton.setAttribute(
        "aria-label",
        isOpen ? "Close menu" : "Open menu"
    );
});

// Close menu after selecting a navigation link
document.querySelectorAll(".nav-link").forEach(link => {
    link.addEventListener("click", closeSidebar);
});

// Close menu with Escape key
document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeSidebar();
    }
});

// Live project progress percentage
const progressSlider = document.getElementById("projectProgress");
const progressValue = document.getElementById("progressValue");

progressSlider.addEventListener("input", () => {
    progressValue.textContent = `${progressSlider.value}%`;
});
// Close Project Details popup
document.getElementById("closeDetailsModal")
    .addEventListener("click", () => {
        detailsModal.classList.remove("show");
    });

detailsModal.addEventListener("click", event => {
    if (event.target === detailsModal) {
        detailsModal.classList.remove("show");
    }
});
