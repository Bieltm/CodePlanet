document.addEventListener("DOMContentLoaded", async () => {
    initBustia();
    document.querySelector("#tanca-sessio").addEventListener("click", async () => {
        await fetch("/api/logout", { method: "POST" });
        window.location.href = "/";
    });

    // El progrés i l'alumne actiu venen del servidor (sessió + SQLite)
    try {
        const res = await fetch("/api/me");
        if (res.status === 401) {
            window.location.href = "/";
            return;
        }
        if (!res.ok) {
            throw new Error(`Error HTTP ${res.status}`);
        }
        const me = await res.json();
        document.querySelector("#alumne").textContent =
            `${me.student.name} · ${me.student.class_name} · ID ${me.student.student_code}`;
        updateColonyMap(me.completed || [], me.assigned || [], me.assigned_levels || {});
        await loadBustia();
    } catch (err) {
        console.error("No s'ha pogut carregar el progrés:", err);
    }
});

function updateColonyMap(completed, assigned, assignedLevels = {}) {
    const edificis = [
        { missio: 1, id: "base", nom: "Base", acabat: "Construïda" },
        { missio: 2, id: "hivernacle", nom: "Hivernacle", acabat: "Construït" },
        { missio: 3, id: "magatzem", nom: "Magatzem", acabat: "Construït" }
    ];

    let construits = 0;

    for (const edifici of edificis) {
        const boto = document.getElementById(edifici.id);
        const fet = completed.includes(edifici.missio);
        const reforc = assigned.includes(edifici.missio);
        const nivells = assignedLevels[String(edifici.missio)] || [];
        const disponible = edifici.missio === 1
            || completed.includes(edifici.missio - 1)
            || reforc;

        if (fet) construits += 1;

        boto.classList.toggle("construit", fet);
        boto.disabled = !reforc && (fet || !disponible);
        boto.textContent = reforc
            ? `${edifici.nom} · Reforç assignat${nivells.length ? ` · Nivell ${nivells.join(", ")}` : ""}`
            : fet
                ? `${edifici.nom} · ${edifici.acabat}`
                : disponible
                    ? edifici.nom
                    : `${edifici.nom} · Bloquejat`;

        boto.onclick = () => {
            const nivell = nivells.length ? `?level=${Math.max(...nivells)}` : "";
            window.location.assign(`/challenge/${edifici.missio}${nivell}`);
        };
    }

    const total = edificis.length;
    const final = construits === total ? " · Colònia completada!" : "";
    document.querySelector("#progres").textContent =
        `${construits} de ${total} edificis construïts${final}`;
    document.querySelector("#barra-progres").value = construits;
}

async function markRead(messageId) {
    try {
        const res = await fetch(`/api/messages/${messageId}/read`, { method: "POST" });
        return res.ok;
    } catch (err) {
        console.error(err);
        return false;
    }
}

async function loadBustia() {
    const llista = document.querySelector("#bustia-llista");
    const comptador = document.querySelector("#bustia-comptador");
    try {
        const res = await fetch("/api/messages");
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const missatges = await res.json();
        llista.replaceChildren();
        const noLlegits = missatges.filter((m) => !m.read).length;
        comptador.textContent = noLlegits ? String(noLlegits) : "";
        comptador.hidden = noLlegits === 0;
        if (!missatges.length) {
            const p = document.createElement("p");
            p.className = "bustia-buid";
            p.textContent = "Encara no hi ha missatges del professor.";
            llista.append(p);
            return;
        }
        for (const m of missatges) {
            const article = document.createElement("article");
            article.className = "missatge" + (m.read ? " llegit" : "");
            const meta = document.createElement("div");
            meta.className = "meta";
            meta.textContent = `${m.created_at || ""}${m.mission_title ? ` · ${m.mission_title}` : ""}${m.level == null ? "" : ` · Nivell ${m.level}`}${m.read ? "" : " · Nou"}`;
            const cos = document.createElement("p");
            cos.className = "cos";
            cos.textContent = m.body;
            article.append(meta, cos);
            if (m.mission_id) {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.textContent = "Anar a l'activitat";
                btn.addEventListener("click", async () => {
                    await markRead(m.id);
                    const nivell = m.level == null ? "" : `?level=${m.level}`;
                     window.location.assign(`/challenge/${m.mission_id}${nivell}`);
                });
                article.append(btn);
            }
            if (!m.read) {
                const readBtn = document.createElement("button");
                readBtn.type = "button";
                readBtn.textContent = "Marca com a llegit";
                readBtn.addEventListener("click", async () => {
                    readBtn.disabled = true;
                    if (await markRead(m.id)) await loadBustia();
                    else readBtn.disabled = false;
                });
                article.append(readBtn);
            }
            llista.append(article);
        }
    } catch (err) {
        console.error("No s'ha pogut carregar la bústia:", err);
    }
}

function setBustia(oberta) {
    document.querySelector("#bustia-panell").classList.toggle("obert", oberta);
    document.querySelector("#bustia-panell").setAttribute("aria-hidden", String(!oberta));
    document.querySelector("#bustia-fons").hidden = !oberta;
    const boto = document.querySelector("#bustia-boto");
    boto.setAttribute("aria-expanded", String(oberta));
    if (!oberta) boto.focus();
}

function initBustia() {
    document.querySelector("#bustia-boto").addEventListener("click", () => setBustia(true));
    document.querySelector("#bustia-tanca").addEventListener("click", () => setBustia(false));
    document.querySelector("#bustia-fons").addEventListener("click", () => setBustia(false));
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") setBustia(false);
    });
}