/* =====================================================
   TASKFLOW — AWS COGNITO AUTHENTICATION
   Authentication: Amazon Cognito User Pool
   Assignments: API Gateway + Lambda + DynamoDB
   Other workspace data: Browser localStorage (temporary)
===================================================== */

import { Amplify } from "https://esm.sh/aws-amplify@6";
import {
  signUp,
  confirmSignUp,
  signIn,
  signOut,
  getCurrentUser,
  fetchUserAttributes,
  fetchAuthSession,
  resetPassword,
  confirmResetPassword,
  updateUserAttributes
} from "https://esm.sh/aws-amplify@6/auth";

Amplify.configure({
  Auth: {
    Cognito: {
      userPoolId: "ap-south-1_s1kWXKdOX",
      userPoolClientId: "6lcafg9tf48k7ct4e0o8s0dvnv",
      loginWith: { email: true }
    }
  }
});

const API_BASE_URL = "https://ace51cqqw4.execute-api.ap-south-1.amazonaws.com/prod";

async function getApiToken() {
  const session = await fetchAuthSession();
  const token = session.tokens?.idToken?.toString();
  if (!token) throw new Error("Your login session has expired. Please sign in again.");
  return token;
}

async function apiRequest(path, options = {}) {
  const token = await getApiToken();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(options.headers || {})
    }
  });

  const text = await response.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text || "The server returned an unreadable response." };
  }

  if (!response.ok) {
    throw new Error(data.message || `API request failed (${response.status}).`);
  }

  return data;
}

/* Supports DynamoDB's ItemId key and existing response formats. */
function normalizeAssignment(record) {
  return {
    ...record,
    id: record.ItemId || record.itemId || record.id,
    status: record.status || "pending"
  };
}

async function loadAssignmentsFromAPI() {
  const data = await apiRequest("/items", { method: "GET" });

  assignments = (Array.isArray(data.items) ? data.items : [])
    .filter(item => item.type === "assignment")
    .map(normalizeAssignment);
}

console.log("TaskFlow Cognito configured successfully.");

const $ = id => document.getElementById(id);

const STORAGE = {
  REMEMBER: "taskflow_remember",
  ASSIGNMENTS: "taskflow_assignments_",
  SUBJECTS: "taskflow_subjects_",
  SESSIONS: "taskflow_sessions_",
  CHECKLIST: "taskflow_checklist_"
};

let currentUser = null;
let pendingSignup = null;
let resetEmail = null;
let assignments = [];
let subjects = [];
let studySessions = [];
let checklist = [];
let editingId = null;
let calendarDate = new Date();
let selectedDate = dateKey(new Date());

const pageTitles = {
  overview: "Overview",
  assignments: "My assignments",
  calendar: "Calendar",
  planner: "Study planner",
  subjects: "Subjects",
  analytics: "Analytics",
  notifications: "Notifications",
  profile: "My profile"
};

/* ---------------- STORAGE ---------------- */

function readStorage(key, fallback = []) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch (error) {
    console.error("Storage read error:", error);
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    showToast("Unable to save data in this browser.", "error");
  }
}

function userKey(type) {
  return `${type}_${currentUser.email.toLowerCase()}`;
}

// Assignment records are stored in DynamoDB through API Gateway, not localStorage.
function saveAssignments() {
  // Compatibility placeholder; assignment CRUD uses apiRequest().
}

function saveSubjects() {
  if (currentUser) writeStorage(userKey(STORAGE.SUBJECTS), subjects);
}

function saveStudySessions() {
  if (currentUser) writeStorage(userKey(STORAGE.SESSIONS), studySessions);
}

function saveChecklist() {
  if (currentUser) writeStorage(userKey(STORAGE.CHECKLIST), checklist);
}

function loadUserData() {
  assignments = [];
  subjects = readStorage(userKey(STORAGE.SUBJECTS), []);
  studySessions = readStorage(userKey(STORAGE.SESSIONS), []);
  checklist = readStorage(userKey(STORAGE.CHECKLIST), []);

  assignments = Array.isArray(assignments) ? assignments : [];
  subjects = Array.isArray(subjects) ? subjects : [];
  studySessions = Array.isArray(studySessions) ? studySessions : [];
  checklist = Array.isArray(checklist) ? checklist : [];
}

/* ---------------- UTILITIES ---------------- */

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function dateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function today() {
  return dateKey(new Date());
}

function formatDate(value) {
  if (!value) return "No date";

  const [y, m, d] = value.split("-").map(Number);

  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

function makeId() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function getEffectiveStatus(item) {
  if (item.status === "completed") return "completed";
  if (item.deadline < today()) return "overdue";
  return item.status || "pending";
}

function statusLabel(status) {
  return {
    pending: "Pending",
    "in-progress": "In progress",
    completed: "Completed",
    overdue: "Overdue"
  }[status] || "Pending";
}

function showToast(message, type = "success") {
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  $("toastContainer").appendChild(toast);
  setTimeout(() => toast.remove(), 3200);
}

function showAuthMessage(message, type = "error") {
  const box = $("authMessage");
  box.textContent = message;
  box.className = `message-box ${type}`;
}

function clearAuthMessage() {
  $("authMessage").textContent = "";
  $("authMessage").className = "message-box";
}

/* ---------------- PUBLIC LANDING PAGE ---------------- */

function showLandingPage() {
  $("landingPage")?.classList.remove("hidden");
  $("authScreen")?.classList.add("hidden");
  $("appScreen")?.classList.add("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showAuthentication(viewId = "signupView") {
  $("landingPage")?.classList.add("hidden");
  $("appScreen")?.classList.add("hidden");
  $("authScreen")?.classList.remove("hidden");
  showAuthView(viewId);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll("[data-open-auth]").forEach(button => {
  button.addEventListener("click", () => {
    showAuthentication(button.dataset.openAuth || "signupView");
  });
});

document.querySelectorAll("[data-show-landing]").forEach(button => {
  button.addEventListener("click", showLandingPage);
});

function personalizeLoginHeading() {
  const heading = $("loginHeading");

  if (heading) {
    heading.textContent = currentUser?.name
      ? `Welcome back, ${currentUser.name.split(" ")[0]}`
      : "Sign in to TaskFlow";
  }
}

$("loginEmail")?.addEventListener("input", event => {
  personalizeLoginHeading(event.target.value);
});

/* ---------------- AUTH NAVIGATION ---------------- */

function showAuthView(viewId) {
  document.querySelectorAll(".auth-form").forEach(form => {
    form.classList.remove("active");
  });

  $(viewId)?.classList.add("active");
  clearAuthMessage();
}

document.querySelectorAll("[data-view]").forEach(button => {
  button.addEventListener("click", () => {
    $("landingPage")?.classList.add("hidden");
    $("authScreen")?.classList.remove("hidden");
    $("appScreen")?.classList.add("hidden");

    showAuthView(button.dataset.view);

    if (button.dataset.view === "loginView") {
      personalizeLoginHeading();
    }
  });
});

document.querySelectorAll(".password-toggle").forEach(button => {
  button.addEventListener("click", () => {
    const field = $(button.dataset.target);
    if (!field) return;

    const show = field.type === "password";
    field.type = show ? "text" : "password";
    button.textContent = show ? "Hide" : "Show";
  });
});

/* ---------------- COGNITO SIGNUP ---------------- */

$("signupView").addEventListener("submit", async event => {
  event.preventDefault();

  const name = $("signupName").value.trim();
  const email = $("signupEmail").value.trim().toLowerCase();
  const password = $("signupPassword").value;
  const confirmPassword = $("confirmPassword").value;

  if (name.length < 2) {
    return showAuthMessage("Please enter your full name.");
  }

  if (password.length < 8) {
    return showAuthMessage("Password must contain at least 8 characters.");
  }

  if (password !== confirmPassword) {
    return showAuthMessage("Passwords do not match.");
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return showAuthMessage("Enter a valid email address.");
  }

  try {
    const result = await signUp({
      username: email,
      password,
      options: {
        userAttributes: { email, name }
      }
    });

    pendingSignup = { name, email };

    if (result.nextStep.signUpStep === "CONFIRM_SIGN_UP") {
      $("verificationDescription").textContent =
        `A verification code has been sent to ${email}.`;

      showAuthView("verifyView");
      showAuthMessage("Verification code sent. Check your email.", "success");

    } else if (result.isSignUpComplete) {
      pendingSignup = null;
      $("loginEmail").value = email;

      showAuthView("loginView");
      showAuthMessage("Account created. Please sign in.", "success");

    } else {
      showAuthMessage(
        `Additional signup step required: ${result.nextStep.signUpStep}`
      );
    }

  } catch (error) {
    console.error("Cognito signup error:", error);

    const messages = {
      UsernameExistsException: "An account with this email already exists.",
      InvalidPasswordException: "Your password does not meet the password policy.",
      InvalidParameterException: "Please check the details and try again."
    };

    showAuthMessage(
      messages[error.name] || error.message || "Signup failed. Please try again."
    );
  }
});

/* ---------------- COGNITO EMAIL VERIFICATION ---------------- */

$("verifyView").addEventListener("submit", async event => {
  event.preventDefault();

  if (!pendingSignup) {
    return showAuthMessage("No pending signup found. Please sign up again.");
  }

  const code = $("verificationCode").value.trim();

  if (!code) {
    return showAuthMessage("Enter the verification code sent to your email.");
  }

  try {
    const email = pendingSignup.email;

    await confirmSignUp({
      username: email,
      confirmationCode: code
    });

    pendingSignup = null;

    $("signupView").reset();
    $("verifyView").reset();
    $("loginEmail").value = email;

    showAuthView("loginView");
    personalizeLoginHeading();

    showAuthMessage(
      "Email verified successfully. Please sign in.",
      "success"
    );

  } catch (error) {
    console.error("Cognito verification error:", error);

    showAuthMessage(
      error.message || "Verification failed. Check the code and try again."
    );
  }
});

/* ---------------- COGNITO LOGIN ---------------- */

$("loginView").addEventListener("submit", async event => {
  event.preventDefault();

  const email = $("loginEmail").value.trim().toLowerCase();
  const password = $("loginPassword").value;

  if (!email || !password) {
    return showAuthMessage("Enter your email and password.");
  }

  try {
    const result = await signIn({
      username: email,
      password
    });

    if (result.isSignedIn) {
      await loadAuthenticatedUser();

      if ($("rememberMe").checked) {
        localStorage.setItem(STORAGE.REMEMBER, email);
      } else {
        localStorage.removeItem(STORAGE.REMEMBER);
      }

      $("loginView").reset();
      await enterApplication();

    } else {
      const step = result.nextStep?.signInStep;

      showAuthMessage(
        `Cognito requires another sign-in step: ${step || "please contact support"}.`
      );
    }

  } catch (error) {
    console.error("Cognito login error:", error);

    const messages = {
      NotAuthorizedException: "Incorrect email or password.",
      UserNotFoundException: "No account found with this email.",
      UserNotConfirmedException: "Please verify your email before signing in."
    };

    showAuthMessage(
      messages[error.name] || error.message || "Login failed. Please try again."
    );
  }
});

/* ---------------- COGNITO FORGOT PASSWORD ---------------- */

$("forgotView").addEventListener("submit", async event => {
  event.preventDefault();

  const email = $("forgotEmail").value.trim().toLowerCase();

  if (!email) {
    return showAuthMessage("Enter your registered email address.");
  }

  try {
    const result = await resetPassword({ username: email });

    resetEmail = email;
    showAuthView("resetView");

    const delivery = result.nextStep?.codeDeliveryDetails;

    showAuthMessage(
      delivery?.destination
        ? `A reset code was sent to ${delivery.destination}.`
        : "Password reset code sent. Check your email.",
      "success"
    );

  } catch (error) {
    console.error("Cognito reset request error:", error);

    showAuthMessage(
      error.message || "Could not start password reset. Check the email and try again."
    );
  }
});
/* ---------------- COGNITO RESET PASSWORD ---------------- */

$("resetView").addEventListener("submit", async event => {
  event.preventDefault();

  const code = $("resetCode").value.trim();
  const password = $("newPassword").value;
  const confirm = $("newPasswordConfirm").value;

  if (!resetEmail) {
    return showAuthMessage("Restart the password recovery process.");
  }

  if (!code) {
    return showAuthMessage("Enter the reset code sent to your email.");
  }

  if (password.length < 8) {
    return showAuthMessage("Password must contain at least 8 characters.");
  }

  if (password !== confirm) {
    return showAuthMessage("Passwords do not match.");
  }

  try {
    const email = resetEmail;

    await confirmResetPassword({
      username: email,
      confirmationCode: code,
      newPassword: password
    });

    resetEmail = null;

    $("resetView").reset();
    $("loginEmail").value = email;

    showAuthView("loginView");
    personalizeLoginHeading();

    showAuthMessage(
      "Password updated successfully. Please sign in.",
      "success"
    );

  } catch (error) {
    console.error("Cognito password reset error:", error);

    showAuthMessage(
      error.message || "Password reset failed. Check the code and try again."
    );
  }
});

async function loadAuthenticatedUser() {
  const user = await getCurrentUser();
  const attributes = await fetchUserAttributes();

  currentUser = {
    username: user.username,
    userId: user.userId,
    email: attributes.email || "",
    name: attributes.name || attributes.email || "TaskFlow Student"
  };
}

/* ---------------- APPLICATION START ---------------- */

async function enterApplication() {
  $("landingPage")?.classList.add("hidden");
  $("authScreen").classList.add("hidden");
  $("appScreen").classList.remove("hidden");

  loadUserData();

  try {
    await loadAssignmentsFromAPI();

  } catch (error) {
    console.error("Could not load assignments from DynamoDB:", error);

    showToast(
      error.message || "Could not load assignments from AWS.",
      "error"
    );

    assignments = [];
  }

  updateUserInformation();
  updateCurrentDate();
  refreshAll();
  navigateTo("overview");
}

function updateUserInformation() {
  if (!currentUser) return;

  const name = currentUser.name;
  const initial = name.charAt(0).toUpperCase();

  $("welcomeName").textContent = name.split(" ")[0];
  $("sidebarName").textContent = name;
  $("sidebarEmail").textContent = currentUser.email;

  $("sidebarAvatar").textContent = initial;
  $("topAvatar").textContent = initial;
  $("profileAvatar").textContent = initial;

  $("profileDisplayName").textContent = name;
  $("profileDisplayEmail").textContent = currentUser.email;
  $("profileName").value = name;
  $("profileEmail").value = currentUser.email;
}

function updateCurrentDate() {
  $("currentDate").textContent = new Date().toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

/* ---------------- LOGOUT ---------------- */

async function logout() {
  if (!confirm("Are you sure you want to log out?")) return;

  try {
    await signOut();

  } catch (error) {
    console.error("Cognito logout error:", error);
  }

  currentUser = null;
  assignments = [];
  subjects = [];
  studySessions = [];
  checklist = [];

  $("appScreen").classList.add("hidden");
  $("authScreen").classList.add("hidden");
  $("loginView").reset();

  showLandingPage();
  showToast("You have been logged out.");
}

$("logoutBtn").addEventListener("click", logout);
$("profileLogoutBtn").addEventListener("click", logout);

/* ---------------- PAGE NAVIGATION ---------------- */

function navigateTo(page) {
  if (!pageTitles[page]) return;

  document.querySelectorAll(".app-page").forEach(section => {
    section.classList.remove("active");
  });

  document.querySelectorAll(".nav-link").forEach(button => {
    button.classList.toggle("active", button.dataset.page === page);
  });

  $(`${page}Page`)?.classList.add("active");
  $("breadcrumbTitle").textContent = pageTitles[page];

  if (page === "assignments") renderAssignments();
  if (page === "calendar") renderCalendar();
  if (page === "planner") renderPlanner();
  if (page === "subjects") renderSubjects();
  if (page === "analytics") renderAnalytics();
  if (page === "notifications") renderNotifications();
}

/* Page navigation buttons */

document.querySelectorAll("[data-page]").forEach(button => {
  button.addEventListener("click", () => {
    navigateTo(button.dataset.page);
  });
});

/* ---------------- ASSIGNMENT MODAL ---------------- */

function openModal(id = null) {
  editingId = id;
  $("assignmentForm").reset();

  if (id) {
    const item = assignments.find(assignment => assignment.id === id);
    if (!item) return;

    $("modalTitle").textContent = "Edit assignment";
    $("saveAssignmentBtn").textContent = "Save changes";

    $("assignmentTitle").value = item.title;
    $("assignmentSubject").value = item.subject;
    $("assignmentDeadline").value = item.deadline;
    $("assignmentPriority").value = item.priority;
    $("assignmentStatus").value = item.status || "pending";
    $("assignmentDescription").value = item.description || "";

  } else {
    $("modalTitle").textContent = "Create assignment";
    $("saveAssignmentBtn").textContent = "Create assignment";
    $("assignmentStatus").value = "pending";
    $("assignmentPriority").value = "Medium";
    $("assignmentDeadline").value = today();
  }

  updateSubjectOptions();

  $("assignmentModal").classList.add("show");
  $("assignmentTitle").focus();
}

function closeModal() {
  $("assignmentModal").classList.remove("show");
  $("assignmentForm").reset();
  editingId = null;
}

$("overviewAddBtn").addEventListener("click", () => openModal());
$("addAssignmentBtn").addEventListener("click", () => openModal());
$("firstAssignmentBtn").addEventListener("click", () => openModal());
$("calendarAddBtn").addEventListener("click", () => openModal());

$("closeModalBtn").addEventListener("click", closeModal);
$("cancelModalBtn").addEventListener("click", closeModal);

$("assignmentModal").addEventListener("click", event => {
  if (event.target === $("assignmentModal")) {
    closeModal();
  }
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeModal();
});

/* ---------------- CREATE / EDIT ASSIGNMENT ---------------- */

$("assignmentForm").addEventListener("submit", async event => {
  event.preventDefault();

  if (!currentUser) return;

  const title = $("assignmentTitle").value.trim();
  const subject = $("assignmentSubject").value.trim();
  const deadline = $("assignmentDeadline").value;
  const priority = $("assignmentPriority").value;
  const status = $("assignmentStatus").value;
  const description = $("assignmentDescription").value.trim();

  if (!title || !subject || !deadline) {
    return showToast("Please fill in all required fields.", "error");
  }

  if (!["Low", "Medium", "High"].includes(priority)) {
    return showToast("Choose a valid priority.", "error");
  }

  if (!["pending", "in-progress", "completed"].includes(status)) {
    return showToast("Choose a valid status.", "error");
  }

  const payload = {
    type: "assignment",
    title,
    subject,
    deadline,
    priority,
    status,
    description
  };

  try {
    if (editingId) {
      await apiRequest(`/items/${encodeURIComponent(editingId)}`, {
        method: "PUT",
        body: JSON.stringify(payload)
      });

      showToast("Assignment updated in DynamoDB.");

    } else {
      await apiRequest("/items", {
        method: "POST",
        body: JSON.stringify(payload)
      });

      if (!subjects.some(value =>
        value.toLowerCase() === subject.toLowerCase()
      )) {
        subjects.push(subject);
        saveSubjects();
      }

      showToast("Assignment saved to DynamoDB.");
    }

    await loadAssignmentsFromAPI();
    closeModal();
    refreshAll();

  } catch (error) {
    console.error("Assignment save error:", error);

    showToast(
      error.message || "Could not save assignment to AWS.",
      "error"
    );
  }
});

/* ---------------- ASSIGNMENT ACTIONS ---------------- */

async function changeAssignmentStatus(id, status) {
  const item = assignments.find(assignment => assignment.id === id);
  if (!item) return;

  const payload = {
    type: "assignment",
    title: item.title,
    subject: item.subject,
    deadline: item.deadline,
    priority: item.priority,
    status,
    description: item.description || ""
  };

  try {
    await apiRequest(`/items/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload)
    });

    await loadAssignmentsFromAPI();
    refreshAll();

    showToast("Assignment status updated in DynamoDB.");

  } catch (error) {
    console.error("Assignment status update error:", error);

    showToast(
      error.message || "Could not update assignment.",
      "error"
    );
  }
}

async function deleteAssignment(id) {
  if (!confirm("Delete this assignment permanently?")) return;

  try {
    await apiRequest(`/items/${encodeURIComponent(id)}`, {
      method: "DELETE"
    });

    await loadAssignmentsFromAPI();
    refreshAll();

    showToast("Assignment deleted from DynamoDB.");

  } catch (error) {
    console.error("Assignment delete error:", error);

    showToast(
      error.message || "Could not delete assignment.",
      "error"
    );
  }
}

function editAssignment(id) {
  openModal(id);
}

function assignmentMarkup(item) {
  const status = getEffectiveStatus(item);
  const id = escapeHTML(item.id);

  return `
    <div class="assignment-row">
      <div class="task-details">
        <strong>${escapeHTML(item.title)}</strong>
        <small>${escapeHTML(item.subject)}</small>
        ${item.description
          ? `<p>${escapeHTML(item.description)}</p>`
          : ""}
      </div>

      <span class="priority-badge priority-${escapeHTML(item.priority)}">
        ${escapeHTML(item.priority)}
      </span>

      <span class="deadline-text">
        ${formatDate(item.deadline)}
      </span>

      <span class="status-badge status-${status}">
        ${statusLabel(status)}
      </span>

      <div class="task-actions">
        <button class="action-btn" data-action="edit" data-id="${id}">
          Edit
        </button>

        ${item.status !== "completed"
          ? `<button class="action-btn" data-action="complete" data-id="${id}">Complete</button>`
          : `<button class="action-btn" data-action="reopen" data-id="${id}">Reopen</button>`}

        <button class="action-btn delete" data-action="delete" data-id="${id}">
          Delete
        </button>
      </div>
    </div>`;
}

document.addEventListener("click", event => {
  const button = event.target.closest("[data-action]");
  if (!button) return;

  const { action, id } = button.dataset;

  if (action === "edit") editAssignment(id);
  if (action === "delete") deleteAssignment(id);
  if (action === "complete") changeAssignmentStatus(id, "completed");
  if (action === "reopen") changeAssignmentStatus(id, "pending");
});

/* ---------------- FILTER / SORT ---------------- */

$("searchInput").addEventListener("input", renderAssignments);
$("filterSelect").addEventListener("change", renderAssignments);
$("sortSelect").addEventListener("change", renderAssignments);

function getFilteredAssignments() {
  const search = $("searchInput").value.trim().toLowerCase();
  const filter = $("filterSelect").value;
  const sort = $("sortSelect").value;

  let list = assignments.filter(item => {
    const matchesSearch =
      item.title.toLowerCase().includes(search) ||
      item.subject.toLowerCase().includes(search) ||
      (item.description || "").toLowerCase().includes(search);

    const status = getEffectiveStatus(item);
    const matchesFilter = filter === "all" || status === filter;

    return matchesSearch && matchesFilter;
  });

  if (sort === "newest") {
    list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  } else if (sort === "oldest") {
    list.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  } else if (sort === "priority") {
    const order = { High: 3, Medium: 2, Low: 1 };
    list.sort((a, b) => order[b.priority] - order[a.priority]);

  } else {
    list.sort((a, b) => a.deadline.localeCompare(b.deadline));
  }

  return list;
}

function renderAssignments() {
  const list = getFilteredAssignments();

  $("assignmentList").innerHTML = list.map(assignmentMarkup).join("");
  $("assignmentEmpty").style.display = list.length ? "none" : "block";
}

/* ---------------- DASHBOARD ---------------- */

function updateDashboard() {
  const total = assignments.length;

  const completed = assignments.filter(
    item => item.status === "completed"
  ).length;

  const overdue = assignments.filter(
    item => getEffectiveStatus(item) === "overdue"
  ).length;

  const pending = assignments.filter(
    item => item.status === "pending"
  ).length;

  const inProgress = assignments.filter(
    item => item.status === "in-progress"
  ).length;

  $("totalCount").textContent = total;
  $("pendingCount").textContent = pending + inProgress;
  $("completedCount").textContent = completed;
  $("overdueCount").textContent = overdue;
  $("sidebarPending").textContent = pending + inProgress;

  const percentage = total
    ? Math.round(completed / total * 100)
    : 0;

  $("progressPercentage").textContent = `${percentage}%`;
  $("progressFill").style.width = `${percentage}%`;
  $("progressNumbers").textContent = `${completed} of ${total} completed`;

  $("progressText").textContent = total === 0
    ? "Start by creating your first assignment."
    : percentage === 100
      ? "Excellent! All assignments completed."
      : "Keep going. Every completed task moves you forward.";

  const recent = [...assignments]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 5);

  $("recentAssignments").innerHTML = recent.map(item => `
    <div class="simple-row">
      <div>
        <strong>${escapeHTML(item.title)}</strong>
        <small>${escapeHTML(item.subject)} · ${formatDate(item.deadline)}</small>
      </div>
      <span class="status-badge status-${getEffectiveStatus(item)}">
        ${statusLabel(getEffectiveStatus(item))}
      </span>
    </div>
  `).join("");

  $("recentEmpty").style.display = recent.length ? "none" : "block";

  const upcoming = assignments
    .filter(item => item.status !== "completed" && item.deadline >= today())
    .sort((a, b) => a.deadline.localeCompare(b.deadline))
    .slice(0, 5);

  $("upcomingDeadlines").innerHTML = upcoming.length
    ? upcoming.map(item => `
      <div class="simple-row">
        <div>
          <strong>${escapeHTML(item.title)}</strong>
          <small>${escapeHTML(item.subject)}</small>
        </div>
        <span class="deadline-text">${formatDate(item.deadline)}</span>
      </div>
    `).join("")
    : `<p class="muted-message">No upcoming deadlines.</p>`;
}

/* ---------------- CALENDAR ---------------- */

function renderCalendar() {
  const year = calendarDate.getFullYear();
  const month = calendarDate.getMonth();

  $("calendarMonth").textContent = calendarDate.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric"
  });

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const previousMonthDays = new Date(year, month, 0).getDate();

  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  let html = weekdays
    .map(day => `<div class="calendar-day-label">${day}</div>`)
    .join("");

  for (let cell = 0; cell < 42; cell++) {
    let day;
    let date;
    let muted = false;

    if (cell < firstDay) {
      day = previousMonthDays - firstDay + cell + 1;
      date = dateKey(new Date(year, month - 1, day));
      muted = true;

    } else if (cell >= firstDay + daysInMonth) {
      day = cell - firstDay - daysInMonth + 1;
      date = dateKey(new Date(year, month + 1, day));
      muted = true;

    } else {
      day = cell - firstDay + 1;
      date = dateKey(new Date(year, month, day));
    }

    const tasks = assignments.filter(item => item.deadline === date);

    const classes = [
      "calendar-day",
      muted ? "muted" : "",
      date === today() ? "today" : "",
      date === selectedDate ? "selected" : ""
    ].join(" ");

    html += `<button type="button" class="${classes}" data-calendar-date="${date}">
      <span class="day-number">${day}</span>
      ${tasks.slice(0, 2).map(item => {
        const status = item.status === "completed"
          ? "completed"
          : item.status === "in-progress" ? "progress" : "";

        return `<span class="calendar-task-dot ${status}">${escapeHTML(item.title)}</span>`;
      }).join("")}
      ${tasks.length > 2
        ? `<span class="calendar-task-dot">+${tasks.length - 2} more</span>`
        : ""}
    </button>`;
  }

  $("calendarGrid").innerHTML = html;
  renderSelectedDate();
}

function renderSelectedDate() {
  $("selectedDateTitle").textContent = formatDate(selectedDate);

  const tasks = assignments.filter(item => item.deadline === selectedDate);

  $("selectedDateTasks").innerHTML = tasks.length
    ? tasks.map(item => `
      <div class="simple-row">
        <div>
          <strong>${escapeHTML(item.title)}</strong>
          <small>${escapeHTML(item.subject)}</small>
        </div>
        <span class="status-badge status-${getEffectiveStatus(item)}">
          ${statusLabel(getEffectiveStatus(item))}
        </span>
      </div>
    `).join("")
    : `<p class="muted-message">No assignments due on this date.</p>`;
}

$("calendarGrid").addEventListener("click", event => {
  const day = event.target.closest("[data-calendar-date]");
  if (!day) return;

  selectedDate = day.dataset.calendarDate;
  renderCalendar();
});

$("prevMonth").addEventListener("click", () => {
  calendarDate.setMonth(calendarDate.getMonth() - 1);
  renderCalendar();
});

$("nextMonth").addEventListener("click", () => {
  calendarDate.setMonth(calendarDate.getMonth() + 1);
  renderCalendar();
});

$("todayMonth").addEventListener("click", () => {
  calendarDate = new Date();
  selectedDate = today();
  renderCalendar();
});

/* ---------------- STUDY PLANNER ---------------- */

$("plannerForm").addEventListener("submit", event => {
  event.preventDefault();

  const title = $("studyTitle").value.trim();
  const date = $("studyDate").value;
  const duration = Number($("studyDuration").value);

  if (!title || !date || duration < 5 || duration > 600) {
    return showToast("Please enter valid study session details.", "error");
  }

  studySessions.push({
    id: makeId(),
    title,
    date,
    duration,
    completed: false,
    createdAt: new Date().toISOString()
  });

  saveStudySessions();
  $("plannerForm").reset();
  $("studyDuration").value = 60;

  renderPlanner();
  showToast("Study session added.");
});

function renderPlanner() {
  const sessions = [...studySessions]
    .sort((a, b) => a.date.localeCompare(b.date));

  $("studySessions").innerHTML = sessions.length
    ? sessions.map(session => `
      <div class="session-row">
        <div>
          <strong>${escapeHTML(session.title)}</strong>
          <small>${formatDate(session.date)} · ${session.duration} minutes</small>
        </div>
        <div class="row-actions">
          <button class="action-btn" data-session-action="toggle" data-id="${escapeHTML(session.id)}">
            ${session.completed ? "Undo" : "Complete"}
          </button>
          <button class="action-btn delete" data-session-action="delete" data-id="${escapeHTML(session.id)}">
            Delete
          </button>
        </div>
      </div>
    `).join("")
    : `<p class="muted-message">No study sessions planned yet.</p>`;

  $("dailyChecklist").innerHTML = checklist.length
    ? checklist.map(item => `
      <label class="checklist-item ${item.done ? "done" : ""}">
        <input type="checkbox" data-check-id="${escapeHTML(item.id)}" ${item.done ? "checked" : ""}>
        <span>${escapeHTML(item.text)}</span>
        <button type="button" class="action-btn delete" data-check-delete="${escapeHTML(item.id)}">
          Remove
        </button>
      </label>
    `).join("")
    : `<p class="muted-message">Your checklist is empty.</p>`;
}
$("studySessions").addEventListener("click", event => {
  const button = event.target.closest("[data-session-action]");
  if (!button) return;

  const session = studySessions.find(item => item.id === button.dataset.id);
  if (!session) return;

  if (button.dataset.sessionAction === "toggle") {
    session.completed = !session.completed;

  } else {
    if (!confirm("Delete this study session?")) return;

    studySessions = studySessions.filter(item => item.id !== session.id);
  }

  saveStudySessions();
  renderPlanner();
  updateDashboard();
});

$("checklistForm").addEventListener("submit", event => {
  event.preventDefault();

  const text = $("checklistText").value.trim();
  if (!text) return;

  checklist.unshift({
    id: makeId(),
    text,
    done: false
  });

  saveChecklist();
  $("checklistForm").reset();
  renderPlanner();
});

$("dailyChecklist").addEventListener("change", event => {
  const id = event.target.dataset.checkId;
  if (!id) return;

  const item = checklist.find(entry => entry.id === id);
  if (item) item.done = event.target.checked;

  saveChecklist();
  renderPlanner();
});

$("dailyChecklist").addEventListener("click", event => {
  const button = event.target.closest("[data-check-delete]");
  if (!button) return;

  checklist = checklist.filter(
    item => item.id !== button.dataset.checkDelete
  );

  saveChecklist();
  renderPlanner();
});

/* ---------------- SUBJECTS ---------------- */

$("subjectForm").addEventListener("submit", event => {
  event.preventDefault();

  const name = $("subjectName").value.trim();
  if (!name) return;

  if (subjects.some(item => item.toLowerCase() === name.toLowerCase())) {
    return showToast("This subject already exists.", "error");
  }

  subjects.push(name);

  saveSubjects();
  $("subjectForm").reset();

  renderSubjects();
  updateSubjectOptions();

  showToast("Subject added.");
});

function renderSubjects() {
  $("subjectList").innerHTML = subjects.length
    ? subjects.map(subject => {
      const count = assignments.filter(item =>
        item.subject.toLowerCase() === subject.toLowerCase()
      ).length;

      return `<div class="subject-card">
        <strong>${escapeHTML(subject)}</strong>
        <p>${count} assignment${count === 1 ? "" : "s"}</p>
        <button class="action-btn delete" data-subject-delete="${escapeHTML(subject)}">
          Remove subject
        </button>
      </div>`;
    }).join("")
    : `<p class="muted-message">No subjects added yet. Add one above or create an assignment.</p>`;
}

$("subjectList").addEventListener("click", event => {
  const button = event.target.closest("[data-subject-delete]");
  if (!button) return;

  const subject = button.dataset.subjectDelete;

  if (assignments.some(item =>
    item.subject.toLowerCase() === subject.toLowerCase()
  )) {
    return showToast(
      "This subject is used by an assignment. Update that assignment first.",
      "error"
    );
  }

  subjects = subjects.filter(item => item !== subject);

  saveSubjects();
  renderSubjects();
  updateSubjectOptions();

  showToast("Subject removed.");
});

function updateSubjectOptions() {
  $("subjectOptions").innerHTML = subjects
    .map(subject => `<option value="${escapeHTML(subject)}"></option>`)
    .join("");
}

/* ---------------- ANALYTICS ---------------- */

function renderAnalytics() {
  const total = assignments.length;

  const completed = assignments.filter(
    item => item.status === "completed"
  ).length;

  const pending = assignments.filter(
    item => item.status === "pending"
  ).length;

  const progress = assignments.filter(
    item => item.status === "in-progress"
  ).length;

  const overdue = assignments.filter(
    item => getEffectiveStatus(item) === "overdue"
  ).length;

  const completedSessions = studySessions.filter(
    item => item.completed
  );

  const minutes = completedSessions.reduce(
    (sum, item) => sum + Number(item.duration),
    0
  );

  $("analyticsRate").textContent =
    `${total ? Math.round(completed / total * 100) : 0}%`;

  $("analyticsSubjects").textContent = subjects.length;
  $("analyticsSessions").textContent = completedSessions.length;
  $("analyticsMinutes").textContent = minutes;

  const rows = [
    { label: "Completed", count: completed, color: "green" },
    { label: "In progress", count: progress, color: "purple" },
    { label: "Pending", count: pending, color: "orange" },
    { label: "Overdue", count: overdue, color: "" }
  ];

  $("analyticsBars").innerHTML = rows.map(row => {
    const width = total ? row.count / total * 100 : 0;

    return `<div class="bar-row">
      <span>${row.label}</span>
      <div class="bar-track">
        <div class="bar-fill ${row.color}" style="width:${width}%"></div>
      </div>
      <strong>${row.count}</strong>
    </div>`;
  }).join("");
}

/* ---------------- NOTIFICATIONS ---------------- */

function getNotifications() {
  const notifications = [];

  assignments.forEach(item => {
    if (item.status === "completed") return;

    const difference = Math.round(
      (
        new Date(`${item.deadline}T00:00:00`) -
        new Date(`${today()}T00:00:00`)
      ) / 86400000
    );

    if (difference < 0) {
      notifications.push({
        title: `Overdue: ${item.title}`,
        message: `This assignment was due on ${formatDate(item.deadline)}.`,
        type: "overdue",
        date: item.deadline
      });

    } else if (difference === 0) {
      notifications.push({
        title: `Due today: ${item.title}`,
        message: "Remember to finish this assignment today.",
        type: "today",
        date: item.deadline
      });

    } else if (difference <= 3) {
      notifications.push({
        title: `Upcoming deadline: ${item.title}`,
        message: `Due in ${difference} day${difference === 1 ? "" : "s"}.`,
        type: "upcoming",
        date: item.deadline
      });
    }
  });

  return notifications.sort((a, b) => a.date.localeCompare(b.date));
}

function renderNotifications() {
  const notifications = getNotifications();

  $("notificationCount").textContent = notifications.length;

  $("notificationList").innerHTML = notifications.map(item => `
    <div class="notification-row">
      <div>
        <strong>${escapeHTML(item.title)}</strong>
        <small>${escapeHTML(item.message)}</small>
      </div>
      <span class="status-badge status-${item.type === "overdue" ? "overdue" : "pending"}">
        ${formatDate(item.date)}
      </span>
    </div>
  `).join("");

  $("notificationEmpty").style.display =
    notifications.length ? "none" : "block";
}

$("clearNotifications").addEventListener("click", () => {
  showToast("Notifications are generated from your assignment deadlines.");
  renderNotifications();
});

/* ---------------- PROFILE ---------------- */

$("profileForm").addEventListener("submit", async event => {
  event.preventDefault();

  const name = $("profileName").value.trim();

  if (name.length < 2) {
    return showToast("Enter a valid name.", "error");
  }

  try {
    await updateUserAttributes({
      userAttributes: { name }
    });

    currentUser.name = name;
    updateUserInformation();

    showToast("Profile updated successfully.");

  } catch (error) {
    console.error("Profile update error:", error);

    showToast(
      error.message || "Could not update your profile.",
      "error"
    );
  }
});

/* ---------------- REFRESH EVERYTHING ---------------- */

function refreshAll() {
  updateDashboard();
  renderAssignments();
  renderCalendar();
  renderPlanner();
  renderSubjects();
  renderAnalytics();
  renderNotifications();
  updateSubjectOptions();
}

/* ---------------- COGNITO SESSION RESTORE ---------------- */

async function restoreSession() {
  try {
    await loadAuthenticatedUser();
    await enterApplication();
    return;

  } catch (error) {
    // No active Cognito session: show the public landing page.
  }

  const rememberedEmail = localStorage.getItem(STORAGE.REMEMBER) || "";

  if (rememberedEmail) {
    $("loginEmail").value = rememberedEmail;
  }

  showLandingPage();
}

/* ---------------- INITIAL SETUP ---------------- */

$("studyDate").value = today();
$("assignmentDeadline").min = "";

restoreSession().catch(error => {
  console.error("Session restore error:", error);
  showLandingPage();
});