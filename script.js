/* ============================================================
   STATE
   ============================================================ */

let tasks = JSON.parse(localStorage.getItem("tasks")) || [];
let history = JSON.parse(localStorage.getItem("history")) || [];

let currentStatusFilter = "all";
let currentCategoryFilter = "all";
let currentSearch = "";
let pendingDeleteId = null;
let draggedTaskId = null;

let statusChart, priorityChart, categoryChart, weeklyChart;

/* ============================================================
   INIT
   ============================================================ */

document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    bindEvents();
    renderTasks();
    checkDueDateAlerts();
    initCloudStatus();
    registerServiceWorker();
});

function registerServiceWorker(){
    if("serviceWorker" in navigator){
        navigator.serviceWorker.register("./sw.js").catch(()=>{
            // Silently ignore - service workers require the page to be
            // served over https or localhost, not opened as a local file.
        });
    }
}

function bindEvents(){
    document.getElementById("addTaskBtn").addEventListener("click", addTask);
    document.getElementById("themeToggle").addEventListener("click", toggleTheme);
    document.getElementById("searchInput").addEventListener("keyup", e => {
        currentSearch = e.target.value.toLowerCase();
        renderTasks();
    });
    document.getElementById("categoryFilter").addEventListener("change", e => {
        currentCategoryFilter = e.target.value;
        renderTasks();
    });

    document.querySelectorAll(".filter-btn").forEach(btn=>{
        btn.addEventListener("click", ()=>{
            document.querySelectorAll(".filter-btn").forEach(b=>b.classList.remove("active"));
            btn.classList.add("active");
            currentStatusFilter = btn.dataset.filterValue;
            renderTasks();
        });
    });

    document.getElementById("confirmCancelBtn").addEventListener("click", closeConfirmModal);
    document.getElementById("confirmDeleteBtn").addEventListener("click", confirmDelete);

    document.getElementById("weeklyReportBtn").addEventListener("click", toggleWeeklyReport);

    document.getElementById("exportCsvBtn").addEventListener("click", exportCSV);
    document.getElementById("exportPdfBtn").addEventListener("click", exportPDF);
    document.getElementById("importFile").addEventListener("change", importTasks);

    document.getElementById("cloudSignInBtn").addEventListener("click", cloudSignIn);
    document.getElementById("cloudSyncBtn").addEventListener("click", cloudSync);

    bindPomodoroEvents();
}

/* ============================================================
   THEME
   ============================================================ */

function initTheme(){
    const saved = localStorage.getItem("theme") || "dark";
    document.documentElement.setAttribute("data-theme", saved);
    document.getElementById("themeToggle").textContent = saved === "dark" ? "🌙" : "☀️";
}

function toggleTheme(){
    const current = document.documentElement.getAttribute("data-theme") || "dark";
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("theme", next);
    document.getElementById("themeToggle").textContent = next === "dark" ? "🌙" : "☀️";
}

/* ============================================================
   TASK CRUD
   ============================================================ */

function addTask(){
    const titleEl = document.getElementById("taskInput");
    const title = titleEl.value.trim();
    const description = document.getElementById("taskDescription").value.trim();
    const category = document.getElementById("category").value;
    const priority = document.getElementById("priority").value;
    const status = document.getElementById("status").value;
    const dueDate = document.getElementById("dueDate").value;

    if(title === ""){
        showToast("Task title can't be empty", "error");
        return;
    }

    tasks.push({
        id: Date.now(),
        title,
        description,
        category,
        priority,
        status,
        completed: status === "Completed",
        dueDate,
        createdAt: new Date().toISOString()
    });

    history.push(`Added: ${title}`);

    saveData();
    renderTasks();
    showToast("Task added", "success");

    titleEl.value = "";
    document.getElementById("taskDescription").value = "";
    document.getElementById("dueDate").value = "";
}

function renderTasks(){
    const taskList = document.getElementById("taskList");
    taskList.innerHTML = "";

    const visible = tasks.filter(task=>{
        const matchesStatus = currentStatusFilter === "all" || task.status === currentStatusFilter;
        const matchesCategory = currentCategoryFilter === "all" || task.category === currentCategoryFilter;
        const haystack = `${task.title} ${task.description} ${task.category}`.toLowerCase();
        const matchesSearch = haystack.includes(currentSearch);
        return matchesStatus && matchesCategory && matchesSearch;
    });

    if(visible.length === 0){
        taskList.innerHTML = `<p class="meta" style="padding:20px;text-align:center;">No tasks match your filters.</p>`;
    }

    visible.forEach(task=>{
        const overdue = isOverdue(task);

        const el = document.createElement("div");
        el.className = `task priority-${task.priority} ${task.status === "Completed" ? "completed" : ""} ${overdue ? "overdue" : ""}`;
        el.draggable = true;
        el.dataset.id = task.id;

        el.innerHTML = `
            <div class="task-top">
                <h3>${escapeHtml(task.title)}</h3>
                <div>
                    <span class="badge badge-category">${task.category}</span>
                    <span class="badge badge-priority-${task.priority}">${task.priority}</span>
                    <span class="badge badge-status">${task.status}</span>
                    ${overdue ? `<span class="badge badge-overdue">Overdue</span>` : ""}
                </div>
            </div>
            <p class="desc">${escapeHtml(task.description)}</p>
            <p class="meta">Due: ${task.dueDate || "Not set"}</p>

            <div class="task-buttons">
                <button class="status-cycle">Next Status</button>
                <button class="edit">Edit</button>
                <button class="delete">Delete</button>
            </div>
        `;

        el.querySelector(".status-cycle").addEventListener("click", ()=>cycleStatus(task.id));
        el.querySelector(".edit").addEventListener("click", ()=>editTask(task.id));
        el.querySelector(".delete").addEventListener("click", ()=>openConfirmModal(task.id));

        el.addEventListener("dragstart", ()=>{
            draggedTaskId = task.id;
            el.classList.add("dragging");
        });
        el.addEventListener("dragend", ()=> el.classList.remove("dragging"));
        el.addEventListener("dragover", e => e.preventDefault());
        el.addEventListener("drop", ()=> handleDrop(task.id));

        taskList.appendChild(el);
    });

    updateStats();
    renderCharts();
}

function cycleStatus(id){
    const order = ["Pending","In Progress","Completed"];
    tasks = tasks.map(task=>{
        if(task.id === id){
            const nextIndex = (order.indexOf(task.status) + 1) % order.length;
            task.status = order[nextIndex];
            task.completed = task.status === "Completed";
            if(task.status === "Completed"){
                history.push(`Completed: ${task.title}`);
                showToast(`"${task.title}" marked complete`, "success");
            }
        }
        return task;
    });
    saveData();
    renderTasks();
}

function openConfirmModal(id){
    pendingDeleteId = id;
    const task = tasks.find(t=>t.id === id);
    document.getElementById("confirmModalText").textContent =
        `"${task.title}" will be permanently deleted.`;
    document.getElementById("confirmModal").classList.remove("hidden");
}

function closeConfirmModal(){
    pendingDeleteId = null;
    document.getElementById("confirmModal").classList.add("hidden");
}

function confirmDelete(){
    if(pendingDeleteId === null) return;
    const task = tasks.find(t=>t.id === pendingDeleteId);
    history.push(`Deleted: ${task.title}`);
    tasks = tasks.filter(t=>t.id !== pendingDeleteId);
    saveData();
    renderTasks();
    showToast("Task deleted", "info");
    closeConfirmModal();
}

function editTask(id){
    const task = tasks.find(t=>t.id === id);
    const newTitle = prompt("Edit task title", task.title);
    if(newTitle === null) return;
    if(newTitle.trim() === ""){
        showToast("Title can't be empty", "error");
        return;
    }
    task.title = newTitle.trim();
    saveData();
    renderTasks();
    showToast("Task updated", "success");
}

function handleDrop(targetId){
    if(draggedTaskId === null || draggedTaskId === targetId) return;
    const fromIndex = tasks.findIndex(t=>t.id === draggedTaskId);
    const toIndex = tasks.findIndex(t=>t.id === targetId);
    const [moved] = tasks.splice(fromIndex,1);
    tasks.splice(toIndex,0,moved);
    draggedTaskId = null;
    saveData();
    renderTasks();
}

/* ============================================================
   DUE DATE ALERTS
   ============================================================ */

function isOverdue(task){
    if(!task.dueDate || task.status === "Completed") return false;
    const today = new Date(); today.setHours(0,0,0,0);
    return new Date(task.dueDate) < today;
}

function isDueSoon(task){
    if(!task.dueDate || task.status === "Completed") return false;
    const today = new Date(); today.setHours(0,0,0,0);
    const due = new Date(task.dueDate);
    const diffDays = (due - today) / (1000*60*60*24);
    return diffDays >= 0 && diffDays <= 1;
}

function checkDueDateAlerts(){
    const overdue = tasks.filter(isOverdue);
    const dueSoon = tasks.filter(isDueSoon);

    if(overdue.length > 0){
        showToast(`${overdue.length} task(s) overdue`, "error");
    }
    if(dueSoon.length > 0){
        showToast(`${dueSoon.length} task(s) due today/tomorrow`, "info");
    }
}

/* ============================================================
   STATS + PRODUCTIVITY SCORE
   ============================================================ */

function updateStats(){
    const total = tasks.length;
    const completed = tasks.filter(t=>t.status === "Completed").length;
    const pending = tasks.filter(t=>t.status !== "Completed").length;
    const overdue = tasks.filter(isOverdue).length;

    document.getElementById("totalTasks").innerText = total;
    document.getElementById("completedTasks").innerText = completed;
    document.getElementById("pendingTasks").innerText = pending;
    document.getElementById("overdueTasks").innerText = overdue;

    const progress = total ? (completed/total)*100 : 0;
    document.getElementById("progressBar").style.width = progress + "%";

    document.getElementById("productivityScore").innerText = Math.round(getProductivityScore()) + "%";

    renderHistory();
}

function getProductivityScore(){
    if(tasks.length === 0) return 0;
    const weight = { High:3, Medium:2, Low:1 };
    let earned = 0, possible = 0;

    tasks.forEach(task=>{
        const w = weight[task.priority] || 1;
        possible += w;
        if(task.status === "Completed"){
            earned += isOverdue(task) ? w * 0.5 : w;
        }
    });

    return possible ? (earned/possible)*100 : 0;
}

function renderHistory(){
    const historyList = document.getElementById("historyList");
    historyList.innerHTML = history
        .slice()
        .reverse()
        .slice(0,50)
        .map(item=>`<p>${escapeHtml(item)}</p>`)
        .join("");
}

/* ============================================================
   TOASTS
   ============================================================ */

function showToast(message, type = "info"){
    const container = document.getElementById("toastContainer");
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(()=>{
        toast.classList.add("toast-out");
        setTimeout(()=>toast.remove(), 300);
    }, 3000);
}

/* ============================================================
   UTIL
   ============================================================ */

function escapeHtml(str){
    const div = document.createElement("div");
    div.textContent = str || "";
    return div.innerHTML;
}

function saveData(){
    localStorage.setItem("tasks", JSON.stringify(tasks));
    localStorage.setItem("history", JSON.stringify(history));
}

/* ============================================================
   ANALYTICS DASHBOARD (Chart.js)
   ============================================================ */

function renderCharts(){
    if(typeof Chart === "undefined") return;

    renderStatusChart();
    renderPriorityChart();
    renderCategoryChart();
    renderWeeklyChart();
}

function chartTextColor(){
    return getComputedStyle(document.documentElement).getPropertyValue("--text").trim() || "#f1f5f9";
}

function renderStatusChart(){
    const ctx = document.getElementById("statusChart");
    const counts = { Pending:0, "In Progress":0, Completed:0 };
    tasks.forEach(t => counts[t.status] = (counts[t.status]||0) + 1);

    if(statusChart) statusChart.destroy();
    statusChart = new Chart(ctx, {
        type: "doughnut",
        data: {
            labels: Object.keys(counts),
            datasets: [{
                data: Object.values(counts),
                backgroundColor: ["#f59e0b","#38bdf8","#22c55e"]
            }]
        },
        options: {
            plugins: { legend: { labels: { color: chartTextColor() } } }
        }
    });
}

function renderPriorityChart(){
    const ctx = document.getElementById("priorityChart");
    const counts = { High:0, Medium:0, Low:0 };
    tasks.forEach(t => counts[t.priority] = (counts[t.priority]||0) + 1);

    if(priorityChart) priorityChart.destroy();
    priorityChart = new Chart(ctx, {
        type: "bar",
        data: {
            labels: Object.keys(counts),
            datasets: [{
                label: "Tasks",
                data: Object.values(counts),
                backgroundColor: ["#ef4444","#f59e0b","#22c55e"]
            }]
        },
        options: {
            scales: {
                x: { ticks: { color: chartTextColor() } },
                y: { ticks: { color: chartTextColor() }, beginAtZero:true }
            },
            plugins: { legend: { display:false } }
        }
    });
}

function renderCategoryChart(){
    const ctx = document.getElementById("categoryChart");
    const counts = {};
    tasks.forEach(t => counts[t.category] = (counts[t.category]||0) + 1);

    if(categoryChart) categoryChart.destroy();
    categoryChart = new Chart(ctx, {
        type: "pie",
        data: {
            labels: Object.keys(counts),
            datasets: [{
                data: Object.values(counts),
                backgroundColor: ["#38bdf8","#f59e0b","#22c55e","#a855f7","#ef4444","#14b8a6"]
            }]
        },
        options: {
            plugins: { legend: { labels: { color: chartTextColor() } } }
        }
    });
}

function renderWeeklyChart(){
    const ctx = document.getElementById("weeklyChart");
    const days = [];
    const counts = [];

    for(let i = 6; i >= 0; i--){
        const d = new Date();
        d.setDate(d.getDate() - i);
        d.setHours(0,0,0,0);
        days.push(d.toLocaleDateString(undefined, { weekday: "short" }));

        const dayCount = tasks.filter(t=>{
            if(t.status !== "Completed" || !t.createdAt) return false;
            const created = new Date(t.createdAt);
            return created.toDateString() === d.toDateString();
        }).length;
        counts.push(dayCount);
    }

    if(weeklyChart) weeklyChart.destroy();
    weeklyChart = new Chart(ctx, {
        type: "line",
        data: {
            labels: days,
            datasets: [{
                label: "Completed",
                data: counts,
                borderColor: "#38bdf8",
                backgroundColor: "rgba(56,189,248,0.2)",
                tension: 0.3,
                fill: true
            }]
        },
        options: {
            scales: {
                x: { ticks: { color: chartTextColor() } },
                y: { ticks: { color: chartTextColor() }, beginAtZero:true }
            },
            plugins: { legend: { display:false } }
        }
    });
}

/* ============================================================
   WEEKLY REPORT
   ============================================================ */

function toggleWeeklyReport(){
    const box = document.getElementById("weeklyReport");
    if(box.classList.contains("visible")){
        box.classList.remove("visible");
        return;
    }
    box.textContent = buildWeeklyReport();
    box.classList.add("visible");
}

function buildWeeklyReport(){
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);

    const recentTasks = tasks.filter(t => new Date(t.createdAt) >= weekAgo);
    const completed = recentTasks.filter(t => t.status === "Completed");
    const overdue = tasks.filter(isOverdue);
    const byCategory = {};
    completed.forEach(t => byCategory[t.category] = (byCategory[t.category]||0) + 1);

    const categoryLines = Object.entries(byCategory)
        .map(([cat,count]) => `  - ${cat}: ${count}`)
        .join("\n") || "  - No completed tasks this week";

    return [
        `Weekly Report - ${new Date().toLocaleDateString()}`,
        `----------------------------------------`,
        `New tasks created: ${recentTasks.length}`,
        `Tasks completed: ${completed.length}`,
        `Currently overdue: ${overdue.length}`,
        `Productivity score: ${Math.round(getProductivityScore())}%`,
        ``,
        `Completed by category:`,
        categoryLines
    ].join("\n");
}

/* ============================================================
   POMODORO TIMER
   ============================================================ */

let pomodoroSeconds = 25*60;
let pomodoroInterval = null;
let pomodoroRunning = false;

function bindPomodoroEvents(){
    document.getElementById("pomodoroStart").addEventListener("click", startPomodoro);
    document.getElementById("pomodoroPause").addEventListener("click", pausePomodoro);
    document.getElementById("pomodoroReset").addEventListener("click", resetPomodoro);

    document.querySelectorAll(".mode-btn").forEach(btn=>{
        btn.addEventListener("click", ()=>{
            document.querySelectorAll(".mode-btn").forEach(b=>b.classList.remove("active"));
            btn.classList.add("active");
            pomodoroSeconds = parseInt(btn.dataset.minutes,10) * 60;
            pausePomodoro();
            updatePomodoroDisplay();
        });
    });

    updatePomodoroDisplay();
}

function startPomodoro(){
    if(pomodoroRunning) return;
    pomodoroRunning = true;
    document.getElementById("pomodoroTime").classList.add("running");
    pomodoroInterval = setInterval(()=>{
        pomodoroSeconds--;
        updatePomodoroDisplay();
        if(pomodoroSeconds <= 0){
            pausePomodoro();
            showToast("Pomodoro session complete!", "success");
        }
    }, 1000);
}

function pausePomodoro(){
    pomodoroRunning = false;
    clearInterval(pomodoroInterval);
    document.getElementById("pomodoroTime").classList.remove("running");
}

function resetPomodoro(){
    pausePomodoro();
    const activeMode = document.querySelector(".mode-btn.active");
    pomodoroSeconds = activeMode ? parseInt(activeMode.dataset.minutes,10) * 60 : 25*60;
    updatePomodoroDisplay();
}

function updatePomodoroDisplay(){
    const mins = Math.floor(pomodoroSeconds / 60).toString().padStart(2,"0");
    const secs = (pomodoroSeconds % 60).toString().padStart(2,"0");
    document.getElementById("pomodoroTime").textContent = `${mins}:${secs}`;
}

/* ============================================================
   EXPORT / IMPORT
   ============================================================ */

function exportCSV(){
    if(tasks.length === 0){
        showToast("No tasks to export", "error");
        return;
    }
    const headers = ["title","description","category","priority","status","dueDate","createdAt"];
    const rows = tasks.map(t => headers.map(h => `"${String(t[h] ?? "").replace(/"/g,'""')}"`).join(","));
    const csv = [headers.join(","), ...rows].join("\n");

    downloadBlob(csv, "tasks.csv", "text/csv");
    showToast("Tasks exported as CSV", "success");
}

function exportPDF(){
    if(typeof window.jspdf === "undefined"){
        showToast("PDF library failed to load", "error");
        return;
    }
    if(tasks.length === 0){
        showToast("No tasks to export", "error");
        return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    doc.setFontSize(16);
    doc.text("ToDo Pro - Task List", 14, 18);
    doc.setFontSize(10);

    let y = 28;
    tasks.forEach((t, i)=>{
        if(y > 280){ doc.addPage(); y = 20; }
        doc.text(`${i+1}. [${t.status}] ${t.title} (${t.priority}, ${t.category}) - Due: ${t.dueDate || "N/A"}`, 14, y);
        y += 8;
    });

    doc.save("tasks.pdf");
    showToast("Tasks exported as PDF", "success");
}

function downloadBlob(content, filename, mime){
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

function importTasks(e){
    const file = e.target.files[0];
    if(!file) return;

    const reader = new FileReader();
    reader.onload = evt => {
        try{
            let imported = [];
            if(file.name.endsWith(".json")){
                imported = JSON.parse(evt.target.result);
            } else if(file.name.endsWith(".csv")){
                imported = parseCSV(evt.target.result);
            } else {
                showToast("Unsupported file type", "error");
                return;
            }

            imported.forEach(t=>{
                tasks.push({
                    id: Date.now() + Math.floor(Math.random()*1000),
                    title: t.title || "Untitled task",
                    description: t.description || "",
                    category: t.category || "Other",
                    priority: t.priority || "Medium",
                    status: t.status || "Pending",
                    completed: t.status === "Completed",
                    dueDate: t.dueDate || "",
                    createdAt: t.createdAt || new Date().toISOString()
                });
            });

            history.push(`Imported ${imported.length} task(s)`);
            saveData();
            renderTasks();
            showToast(`Imported ${imported.length} task(s)`, "success");
        } catch(err){
            showToast("Import failed - invalid file", "error");
        }
        e.target.value = "";
    };
    reader.readAsText(file);
}

function parseCSV(text){
    const lines = text.trim().split("\n");
    const headers = lines[0].split(",").map(h => h.replace(/"/g,"").trim());
    return lines.slice(1).map(line=>{
        const values = line.match(/(".*?"|[^,]+)(?=,|$)/g) || [];
        const obj = {};
        headers.forEach((h,i)=>{
            obj[h] = (values[i] || "").replace(/^"|"$/g,"").replace(/""/g,'"');
        });
        return obj;
    });
}

/* ============================================================
   CLOUD SYNC (Phase 4 - requires Firebase config)
   ============================================================ */

function initCloudStatus(){
    const statusEl = document.getElementById("cloudStatus");
    if(typeof FIREBASE_ENABLED !== "undefined" && FIREBASE_ENABLED){
        statusEl.textContent = "Firebase connected - sign in to sync";
    } else {
        statusEl.textContent = "Not connected - see firebase-config.js to enable cloud sync";
    }
}

function cloudSignIn(){
    if(typeof FIREBASE_ENABLED === "undefined" || !FIREBASE_ENABLED){
        showToast("Cloud sync isn't configured yet - see firebase-config.js", "error");
        return;
    }
    const email = prompt("Email:");
    const password = prompt("Password:");
    if(!email || !password) return;

    firebaseAuth.signInWithEmailAndPassword(email, password)
        .catch(()=> firebaseAuth.createUserWithEmailAndPassword(email, password))
        .then(()=>{
            document.getElementById("cloudStatus").textContent = `Signed in as ${email}`;
            showToast("Signed in", "success");
        })
        .catch(err => showToast(err.message, "error"));
}

function cloudSync(){
    if(typeof FIREBASE_ENABLED === "undefined" || !FIREBASE_ENABLED){
        showToast("Cloud sync isn't configured yet - see firebase-config.js", "error");
        return;
    }
    const user = firebaseAuth.currentUser;
    if(!user){
        showToast("Sign in first", "error");
        return;
    }

    const ref = firebaseDb.collection("users").doc(user.uid);
    ref.set({ tasks, history, updatedAt: new Date().toISOString() })
        .then(()=> showToast("Synced to cloud", "success"))
        .catch(err => showToast(err.message, "error"));
}