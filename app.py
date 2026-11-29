
from flask import Flask, render_template, request, jsonify
import sqlite3
import os
from datetime import date
from functools import lru_cache

app = Flask(__name__)

if os.environ.get("VERCEL"):
    DATABASE = "/tmp/student_planner.db"
else:
    DATABASE = "student_planner.db"

# =========================
# DATABASE
# =========================

def get_db():
    conn = sqlite3.connect(DATABASE)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_db()

    conn.execute("""
        CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            subject TEXT NOT NULL,
            deadline TEXT NOT NULL,
            priority INTEGER DEFAULT 2,
            difficulty INTEGER DEFAULT 2,
            duration INTEGER DEFAULT 30,
            progress INTEGER DEFAULT 0,
            status TEXT DEFAULT 'Not Started'
        )
    """)

    columns = [
        row["name"] for row in
        conn.execute("PRAGMA table_info(tasks)").fetchall()
    ]

    if "progress" not in columns:
        conn.execute(
            "ALTER TABLE tasks ADD COLUMN progress INTEGER DEFAULT 0"
        )

    if "status" not in columns:
        conn.execute(
            "ALTER TABLE tasks ADD COLUMN status TEXT DEFAULT 'Not Started'"
        )

    conn.execute("""
        CREATE TABLE IF NOT EXISTS schedule (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            day TEXT NOT NULL,
            subject TEXT NOT NULL,
            room TEXT,
            start_time TEXT NOT NULL,
            end_time TEXT NOT NULL
        )
    """)

    conn.commit()
    conn.close()


def row_dict(row):
    return dict(row)


# =========================
# TASK STATUS
# =========================

def update_task_status(progress):
    progress = max(0, min(100, int(progress)))

    if progress == 0:
        return "Not Started"
    elif progress == 100:
        return "Completed"
    else:
        return "In Progress"


# =========================
# GREEDY ALGORITHM
# =========================

def greedy_algorithm(tasks, available_minutes):
    remaining = available_minutes
    selected = []

    unfinished = [
        task for task in tasks
        if task["status"] != "Completed"
    ]

    unfinished.sort(
        key=lambda task: (
            task["deadline"],
            -task["priority"],
            -task["difficulty"]
        )
    )

    for task in unfinished:
        duration = task["duration"]

        if duration <= remaining:
            selected.append(task)
            remaining -= duration

    return {
        "items": selected,
        "total_minutes": available_minutes - remaining,
        "remaining_minutes": remaining
    }


# =========================
# DYNAMIC PROGRAMMING
# =========================

def dynamic_programming(tasks, available_minutes):
    items = [
        task for task in tasks
        if task["status"] != "Completed"
        and task["duration"] <= available_minutes
    ]

    n = len(items)
    dp = [[0] * (available_minutes + 1) for _ in range(n + 1)]

    for i in range(1, n + 1):
        task = items[i - 1]
        duration = task["duration"]
        value = task["priority"] * 10 + task["difficulty"] * 5

        for capacity in range(available_minutes + 1):
            dp[i][capacity] = dp[i - 1][capacity]

            if duration <= capacity:
                dp[i][capacity] = max(
                    dp[i][capacity],
                    dp[i - 1][capacity - duration] + value
                )

    selected = []
    capacity = available_minutes

    for i in range(n, 0, -1):
        if dp[i][capacity] != dp[i - 1][capacity]:
            task = items[i - 1]
            selected.append(task)
            capacity -= task["duration"]

    selected.reverse()

    total = sum(task["duration"] for task in selected)

    return {
        "items": selected,
        "total_minutes": total,
        "remaining_minutes": available_minutes - total
    }


# =========================
# RECURSIVE ALGORITHM
# =========================

def recursive_algorithm(tasks, available_minutes):
    items = [
        task for task in tasks
        if task["status"] != "Completed"
        and task["duration"] <= available_minutes
    ]

    # Membatasi jumlah data agar pencarian rekursif tetap ringan.
    items = items[:20]

    @lru_cache(maxsize=None)
    def solve(index, remaining):
        if index >= len(items):
            return 0, ()

        task = items[index]

        # Pilihan 1: tidak mengambil tugas.
        best_value, best_selection = solve(index + 1, remaining)

        # Pilihan 2: mengambil tugas jika waktunya cukup.
        if task["duration"] <= remaining:
            value, selection = solve(
                index + 1,
                remaining - task["duration"]
            )

            task_value = task["priority"] * 10 + task["difficulty"] * 5
            total_value = value + task_value

            if total_value > best_value:
                best_value = total_value
                best_selection = (index,) + selection

        return best_value, best_selection

    _, selected_indexes = solve(0, available_minutes)

    selected = [items[i] for i in selected_indexes]
    total = sum(task["duration"] for task in selected)

    return {
        "items": selected,
        "total_minutes": total,
        "remaining_minutes": available_minutes - total
    }


# =========================
# HOME
# =========================

@app.route("/")
def home():
    return render_template("index.html")


# =========================
# TASK API
# =========================

@app.route("/api/tasks", methods=["GET", "POST"])
def tasks_api():
    conn = get_db()

    if request.method == "GET":
        tasks = conn.execute(
            "SELECT * FROM tasks ORDER BY deadline ASC"
        ).fetchall()

        conn.close()
        return jsonify([row_dict(task) for task in tasks])

    data = request.get_json()

    try:
        title = data["title"].strip()
        subject = data["subject"].strip()
        deadline = data["deadline"]
        priority = int(data.get("priority", 2))
        difficulty = int(data.get("difficulty", 2))
        duration = int(data.get("duration", 30))

        if not title or not subject:
            raise ValueError()

        date.fromisoformat(deadline)

        if not 1 <= priority <= 3:
            raise ValueError()

        if not 1 <= difficulty <= 3:
            raise ValueError()

        if not 5 <= duration <= 600:
            raise ValueError()

    except (KeyError, ValueError, TypeError):
        conn.close()
        return jsonify({"error": "Data tugas tidak valid."}), 400

    conn.execute("""
        INSERT INTO tasks
        (title, subject, deadline, priority, difficulty,
         duration, progress, status)
        VALUES (?, ?, ?, ?, ?, ?, 0, 'Not Started')
    """, (
        title, subject, deadline, priority,
        difficulty, duration
    ))

    conn.commit()
    conn.close()

    return jsonify({"message": "Tugas berhasil ditambahkan."})


@app.route("/api/tasks/<int:task_id>", methods=["PATCH", "DELETE"])
def task_detail(task_id):
    conn = get_db()

    if request.method == "DELETE":
        conn.execute("DELETE FROM tasks WHERE id = ?", (task_id,))
        conn.commit()
        conn.close()

        return jsonify({"message": "Tugas berhasil dihapus."})

    data = request.get_json()
    task = conn.execute(
        "SELECT * FROM tasks WHERE id = ?", (task_id,)
    ).fetchone()

    if not task:
        conn.close()
        return jsonify({"error": "Tugas tidak ditemukan."}), 404

    try:
        progress = int(data.get("progress", task["progress"]))
        progress = max(0, min(100, progress))
        status = update_task_status(progress)
    except (ValueError, TypeError):
        conn.close()
        return jsonify({"error": "Progress tidak valid."}), 400

    conn.execute("""
        UPDATE tasks
        SET progress = ?, status = ?
        WHERE id = ?
    """, (progress, status, task_id))

    conn.commit()
    conn.close()

    return jsonify({
        "message": "Progress berhasil diperbarui.",
        "progress": progress,
        "status": status
    })


# =========================
# SCHEDULE API
# =========================

@app.route("/api/schedule", methods=["GET", "POST"])
def schedule_api():
    conn = get_db()

    if request.method == "GET":
        schedules = conn.execute("""
            SELECT * FROM schedule
            ORDER BY day, start_time
        """).fetchall()

        conn.close()
        return jsonify([row_dict(item) for item in schedules])

    data = request.get_json()

    try:
        day = data["day"]
        subject = data["subject"].strip()
        room = data.get("room", "").strip()
        start_time = data["start_time"]
        end_time = data["end_time"]

        if not subject:
            raise ValueError()

        valid_days = [
            "Senin", "Selasa", "Rabu",
            "Kamis", "Jumat", "Sabtu", "Minggu"
        ]

        if day not in valid_days:
            raise ValueError()

        for value in [start_time, end_time]:
            hour, minute = map(int, value.split(":"))

            if not (0 <= hour <= 23 and 0 <= minute <= 59):
                raise ValueError()

        if start_time >= end_time:
            raise ValueError()

    except (KeyError, ValueError, TypeError):
        conn.close()
        return jsonify({"error": "Data jadwal tidak valid."}), 400

    conn.execute("""
        INSERT INTO schedule
        (day, subject, room, start_time, end_time)
        VALUES (?, ?, ?, ?, ?)
    """, (day, subject, room, start_time, end_time))

    conn.commit()
    conn.close()

    return jsonify({"message": "Jadwal berhasil ditambahkan."})


@app.route("/api/schedule/<int:schedule_id>", methods=["DELETE"])
def delete_schedule(schedule_id):
    conn = get_db()

    conn.execute(
        "DELETE FROM schedule WHERE id = ?",
        (schedule_id,)
    )

    conn.commit()
    conn.close()

    return jsonify({"message": "Jadwal berhasil dihapus."})


# =========================
# SMART PLANNER API
# =========================

@app.route("/api/planner")
def planner_api():
    try:
        available_minutes = int(
            request.args.get("minutes", 120)
        )

        if not 5 <= available_minutes <= 1440:
            raise ValueError()

    except ValueError:
        return jsonify({"error": "Waktu belajar tidak valid."}), 400

    conn = get_db()

    tasks = conn.execute("""
        SELECT * FROM tasks
        ORDER BY deadline ASC
    """).fetchall()

    conn.close()

    tasks = [row_dict(task) for task in tasks]

    completed = sum(
        1 for task in tasks
        if task["status"] == "Completed"
    )

    return jsonify({
        "greedy": greedy_algorithm(tasks, available_minutes),
        "dynamic": dynamic_programming(tasks, available_minutes),
        "recursive": recursive_algorithm(tasks, available_minutes),
        "completed": completed,
        "total_tasks": len(tasks)
    })


# =========================
# INITIALIZE DATABASE
# =========================

init_db()


# =========================
# RUN APPLICATION
# =========================

if __name__ == "__main__":
    app.run(debug=True)