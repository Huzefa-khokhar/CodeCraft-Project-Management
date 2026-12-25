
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

// ==========================================
// 1. COMMON ELEMENTS & SETTINGS
// ==========================================

const $ = id => document.getElementById(id);

const currency = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
});

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function formatMoney(value) {
    return currency.format(Number(value) || 0);
}

function formatDate(value) {
    if (!value) return "-";

    const date = new Date(`${value}T00:00:00`);

    if (Number.isNaN(date.getTime())) return "-";

    return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

// Uses local calendar dates to avoid timezone errors.
function getDaysLeft(dateString) {
    if (!dateString) return null;

    const parts = dateString.split("-").map(Number);

    if (parts.length !== 3 || parts.some(Number.isNaN)) {
        return null;
    }

    const expiry = Date.UTC(parts[0], parts[1] - 1, parts[2]);
    const now = new Date();

    const today = Date.UTC(
        now.getFullYear(),
        now.getMonth(),
        now.getDate()
    );

    return Math.round((expiry - today) / 86400000);
}

function getServiceStatus(dateString) {
    const days = getDaysLeft(dateString);

    if (days === null) return "Unknown";
    if (days < 0) return "Expired";
    if (days <= 30) return "Expiring";
    return "Active";
}

function statusHTML(status) {
    const safeStatus = escapeHTML(status);
    const className = String(status || "")
        .toLowerCase()
        .replace(/\s+/g, "-");

    return `<span class="status ${escapeHTML(className)}">${safeStatus}</span>`;
}

function setMessage(message, isError = false) {
    const element = $("dashboardMessage");

    if (!element) return;

    element.textContent = message;
    element.classList.toggle("error", isError);
}

// ==========================================
// 2. PROJECT MANAGEMENT
// ==========================================

const totalProjects = $("totalProjects");
const ongoingProjects = $("ongoingProjects");
const completedProjects = $("completedProjects");
const pendingProjects = $("pendingProjects");

const totalValue = $("totalValue");
const receivedValue = $("receivedValue");
const pendingValue = $("pendingValue");

const projectsTable = $("projectsTable");
const projectCount = $("projectCount");
const projectModal = $("projectModal");
const projectForm = $("projectForm");
const saveButton = $("saveProject");
const detailsModal = $("detailsModal");

const detailName = $("detailName");
const detailClient = $("detailClient");
const detailStatus = $("detailStatus");
const detailProgress = $("detailProgress");
const detailProgressBar = $("detailProgressBar");
const detailAssigned = $("detailAssigned");
const detailTechnology = $("detailTechnology");
const detailAmount = $("detailAmount");
const detailReceived = $("detailReceived");
const detailPending = $("detailPending");
const detailStartDate = $("detailStartDate");
const detailDeadline = $("detailDeadline");
const detailCompletionDate = $("detailCompletionDate");
const detailDescription = $("detailDescription");

let allProjects = [];
let editingProjectId = null;
let unsubscribeProjects = null;

function listenToProjects() {
    unsubscribeProjects = onSnapshot(
        collection(db, "projects"),
        snapshot => {
            allProjects = snapshot.docs.map(item => ({
                id: item.id,
                ...item.data()
            }));

            updateProjectDashboard();
        },
        error => {
            console.error("Projects error:", error);
            setMessage("Unable to load projects. Check your connection and Firestore rules.", true);
        }
    );
}

function updateProjectDashboard() {
    const total = allProjects.length;

    const ongoing = allProjects.filter(p => p.status === "Ongoing").length;
    const completed = allProjects.filter(p => p.status === "Completed").length;
    const pending = allProjects.filter(p => p.status === "Pending").length;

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

    totalValue.textContent = formatMoney(value);
    receivedValue.textContent = formatMoney(received);
    pendingValue.textContent = formatMoney(Math.max(0, value - received));

    renderProjects();
}

function renderProjects() {
    const searchText = $("projectSearch").value.trim().toLowerCase();
    const selectedStatus = $("statusFilter").value;

    const filtered = allProjects.filter(project => {
        const matchesSearch =
            String(project.name || "").toLowerCase().includes(searchText) ||
            String(project.client || "").toLowerCase().includes(searchText);

        const matchesStatus =
            selectedStatus === "All" ||
            project.status === selectedStatus;

        return matchesSearch && matchesStatus;
    });

    filtered.sort((a, b) =>
        (b.createdAt?.toMillis?.() || 0) -
        (a.createdAt?.toMillis?.() || 0)
    );

    projectCount.textContent =
        `Showing ${filtered.length} of ${allProjects.length} projects`;

    if (!filtered.length) {
        projectsTable.innerHTML = `
            <tr>
                <td colspan="6" class="empty-state">
                    No matching projects found.
                </td>
            </tr>
        `;
        return;
    }

    projectsTable.innerHTML = filtered.map(project => `
        <tr>
            <td>${escapeHTML(project.name)}</td>
            <td>${escapeHTML(project.client)}</td>
            <td>${escapeHTML(project.assignedTo)}</td>
            <td>${formatMoney(project.amount)}</td>
            <td>${statusHTML(project.status || "Pending")}</td>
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
    `).join("");
}

$("projectSearch").addEventListener("input", renderProjects);
$("statusFilter").addEventListener("change", renderProjects);

function openProjectModal() {
    projectModal.classList.add("show");
}

function closeProjectModal() {
    projectModal.classList.remove("show");
    projectForm.reset();

    editingProjectId = null;

    $("progressValue").textContent = "0%";
    $("projectProgress").value = 0;

    projectModal.querySelector(".modal-header h2").textContent =
        "Add New Project";

    saveButton.textContent = "Save Project";
    saveButton.disabled = false;
}

$("openProjectModal").addEventListener("click", () => {
    closeProjectModal();
    openProjectModal();
});

$("closeProjectModal").addEventListener("click", closeProjectModal);
$("cancelProject").addEventListener("click", closeProjectModal);

projectModal.addEventListener("click", event => {
    if (event.target === projectModal) closeProjectModal();
});

function editProject(projectId) {
    const project = allProjects.find(p => p.id === projectId);
    if (!project) return;

    editingProjectId = projectId;

    $("projectName").value = project.name || "";
    $("clientName").value = project.client || "";
    $("assignedTo").value = project.assignedTo || "";
    $("technology").value = project.technology || "";
    $("projectAmount").value = project.amount ?? 0;
    $("amountReceived").value = project.received ?? 0;
    $("projectStatus").value = project.status || "Pending";
    $("projectDeadline").value = project.deadline || "";
    $("projectDescription").value = project.description || "";
    $("startDate").value = project.startDate || "";
    $("completionDate").value = project.completionDate || "";
    $("projectProgress").value = project.progress ?? 0;
    $("progressValue").textContent = `${project.progress ?? 0}%`;

    projectModal.querySelector(".modal-header h2").textContent =
        "Edit Project";

    saveButton.textContent = "Update Project";

    openProjectModal();
}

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

    detailAmount.textContent = formatMoney(amount);
    detailReceived.textContent = formatMoney(received);
    detailPending.textContent = formatMoney(Math.max(0, amount - received));

    detailStartDate.textContent = project.startDate || "-";
    detailDeadline.textContent = project.deadline || "-";
    detailCompletionDate.textContent = project.completionDate || "-";

    detailDescription.textContent =
        project.description || "No description added.";

    detailsModal.classList.add("show");
}

projectsTable.addEventListener("click", async event => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;

    const projectId = button.dataset.id;
    const action = button.dataset.action;

    if (action === "edit") {
        editProject(projectId);
        return;
    }

    if (action === "view") {
        viewProject(projectId);
        return;
    }

    if (action === "delete") {
        if (!confirm("Delete this project permanently?")) return;

        button.disabled = true;

        try {
            await deleteDoc(doc(db, "projects", projectId));
        } catch (error) {
            console.error("Project delete error:", error);
            alert("Unable to delete project. Please try again.");
            button.disabled = false;
        }
    }
});

projectForm.addEventListener("submit", async event => {
    event.preventDefault();

    const user = auth.currentUser;
    if (!user) {
        alert("Please log in again.");
        return;
    }

    const amount = Number($("projectAmount").value);
    const received = Number($("amountReceived").value || 0);

    if (
        !Number.isFinite(amount) ||
        !Number.isFinite(received) ||
        amount < 0 ||
        received < 0 ||
        received > amount
    ) {
        alert("Enter valid amounts. Received amount cannot exceed project amount.");
        return;
    }

    const project = {
        name: $("projectName").value.trim(),
        client: $("clientName").value.trim(),
        assignedTo: $("assignedTo").value,
        technology: $("technology").value.trim(),
        amount,
        received,
        status: $("projectStatus").value,
        deadline: $("projectDeadline").value,
        description: $("projectDescription").value.trim(),
        startDate: $("startDate").value,
        completionDate: $("completionDate").value,
        progress: Number($("projectProgress").value)
    };

    if (!project.name || !project.client || !project.assignedTo) {
        alert("Please complete all required fields.");
        return;
    }

    const wasEditing = Boolean(editingProjectId);
    const currentId = editingProjectId;

    saveButton.disabled = true;
    saveButton.textContent = wasEditing ? "Updating..." : "Saving...";

    try {
        if (wasEditing) {
            await updateDoc(doc(db, "projects", currentId), {
                ...project,
                updatedAt: serverTimestamp(),
                updatedBy: user.uid
            });
        } else {
            await addDoc(collection(db, "projects"), {
                ...project,
                createdBy: user.uid,
                createdByEmail: user.email,
                createdAt: serverTimestamp()
            });
        }

        closeProjectModal();

    } catch (error) {
        console.error("Project save error:", error);
        alert("Unable to save project. Please try again.");
    } finally {
        saveButton.disabled = false;
        saveButton.textContent = "Save Project";
    }
});

// ==========================================
// 3. DOMAIN MANAGEMENT
// ==========================================

let allDomains = [];
let editingDomainId = null;
let unsubscribeDomains = null;

const domainModal = $("domainModal");
const domainForm = $("domainForm");
const saveDomainButton = $("saveDomain");

function listenToDomains() {
    unsubscribeDomains = onSnapshot(
        collection(db, "domains"),
        snapshot => {
            allDomains = snapshot.docs.map(item => ({
                id: item.id,
                ...item.data()
            }));

            renderDomains();
            updateRenewalDashboard();
        },
        error => {
            console.error("Domains error:", error);
            setMessage("Unable to load domains. Check Firestore permissions.", true);
        }
    );
}

function renderDomains() {
    const search = $("domainSearch").value.trim().toLowerCase();
    const filter = $("domainStatusFilter").value;

    const filtered = allDomains.filter(domain => {
        const status = getServiceStatus(domain.expiryDate);

        const matchesSearch =
            String(domain.domainName || "").toLowerCase().includes(search) ||
            String(domain.clientName || "").toLowerCase().includes(search) ||
            String(domain.provider || "").toLowerCase().includes(search);

        const matchesFilter =
            filter === "All" || status === filter;

        return matchesSearch && matchesFilter;
    });

    filtered.sort((a, b) =>
        (a.expiryDate || "").localeCompare(b.expiryDate || "")
    );

    $("domainCount").textContent =
        `Showing ${filtered.length} of ${allDomains.length} domains`;

    if (!filtered.length) {
        $("domainsTable").innerHTML = `
            <tr><td colspan="7" class="empty-state">
                No matching domain records found.
            </td></tr>
        `;
        return;
    }

    $("domainsTable").innerHTML = filtered.map(domain => `
        <tr>
            <td><strong>${escapeHTML(domain.domainName)}</strong></td>
            <td>${escapeHTML(domain.clientName)}</td>
            <td>${escapeHTML(domain.provider)}</td>
            <td>${formatMoney(domain.renewalCost)}</td>
            <td>${formatDate(domain.expiryDate)}</td>
            <td>${statusHTML(domain.paymentStatus || "Pending")}</td>
            <td>
                <div class="action-buttons">
                    <button class="action-button edit-button"
                        data-domain-action="edit"
                        data-id="${escapeHTML(domain.id)}">
                        Edit
                    </button>
                    <button class="action-button delete-button"
                        data-domain-action="delete"
                        data-id="${escapeHTML(domain.id)}">
                        Delete
                    </button>
                </div>
            </td>
        </tr>
    `).join("");
}

function openDomainModal() {
    domainModal.classList.add("show");
}

function closeDomainModal() {
    domainModal.classList.remove("show");
    domainForm.reset();
    editingDomainId = null;

    $("domainModalTitle").textContent = "Add Domain";
    saveDomainButton.textContent = "Save Domain";
    saveDomainButton.disabled = false;
}

$("addDomainButton").addEventListener("click", () => {
    closeDomainModal();
    openDomainModal();
});

$("closeDomainModal").addEventListener("click", closeDomainModal);
$("cancelDomain").addEventListener("click", closeDomainModal);

domainModal.addEventListener("click", event => {
    if (event.target === domainModal) closeDomainModal();
});

function editDomain(id) {
    const domain = allDomains.find(item => item.id === id);
    if (!domain) return;

    editingDomainId = id;

    $("domainName").value = domain.domainName || "";
    $("domainClient").value = domain.clientName || "";
    $("domainWebsite").value = domain.websiteName || "";
    $("domainProvider").value = domain.provider || "";
    $("domainPurchaseCost").value = domain.purchaseCost ?? 0;
    $("domainRenewalCost").value = domain.renewalCost ?? 0;
    $("domainPurchaseDate").value = domain.purchaseDate || "";
    $("domainExpiryDate").value = domain.expiryDate || "";
    $("domainPaymentStatus").value = domain.paymentStatus || "Paid";
    $("domainBillingCycle").value = domain.billingCycle || "1 Year";
    $("domainNotes").value = domain.notes || "";

    $("domainModalTitle").textContent = "Edit Domain";
    saveDomainButton.textContent = "Update Domain";

    openDomainModal();
}

$("domainsTable").addEventListener("click", async event => {
    const button = event.target.closest("button[data-domain-action]");
    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.domainAction;

    if (action === "edit") {
        editDomain(id);
        return;
    }

    if (action === "delete") {
        if (!confirm("Delete this domain record permanently?")) return;

        button.disabled = true;

        try {
            await deleteDoc(doc(db, "domains", id));
        } catch (error) {
            console.error("Domain delete error:", error);
            alert("Unable to delete domain. Please try again.");
            button.disabled = false;
        }
    }
});

domainForm.addEventListener("submit", async event => {
    event.preventDefault();

    const user = auth.currentUser;
    if (!user) {
        alert("Please log in again.");
        return;
    }

    const purchaseCost = Number($("domainPurchaseCost").value);
    const renewalCost = Number($("domainRenewalCost").value);
    const purchaseDate = $("domainPurchaseDate").value;
    const expiryDate = $("domainExpiryDate").value;

    if (
        !Number.isFinite(purchaseCost) ||
        !Number.isFinite(renewalCost) ||
        purchaseCost < 0 ||
        renewalCost < 0
    ) {
        alert("Please enter valid domain costs.");
        return;
    }

    if (expiryDate < purchaseDate) {
        alert("Expiry date cannot be earlier than purchase date.");
        return;
    }

    const domain = {
        domainName: $("domainName").value.trim().toLowerCase(),
        clientName: $("domainClient").value.trim(),
        websiteName: $("domainWebsite").value.trim(),
        provider: $("domainProvider").value.trim(),
        purchaseCost,
        renewalCost,
        purchaseDate,
        expiryDate,
        paymentStatus: $("domainPaymentStatus").value,
        billingCycle: $("domainBillingCycle").value,
        notes: $("domainNotes").value.trim()
    };

    if (!domain.domainName || !domain.clientName || !domain.provider) {
        alert("Please complete all required domain fields.");
        return;
    }

    const wasEditing = Boolean(editingDomainId);
    const currentId = editingDomainId;

    saveDomainButton.disabled = true;
    saveDomainButton.textContent = wasEditing ? "Updating..." : "Saving...";

    try {
        if (wasEditing) {
            await updateDoc(doc(db, "domains", currentId), {
                ...domain,
                updatedAt: serverTimestamp(),
                updatedBy: user.uid
            });
        } else {
            await addDoc(collection(db, "domains"), {
                ...domain,
                createdBy: user.uid,
                createdAt: serverTimestamp()
            });
        }

        closeDomainModal();

    } catch (error) {
        console.error("Domain save error:", error);
        alert("Unable to save domain. Please check your Firestore rules and try again.");
    } finally {
        saveDomainButton.disabled = false;
        saveDomainButton.textContent = "Save Domain";
    }
});

$("domainSearch").addEventListener("input", renderDomains);
$("domainStatusFilter").addEventListener("change", renderDomains);

// ==========================================
// 4. HOSTING MANAGEMENT
// ==========================================

let allHosting = [];
let editingHostingId = null;
let unsubscribeHosting = null;

const hostingModal = $("hostingModal");
const hostingForm = $("hostingForm");
const saveHostingButton = $("saveHosting");

function listenToHosting() {
    unsubscribeHosting = onSnapshot(
        collection(db, "hosting_services"),
        snapshot => {
            allHosting = snapshot.docs.map(item => ({
                id: item.id,
                ...item.data()
            }));

            renderHosting();
            updateRenewalDashboard();
        },
        error => {
            console.error("Hosting error:", error);
            setMessage("Unable to load hosting records. Check Firestore permissions.", true);
        }
    );
}

function renderHosting() {
    const search = $("hostingSearch").value.trim().toLowerCase();
    const filter = $("hostingStatusFilter").value;

    const filtered = allHosting.filter(hosting => {
        const status = getServiceStatus(hosting.expiryDate);

        const matchesSearch =
            String(hosting.websiteName || "").toLowerCase().includes(search) ||
            String(hosting.clientName || "").toLowerCase().includes(search) ||
            String(hosting.provider || "").toLowerCase().includes(search) ||
            String(hosting.plan || "").toLowerCase().includes(search);

        const matchesFilter =
            filter === "All" || status === filter;

        return matchesSearch && matchesFilter;
    });

    filtered.sort((a, b) =>
        (a.expiryDate || "").localeCompare(b.expiryDate || "")
    );

    $("hostingCount").textContent =
        `Showing ${filtered.length} of ${allHosting.length} hosting records`;

    if (!filtered.length) {
        $("hostingTable").innerHTML = `
            <tr><td colspan="7" class="empty-state">
                No matching hosting records found.
            </td></tr>
        `;
        return;
    }

    $("hostingTable").innerHTML = filtered.map(hosting => `
        <tr>
            <td>
                <strong>${escapeHTML(hosting.websiteName)}</strong>
                <small>${escapeHTML(hosting.clientName)}</small>
            </td>
            <td>${escapeHTML(hosting.provider)}</td>
            <td>${escapeHTML(hosting.plan)}</td>
            <td>${formatMoney(hosting.cost)}</td>
            <td>${formatDate(hosting.expiryDate)}</td>
            <td>${statusHTML(hosting.paymentStatus || "Pending")}</td>
            <td>
                <div class="action-buttons">
                    <button class="action-button edit-button"
                        data-hosting-action="edit"
                        data-id="${escapeHTML(hosting.id)}">
                        Edit
                    </button>
                    <button class="action-button delete-button"
                        data-hosting-action="delete"
                        data-id="${escapeHTML(hosting.id)}">
                        Delete
                    </button>
                </div>
            </td>
        </tr>
    `).join("");
}

function openHostingModal() {
    hostingModal.classList.add("show");
}

function closeHostingModal() {
    hostingModal.classList.remove("show");
    hostingForm.reset();
    editingHostingId = null;

    $("hostingModalTitle").textContent = "Add Hosting";
    saveHostingButton.textContent = "Save Hosting";
    saveHostingButton.disabled = false;
}

$("addHostingButton").addEventListener("click", () => {
    closeHostingModal();
    openHostingModal();
});

$("closeHostingModal").addEventListener("click", closeHostingModal);
$("cancelHosting").addEventListener("click", closeHostingModal);

hostingModal.addEventListener("click", event => {
    if (event.target === hostingModal) closeHostingModal();
});

function editHosting(id) {
    const hosting = allHosting.find(item => item.id === id);
    if (!hosting) return;

    editingHostingId = id;

    $("hostingClient").value = hosting.clientName || "";
    $("hostingWebsite").value = hosting.websiteName || "";
    $("hostingWebsiteUrl").value = hosting.websiteUrl || "";
    $("hostingProvider").value = hosting.provider || "";
    $("hostingPlan").value = hosting.plan || "";
    $("hostingCost").value = hosting.cost ?? 0;
    $("hostingPurchaseDate").value = hosting.purchaseDate || "";
    $("hostingExpiryDate").value = hosting.expiryDate || "";
    $("hostingBillingCycle").value = hosting.billingCycle || "Yearly";
    $("hostingPaymentStatus").value = hosting.paymentStatus || "Paid";
    $("hostingNotes").value = hosting.notes || "";

    $("hostingModalTitle").textContent = "Edit Hosting";
    saveHostingButton.textContent = "Update Hosting";

    openHostingModal();
}

$("hostingTable").addEventListener("click", async event => {
    const button = event.target.closest("button[data-hosting-action]");
    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.hostingAction;

    if (action === "edit") {
        editHosting(id);
        return;
    }

    if (action === "delete") {
        if (!confirm("Delete this hosting record permanently?")) return;

        button.disabled = true;

        try {
            await deleteDoc(doc(db, "hosting_services", id));
        } catch (error) {
            console.error("Hosting delete error:", error);
            alert("Unable to delete hosting record. Please try again.");
            button.disabled = false;
        }
    }
});

hostingForm.addEventListener("submit", async event => {
    event.preventDefault();

    const user = auth.currentUser;
    if (!user) {
        alert("Please log in again.");
        return;
    }

    const cost = Number($("hostingCost").value);
    const purchaseDate = $("hostingPurchaseDate").value;
    const expiryDate = $("hostingExpiryDate").value;

    if (!Number.isFinite(cost) || cost < 0) {
        alert("Please enter a valid hosting cost.");
        return;
    }

    if (expiryDate < purchaseDate) {
        alert("Expiry date cannot be earlier than purchase date.");
        return;
    }

    const hosting = {
        clientName: $("hostingClient").value.trim(),
        websiteName: $("hostingWebsite").value.trim(),
        websiteUrl: $("hostingWebsiteUrl").value.trim(),
        provider: $("hostingProvider").value.trim(),
        plan: $("hostingPlan").value.trim(),
        cost,
        purchaseDate,
        expiryDate,
        billingCycle: $("hostingBillingCycle").value,
        paymentStatus: $("hostingPaymentStatus").value,
        notes: $("hostingNotes").value.trim()
    };

    if (
        !hosting.clientName ||
        !hosting.websiteName ||
        !hosting.provider ||
        !hosting.plan
    ) {
        alert("Please complete all required hosting fields.");
        return;
    }

    const wasEditing = Boolean(editingHostingId);
    const currentId = editingHostingId;

    saveHostingButton.disabled = true;
    saveHostingButton.textContent = wasEditing ? "Updating..." : "Saving...";

    try {
        if (wasEditing) {
            await updateDoc(doc(db, "hosting_services", currentId), {
                ...hosting,
                updatedAt: serverTimestamp(),
                updatedBy: user.uid
            });
        } else {
            await addDoc(collection(db, "hosting_services"), {
                ...hosting,
                createdBy: user.uid,
                createdAt: serverTimestamp()
            });
        }

        closeHostingModal();

    } catch (error) {
        console.error("Hosting save error:", error);
        alert("Unable to save hosting. Please check your Firestore rules and try again.");
    } finally {
        saveHostingButton.disabled = false;
        saveHostingButton.textContent = "Save Hosting";
    }
});

$("hostingSearch").addEventListener("input", renderHosting);
$("hostingStatusFilter").addEventListener("change", renderHosting);

// ==========================================
// 5. RENEWAL NOTIFICATIONS DASHBOARD
// ==========================================

function getAllServices() {
    const domains = allDomains.map(item => ({
        ...item,
        serviceName: item.domainName,
        type: "Domain",
        renewalCostValue: Number(item.renewalCost || 0)
    }));

    const hosting = allHosting.map(item => ({
        ...item,
        serviceName: item.websiteName,
        type: "Hosting",
        renewalCostValue: Number(item.cost || 0)
    }));

    return [...domains, ...hosting];
}

function updateRenewalDashboard() {
    const services = getAllServices();

    let upcoming = 0;
    let expired = 0;
    let pendingPayments = 0;
    let active = 0;

    services.forEach(service => {
        const days = getDaysLeft(service.expiryDate);

        if (days !== null && days >= 0 && days <= 30) {
            upcoming++;
        }

        if (days !== null && days < 0) {
            expired++;
        }

        if (service.paymentStatus !== "Paid") {
            pendingPayments++;
        }

        if (days !== null && days >= 0) {
            active++;
        }
    });

    $("upcomingRenewals").textContent = upcoming;
    $("expiredRenewals").textContent = expired;
    $("renewalPaymentsPending").textContent = pendingPayments;
    $("activeServices").textContent = active;

    renderRenewals();
}

function renderRenewals() {
    const search = $("renewalSearch").value.trim().toLowerCase();
    const typeFilter = $("renewalTypeFilter").value;

    const filtered = getAllServices().filter(service => {
        const days = getDaysLeft(service.expiryDate);

        // Show expired services and services approaching expiry.
        const needsAttention = days !== null && days <= 30;

        const matchesSearch =
            String(service.serviceName || "").toLowerCase().includes(search) ||
            String(service.clientName || "").toLowerCase().includes(search) ||
            String(service.provider || "").toLowerCase().includes(search);

        const matchesType =
            typeFilter === "All" || service.type === typeFilter;

        return needsAttention && matchesSearch && matchesType;
    });

    filtered.sort((a, b) =>
        (a.expiryDate || "").localeCompare(b.expiryDate || "")
    );

    $("renewalCount").textContent =
        `${filtered.length} services requiring attention`;

    if (!filtered.length) {
        $("renewalsTable").innerHTML = `
            <tr><td colspan="7" class="empty-state">
                No upcoming renewals or expired services found.
            </td></tr>
        `;
        return;
    }

    $("renewalsTable").innerHTML = filtered.map(service => {
        const days = getDaysLeft(service.expiryDate);

        let daysText = `${days} days`;
        if (days === 0) daysText = "Due today";
        if (days === 1) daysText = "1 day left";
        if (days < 0) daysText = `${Math.abs(days)} days overdue`;

        const status = getServiceStatus(service.expiryDate);

        return `
            <tr>
                <td><strong>${escapeHTML(service.serviceName)}</strong></td>
                <td>${escapeHTML(service.type)}</td>
                <td>${escapeHTML(service.clientName)}</td>
                <td>${formatMoney(service.renewalCostValue)}</td>
                <td>${formatDate(service.expiryDate)}</td>
                <td>${escapeHTML(daysText)}</td>
                <td>${statusHTML(status)}</td>
            </tr>
        `;
    }).join("");
}

$("renewalSearch").addEventListener("input", renderRenewals);
$("renewalTypeFilter").addEventListener("change", renderRenewals);

// ==========================================
// 6. AUTHENTICATION & STARTUP
// ==========================================

let hasStarted = false;

onAuthStateChanged(auth, user => {
    if (!user) {
        window.location.replace("index.html");
        return;
    }

    if (hasStarted) return;
    hasStarted = true;

    const email = user.email || "";

    const name =
        email === "tahakhokharwala5253@gmail.com" ? "Taha" :
        email === "kasimhuzefa521@gmail.com" ? "Huzefa" :
        "Team Member";

    $("userName").textContent = name;
    $("userEmail").textContent = email;
    $("userAvatar").textContent = name.charAt(0).toUpperCase();

    listenToProjects();
    listenToDomains();
    listenToHosting();

    setMessage("");
});

// ==========================================
// 7. LOGOUT
// ==========================================

$("logoutButton").addEventListener("click", async () => {
    if (unsubscribeProjects) unsubscribeProjects();
    if (unsubscribeDomains) unsubscribeDomains();
    if (unsubscribeHosting) unsubscribeHosting();

    try {
        await signOut(auth);
        window.location.replace("index.html");
    } catch (error) {
        console.error("Logout error:", error);
        alert("Unable to sign out. Please try again.");
    }
});

// ==========================================
// 8. MOBILE SIDEBAR
// ==========================================

const sidebar = $("sidebar");
const menuButton = $("menuButton");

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

document.querySelectorAll(".nav-link").forEach(link => {
    link.addEventListener("click", closeSidebar);
});

$("sidebarBackdrop").addEventListener("click", closeSidebar);

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeSidebar();

        projectModal.classList.remove("show");
        domainModal.classList.remove("show");
        hostingModal.classList.remove("show");
        detailsModal.classList.remove("show");
    }
});

// ==========================================
// 9. PROJECT PROGRESS SLIDER
// ==========================================

$("projectProgress").addEventListener("input", () => {
    $("progressValue").textContent =
        `${$("projectProgress").value}%`;
});

// ==========================================
// 10. PROJECT DETAILS MODAL
// ==========================================

$("closeDetailsModal").addEventListener("click", () => {
    detailsModal.classList.remove("show");
});

detailsModal.addEventListener("click", event => {
    if (event.target === detailsModal) {
        detailsModal.classList.remove("show");
    }
});
