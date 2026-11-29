
const $ = (selector) => document.querySelector(selector);

let tasks = [];
let schedules = [];

let calendarDate = new Date();
let selectedDate = new Date();

const TASK_KEY = "nextday_tasks";
const SCHEDULE_KEY = "nextday_schedules";

const dayNames = [
    "Minggu", "Senin", "Selasa", "Rabu",
    "Kamis", "Jumat", "Sabtu"
];

const monthNames = [
    "Januari", "Februari", "Maret", "April",
    "Mei", "Juni", "Juli", "Agustus",
    "September", "Oktober", "November", "Desember"
];

/* =========================
   LOCAL STORAGE
========================= */

function saveLocalData() {
    localStorage.setItem(TASK_KEY, JSON.stringify(tasks));
    localStorage.setItem(SCHEDULE_KEY, JSON.stringify(schedules));
}

function loadLocalData() {
    try {
        tasks = JSON.parse(localStorage.getItem(TASK_KEY)) || [];
        schedules = JSON.parse(localStorage.getItem(SCHEDULE_KEY)) || [];

        tasks = tasks.map(task => ({
            ...task,
            id: Number(task.id),
            progress: Number(task.progress || 0),
            status: task.status || getStatus(Number(task.progress || 0))
        }));

        schedules = schedules.map(item => ({
            ...item,
            id: Number(item.id)
        }));

    } catch (error) {
        tasks = [];
        schedules = [];
        console.error("Gagal membaca LocalStorage:", error);
    }
}

/* =========================
   HELPER
========================= */

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function todayISO() {
    const now = new Date();
    const offset = now.getTimezoneOffset();

    return new Date(now.getTime() - offset * 60000)
        .toISOString()
        .split("T")[0];
}

function formatDate(value) {
    if (!value) return "-";

    const [year, month, day] = value.split("-").map(Number);

    return new Date(year, month - 1, day).toLocaleDateString(
        "id-ID",
        {
            day: "numeric",
            month: "short",
            year: "numeric"
        }
    );
}

function showToast(message) {
    const toast = $("#toast");

    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    setTimeout(() => {
        toast.classList.remove("show");
    }, 2500);
}

function statusClass(status) {
    if (status === "Completed") return "completed";
    if (status === "In Progress") return "in-progress";

    return "not-started";
}

function getStatus(progress) {
    if (progress >= 100) return "Completed";
    if (progress > 0) return "In Progress";

    return "Not Started";
}

/* =========================
   NAVIGATION
========================= */

function openPage(page) {
    document.querySelectorAll(".page").forEach(section => {
        section.classList.remove("active");
    });

    document.querySelectorAll(".nav-item").forEach(button => {
        button.classList.remove("active");
    });

    const target = document.getElementById(page);

    if (!target) return;

    target.classList.add("active");

    const nav = document.querySelector(
        `.nav-item[data-page="${page}"]`
    );

    if (nav) nav.classList.add("active");

    const titles = {
        dashboard: "Dashboard",
        tasks: "Daftar Tugas",
        schedule: "Jadwal Pelajaran",
        calendar: "Kalender",
        planner: "Smart Planner"
    };

    $("#page-title").textContent = titles[page];

    let backButton = target.querySelector(".page-back-button");

    if (page !== "dashboard") {
        if (!backButton) {
            backButton = document.createElement("button");
            backButton.type = "button";
            backButton.className = "back-button page-back-button";
            backButton.textContent = "← Kembali ke Dashboard";
            backButton.dataset.back = "dashboard";

            target.prepend(backButton);
        }
    }

    if (page === "dashboard" && backButton) {
        backButton.remove();
    }

    if (page === "calendar") {
        renderCalendar();
    }

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}

document.addEventListener("click", event => {
    const nav = event.target.closest("[data-page]");
    const go = event.target.closest("[data-go]");
    const back = event.target.closest("[data-back]");

    if (nav) openPage(nav.dataset.page);
    if (go) openPage(go.dataset.go);
    if (back) openPage(back.dataset.back);
});

/* =========================
   MODAL
========================= */

function openModal(id) {
    const modal = document.getElementById(id);

    if (modal) {
        modal.classList.add("show");
    }
}

function closeModal(id) {
    const modal = document.getElementById(id);

    if (modal) {
        modal.classList.remove("show");
    }
}

$("#open-task-modal").addEventListener("click", () => {
    openModal("task-modal");
});

$("#open-schedule-modal").addEventListener("click", () => {
    openModal("schedule-modal");
});

document.addEventListener("click", event => {
    const close = event.target.closest("[data-close]");

    if (close) {
        closeModal(close.dataset.close);
    }

    if (event.target.classList.contains("modal")) {
        event.target.classList.remove("show");
    }
});

/* =========================
   LOAD DATA
========================= */

function loadData() {
    loadLocalData();
    renderAll();
}

function renderAll() {
    renderDashboard();
    renderTasks();
    renderSchedules();
    renderCalendar();
}

/* =========================
   TASK HTML
========================= */

function taskHTML(task, showProgressControl = false) {
    const progress = Number(task.progress || 0);
    const status = task.status || getStatus(progress);

    return `
        <div class="task-item">

            <div class="task-top">
                <div class="task-info">
                    <h4>${escapeHTML(task.title)}</h4>
                    <p>${escapeHTML(task.subject)}</p>
                </div>

                <div class="task-actions">
                    <button
                        class="delete-button"
                        data-delete-task="${task.id}">
                        Hapus
                    </button>
                </div>
            </div>

            <div class="task-meta">
                <span class="tag deadline">
                    Deadline: ${formatDate(task.deadline)}
                </span>

                <span class="tag">
                    ${task.duration} menit
                </span>

                <span class="status ${statusClass(status)}">
                    ${status}
                </span>
            </div>

            <div class="progress-section">

                <div class="progress-label">
                    <span>Progress pengerjaan</span>
                    <strong>${progress}%</strong>
                </div>

                <div class="progress-track">
                    <div
                        class="progress-fill"
                        style="width: ${progress}%">
                    </div>
                </div>

                ${showProgressControl ? `
                    <input
                        type="range"
                        class="progress-control"
                        min="0"
                        max="100"
                        step="5"
                        value="${progress}"
                        data-progress-task="${task.id}"
                        aria-label="Progress tugas ${escapeHTML(task.title)}"
                    >
                ` : ""}

            </div>

        </div>
    `;
}

/* =========================
   DASHBOARD
========================= */

function renderDashboard() {
    const total = tasks.length;

    const completed = tasks.filter(
        task => task.status === "Completed"
    ).length;

    const inProgress = tasks.filter(
        task => task.status === "In Progress"
    ).length;

    $("#total-tasks").textContent = total;
    $("#completed-tasks").textContent = completed;
    $("#progress-tasks").textContent = inProgress;
    $("#total-schedules").textContent = schedules.length;

    const upcoming = [...tasks]
        .filter(task => task.status !== "Completed")
        .sort((a, b) => a.deadline.localeCompare(b.deadline))
        .slice(0, 4);

    $("#dashboard-tasks").innerHTML = upcoming.length
        ? upcoming.map(task => taskHTML(task)).join("")
        : `
            <div class="empty-state">
                <div>🎉</div>
                <h3>Belum ada tugas</h3>
                <p>Tambahkan tugas sekolahmu.</p>
            </div>
        `;

    const todayName = dayNames[new Date().getDay()];

    const todaySchedules = schedules
        .filter(item => item.day === todayName)
        .sort((a, b) =>
            a.start_time.localeCompare(b.start_time)
        );

    $("#dashboard-schedule").innerHTML = todaySchedules.length
        ? todaySchedules.map(scheduleHTML).join("")
        : `
            <div class="empty-state">
                <div>☀️</div>
                <h3>Tidak ada jadwal hari ini</h3>
                <p>Nikmati waktumu!</p>
            </div>
        `;
}

/* =========================
   TASK PAGE
========================= */

function renderTasks() {
    const completed = tasks.filter(
        task => task.status === "Completed"
    ).length;

    const progress = tasks.filter(
        task => task.status === "In Progress"
    ).length;

    const notStarted = tasks.filter(
        task => task.status === "Not Started"
    ).length;

    $("#task-summary-total").textContent = tasks.length;
    $("#task-summary-not-started").textContent = notStarted;
    $("#task-summary-progress").textContent = progress;
    $("#task-summary-completed").textContent = completed;

    $("#task-list").innerHTML = tasks.length
        ? [...tasks]
            .sort((a, b) =>
                a.deadline.localeCompare(b.deadline)
            )
            .map(task => taskHTML(task, true))
            .join("")
        : `
            <div class="empty-state">
                <div>📝</div>
                <h3>Belum ada tugas</h3>
                <p>Tekan tombol Tambah Tugas untuk memulai.</p>
            </div>
        `;
}

/* =========================
   ADD TASK
========================= */

$("#task-form").addEventListener("submit", event => {
    event.preventDefault();

    const form = new FormData(event.target);

    const data = {
        id: Date.now(),
        title: String(form.get("title") || "").trim(),
        subject: String(form.get("subject") || "").trim(),
        deadline: form.get("deadline"),
        priority: Number(form.get("priority")),
        difficulty: Number(form.get("difficulty")),
        duration: Number(form.get("duration")),
        progress: 0,
        status: "Not Started"
    };

    if (!data.title || !data.subject || !data.deadline) {
        showToast("Lengkapi data tugas terlebih dahulu.");
        return;
    }

    if (!Number.isFinite(data.duration) || data.duration <= 0) {
        showToast("Durasi tugas tidak valid.");
        return;
    }

    tasks.push(data);

    saveLocalData();
    renderAll();

    event.target.reset();
    closeModal("task-modal");

    showToast("Tugas berhasil ditambahkan!");
});

/* =========================
   UPDATE TASK PROGRESS
========================= */

document.addEventListener("change", event => {
    const slider = event.target.closest("[data-progress-task]");

    if (!slider) return;

    const taskId = Number(slider.dataset.progressTask);
    const progress = Math.max(0, Math.min(100, Number(slider.value)));

    const task = tasks.find(item => item.id === taskId);

    if (!task) {
        showToast("Tugas tidak ditemukan.");
        return;
    }

    task.progress = progress;
    task.status = getStatus(progress);

    saveLocalData();
    renderAll();

    showToast("Progress berhasil diperbarui!");
});

/* =========================
   DELETE TASK
========================= */

document.addEventListener("click", event => {
    const button = event.target.closest("[data-delete-task]");

    if (!button) return;

    if (!confirm("Yakin ingin menghapus tugas ini?")) {
        return;
    }

    const taskId = Number(button.dataset.deleteTask);

    tasks = tasks.filter(task => task.id !== taskId);

    saveLocalData();
    renderAll();

    showToast("Tugas berhasil dihapus.");
});

/* =========================
   SCHEDULE
========================= */

function scheduleHTML(item) {
    return `
        <div class="schedule-card">

            <div class="schedule-time">
                ${escapeHTML(item.start_time)}
                <br>↓<br>
                ${escapeHTML(item.end_time)}
            </div>

            <div class="schedule-details">
                <div class="schedule-day">
                    ${escapeHTML(item.day)}
                </div>

                <h4>${escapeHTML(item.subject)}</h4>
            </div>

            <button
                class="delete-button"
                data-delete-schedule="${item.id}">
                Hapus
            </button>

        </div>
    `;
}

function renderSchedules() {
    const orderedDays = [
        "Senin", "Selasa", "Rabu",
        "Kamis", "Jumat", "Sabtu", "Minggu"
    ];

    const ordered = [...schedules].sort((a, b) => {
        const dayDifference =
            orderedDays.indexOf(a.day) -
            orderedDays.indexOf(b.day);

        return dayDifference ||
            a.start_time.localeCompare(b.start_time);
    });

    $("#schedule-list").innerHTML = ordered.length
        ? ordered.map(scheduleHTML).join("")
        : `
            <div class="empty-state">
                <div>📚</div>
                <h3>Belum ada jadwal</h3>
                <p>Tambahkan jadwal pelajaranmu.</p>
            </div>
        `;
}

/* =========================
   ADD SCHEDULE
========================= */

$("#schedule-form").addEventListener("submit", event => {
    event.preventDefault();

    const form = new FormData(event.target);

    const data = {
        id: Date.now(),
        subject: String(form.get("subject") || "").trim(),
        day: form.get("day"),
        start_time: form.get("start_time"),
        end_time: form.get("end_time"),
        room: ""
    };

    if (!data.subject || !data.day || !data.start_time || !data.end_time) {
        showToast("Lengkapi data jadwal terlebih dahulu.");
        return;
    }

    if (data.start_time >= data.end_time) {
        showToast("Jam selesai harus setelah jam mulai.");
        return;
    }

    schedules.push(data);

    saveLocalData();
    renderAll();

    event.target.reset();
    closeModal("schedule-modal");

    showToast("Jadwal berhasil ditambahkan!");
});

/* =========================
   DELETE SCHEDULE
========================= */

document.addEventListener("click", event => {
    const button = event.target.closest("[data-delete-schedule]");

    if (!button) return;

    if (!confirm("Hapus jadwal ini?")) {
        return;
    }

    const scheduleId = Number(button.dataset.deleteSchedule);

    schedules = schedules.filter(
        item => item.id !== scheduleId
    );

    saveLocalData();
    renderAll();

    showToast("Jadwal berhasil dihapus.");
});

/* =========================
   CALENDAR
========================= */

function renderCalendar() {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();

    $("#calendar-month").textContent =
        `${monthNames[month]} ${year}`;

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const weekdays = [
        "Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"
    ];

    let html = weekdays.map(day =>
        `<div class="calendar-day weekday">${day}</div>`
    ).join("");

    for (let i = 0; i < firstDay; i++) {
        html += `<div></div>`;
    }

    for (let day = 1; day <= daysInMonth; day++) {
        const dateString = [
            year,
            String(month + 1).padStart(2, "0"),
            String(day).padStart(2, "0")
        ].join("-");

        const hasTask = tasks.some(
            task => task.deadline === dateString
        );

        const isToday = dateString === todayISO();

        const isSelected =
            dateString === [
                selectedDate.getFullYear(),
                String(selectedDate.getMonth() + 1).padStart(2, "0"),
                String(selectedDate.getDate()).padStart(2, "0")
            ].join("-");

        html += `
            <button
                class="calendar-day
                    ${hasTask ? "has-task" : ""}
                    ${isToday ? "today" : ""}
                    ${isSelected ? "selected" : ""}"
                data-calendar-date="${dateString}">
                ${day}
            </button>
        `;
    }

    $("#calendar-grid").innerHTML = html;

    renderSelectedDate();
}

function renderSelectedDate() {
    const dateString = [
        selectedDate.getFullYear(),
        String(selectedDate.getMonth() + 1).padStart(2, "0"),
        String(selectedDate.getDate()).padStart(2, "0")
    ].join("-");

    $("#selected-date-title").textContent =
        `Tugas pada ${formatDate(dateString)}`;

    const selectedTasks = tasks.filter(
        task => task.deadline === dateString
    );

    $("#calendar-tasks").innerHTML = selectedTasks.length
        ? selectedTasks.map(task => taskHTML(task)).join("")
        : `
            <p class="input-hint">
                Tidak ada tugas pada tanggal ini.
            </p>
        `;
}

$("#prev-month").addEventListener("click", () => {
    calendarDate.setMonth(calendarDate.getMonth() - 1);
    renderCalendar();
});

$("#next-month").addEventListener("click", () => {
    calendarDate.setMonth(calendarDate.getMonth() + 1);
    renderCalendar();
});

$("#calendar-grid").addEventListener("click", event => {
    const button = event.target.closest("[data-calendar-date]");

    if (!button) return;

    const [year, month, day] =
        button.dataset.calendarDate.split("-").map(Number);

    selectedDate = new Date(year, month - 1, day);

    renderCalendar();
});

/* =========================
   SMART PLANNER
========================= */

/* GREEDY ALGORITHM */

function greedyAlgorithm(items, availableMinutes) {
    let remaining = availableMinutes;
    const selected = [];

    const unfinished = items
        .filter(task => task.status !== "Completed")
        .sort((a, b) =>
            a.deadline.localeCompare(b.deadline) ||
            b.priority - a.priority ||
            b.difficulty - a.difficulty
        );

    for (const task of unfinished) {
        if (task.duration <= remaining) {
            selected.push(task);
            remaining -= task.duration;
        }
    }

    return {
        items: selected,
        total_minutes: availableMinutes - remaining,
        remaining_minutes: remaining
    };
}

/* DYNAMIC PROGRAMMING */

function dynamicProgramming(items, availableMinutes) {
    const filtered = items.filter(task =>
        task.status !== "Completed" &&
        task.duration <= availableMinutes
    );

    const n = filtered.length;

    const dp = Array.from(
        { length: n + 1 },
        () => Array(availableMinutes + 1).fill(0)
    );

    for (let i = 1; i <= n; i++) {
        const task = filtered[i - 1];
        const duration = task.duration;
        const value = task.priority * 10 + task.difficulty * 5;

        for (let capacity = 0; capacity <= availableMinutes; capacity++) {
            dp[i][capacity] = dp[i - 1][capacity];

            if (duration <= capacity) {
                dp[i][capacity] = Math.max(
                    dp[i][capacity],
                    dp[i - 1][capacity - duration] + value
                );
            }
        }
    }

    const selected = [];
    let capacity = availableMinutes;

    for (let i = n; i > 0; i--) {
        if (dp[i][capacity] !== dp[i - 1][capacity]) {
            const task = filtered[i - 1];
            selected.push(task);
            capacity -= task.duration;
        }
    }

    selected.reverse();

    const total = selected.reduce(
        (sum, task) => sum + task.duration, 0
    );

    return {
        items: selected,
        total_minutes: total,
        remaining_minutes: availableMinutes - total
    };
}

/* RECURSIVE ALGORITHM */

function recursiveAlgorithm(items, availableMinutes) {
    const filtered = items
        .filter(task =>
            task.status !== "Completed" &&
            task.duration <= availableMinutes
        )
        .slice(0, 20);

    const memo = new Map();

    function solve(index, remaining) {
        if (index >= filtered.length) {
            return { value: 0, selected: [] };
        }

        const key = `${index}-${remaining}`;

        if (memo.has(key)) {
            return memo.get(key);
        }

        const task = filtered[index];

        const skip = solve(index + 1, remaining);
        let best = skip;

        if (task.duration <= remaining) {
            const next = solve(
                index + 1,
                remaining - task.duration
            );

            const value =
                task.priority * 10 +
                task.difficulty * 5 +
                next.value;

            if (value > best.value) {
                best = {
                    value,
                    selected: [task, ...next.selected]
                };
            }
        }

        memo.set(key, best);
        return best;
    }

    const result = solve(0, availableMinutes);

    const total = result.selected.reduce(
        (sum, task) => sum + task.duration, 0
    );

    return {
        items: result.selected,
        total_minutes: total,
        remaining_minutes: availableMinutes - total
    };
}

/* RECOMMENDATION HTML */

function recommendationHTML(title, description, result, type) {
    const items = result.items || [];

    return `
        <div class="recommendation-card ${type}">

            <h3>${title}</h3>
            <p>${description}</p>

            <div class="recommendation-stats">
                <div>
                    Waktu digunakan:
                    <strong>${result.total_minutes} menit</strong>
                </div>

                <div style="margin-top:6px">
                    Sisa waktu:
                    <strong>${result.remaining_minutes} menit</strong>
                </div>

                <div style="margin-top:6px">
                    Jumlah tugas:
                    <strong>${items.length}</strong>
                </div>
            </div>

            <h4 style="font-size:11px;margin-bottom:8px">
                Rekomendasi Tugas
            </h4>

            ${items.length ? items.map(task => `
                <div class="recommendation-task">
                    <strong>${escapeHTML(task.title)}</strong>
                    <span>
                        ${escapeHTML(task.subject)}
                        · ${task.duration} menit
                    </span>
                </div>
            `).join("") : `
                <p class="input-hint">
                    Tidak ada tugas yang sesuai dengan waktu tersedia.
                </p>
            `}

        </div>
    `;
}

/* GENERATE PLAN */

$("#generate-plan").addEventListener("click", () => {
    const hours = Number($("#study-hours").value);
    const minutes = Number($("#study-minutes").value);

    if (
        !Number.isInteger(hours) ||
        !Number.isInteger(minutes) ||
        hours < 0 ||
        hours > 24 ||
        minutes < 0 ||
        minutes > 59 ||
        (hours === 0 && minutes === 0) ||
        (hours === 24 && minutes > 0)
    ) {
        showToast("Masukkan waktu belajar yang valid.");
        return;
    }

    const totalMinutes = hours * 60 + minutes;

    const greedy = greedyAlgorithm(tasks, totalMinutes);
    const dynamic = dynamicProgramming(tasks, totalMinutes);
    const recursive = recursiveAlgorithm(tasks, totalMinutes);

    $("#planner-results").innerHTML =
        recommendationHTML(
            "⚡ Greedy Algorithm",
            "Memilih tugas berdasarkan deadline dan prioritas.",
            greedy,
            "greedy"
        ) +
        recommendationHTML(
            "🧠 Dynamic Programming",
            "Mencari kombinasi tugas dengan nilai optimal menggunakan tabel perhitungan.",
            dynamic,
            "dynamic"
        ) +
        recommendationHTML(
            "🔄 Recursive Algorithm",
            "Mengevaluasi pilihan tugas secara rekursif untuk menemukan kombinasi terbaik.",
            recursive,
            "recursive"
        );

    showToast("Rekomendasi berhasil dibuat!");
});

/* =========================
   INITIALIZATION
========================= */

function initialize() {
    $("#today-date").textContent =
        new Date().toLocaleDateString("id-ID", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        });

    loadData();
}

initialize();
