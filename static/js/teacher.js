let MISSIONS = {};
const missionName = (id) => MISSIONS[id] || `Missió ${id}`;

const $ = (sel) => document.querySelector(sel);

function cell(text, cls) {
    const td = document.createElement("td");
    td.textContent = text;
    if (cls) td.className = cls;
    return td;
}

function fillTable(selector, rows, columns, emptyText) {
    const body = $(`${selector} tbody`);
    body.replaceChildren();
    if (!rows.length) {
        const tr = document.createElement("tr");
        const td = cell(emptyText, "empty");
        td.colSpan = columns;
        tr.append(td);
        body.append(tr);
        return null;
    }
    return body;
}

function renderStudents(students) {
    const body = fillTable("#students-table", students, 6, "Encara no hi ha alumnes.");
    if (!body) return;
    for (const s of students) {
        const tr = document.createElement("tr");
        tr.append(cell(s.name), cell(s.student_code || "—"), cell(s.class_name),
            cell(`${s.completed} / 3`), cell(s.failed_attempts));

        const td = document.createElement("td");
        const box = document.createElement("div");
        box.className = "assign";
        const select = document.createElement("select");
        select.setAttribute("aria-label", `Missió de reforç per a ${s.name}`);
        for (const id of Object.keys(MISSIONS)) {
            const o = document.createElement("option");
            o.value = id;
            o.textContent = missionName(id);
            select.append(o);
        }
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = "Assignar";
        btn.addEventListener("click", () => assign(s, select.value, btn));
        box.append(select, btn);
        td.append(box);
        tr.append(td);
        body.append(tr);
    }
}

function renderErrors(selector, rows, countKey, emptyText) {
    const body = fillTable(selector, rows, 4, emptyText);
    if (!body) return;
    for (const r of rows) {
        const tr = document.createElement("tr");
        tr.append(cell(missionName(r.mission_id)), cell(r.error_type || "—"), cell(r[countKey]), cell(r.students));
        body.append(tr);
    }
}

function renderLogs(logs) {
    const box = $("#ai-logs");
    box.replaceChildren();
    if (!logs.length) {
        const p = document.createElement("p");
        p.className = "empty";
        p.textContent = "Encara no hi ha consultes al tutor IA.";
        box.append(p);
        return;
    }
    for (const l of logs) {
        const div = document.createElement("div");
        div.className = `log ${l.source === "ai" ? "ai" : "fallback"}`;

        const meta = document.createElement("div");
        meta.className = "meta";
        const tag = document.createElement("span");
        tag.className = "tag";
        tag.textContent = l.source === "ai" ? "IA" : "Pista local";
        meta.append(
            tag,
            ` ${l.student_name} (ID ${l.student_code || "—"}, ${l.class_name}) · ${missionName(l.mission_id)} · ${l.error_type || "sense error"} · ${l.created_at || ""}`
        );

        const q = document.createElement("div");
        q.className = "question";
        q.textContent = l.student_question ? `Pregunta: ${l.student_question}` : "Pregunta: (cap, pista automàtica)";

        const h = document.createElement("div");
        h.className = "hyp";
        h.textContent = `Hipòtesi: ${l.hypothesis || "—"}`;

        div.append(meta, q, h);
        box.append(div);
    }
}

function renderClasses(classes) {
    const select = $("#class-filter");
    const current = select.value;
    select.replaceChildren(new Option("Totes", ""));
    for (const c of classes) select.append(new Option(c, c));
    select.value = classes.includes(current) ? current : "";
}

async function assign(student, missionId, btn) {
    btn.disabled = true;
    try {
        const res = await fetch("/api/assignments", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ student_id: student.id, mission_id: Number(missionId) }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        $("#status").textContent = `Reforç assignat: ${missionName(missionId)} → ${student.name} (ID ${student.student_code || "—"}).`;
    } catch (err) {
        $("#status").textContent = "No s'ha pogut assignar el reforç.";
        console.error(err);
    } finally {
        btn.disabled = false;
    }
}

async function loadMissions() {
    try {
        const res = await fetch("/api/missions");
        if (res.ok) MISSIONS = Object.fromEntries((await res.json()).map((m) => [m.id, m.title]));
    } catch (err) { console.error(err); }
}

async function load() {
    const status = $("#status");
    status.textContent = "Carregant…";
    try {
        const cls = $("#class-filter").value;
        const url = "/api/teacher/stats" + (cls ? `?class_name=${encodeURIComponent(cls)}` : "");
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        renderClasses(data.classes || []);
        renderStudents(data.students || []);
        renderErrors("#errors-table", data.errors || [], "attempts", "Encara no hi ha errors registrats.");
        renderErrors("#ai-errors-table", data.top_ai_errors || [], "queries", "Encara no hi ha consultes a la IA.");
        renderLogs(data.recent_ai_logs || []);
        status.textContent = "";
    } catch (err) {
        status.textContent = "No s'han pogut carregar les dades.";
        console.error(err);
    }
}

document.addEventListener("DOMContentLoaded", () => {
    $("#refresh-button").addEventListener("click", load);
    $("#class-filter").addEventListener("change", load);
    loadMissions().then(load);
});
