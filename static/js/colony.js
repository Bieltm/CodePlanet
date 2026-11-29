document.addEventListener("DOMContentLoaded", async () => {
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
        updateColonyMap(me.completed || [], me.assigned || []);
    } catch (err) {
        console.error("No s'ha pogut carregar el progrés:", err);
    }
});

function updateColonyMap(completed, assigned) {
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
        const disponible = edifici.missio === 1
            || completed.includes(edifici.missio - 1)
            || reforc;

        if (fet) construits += 1;

        boto.classList.toggle("construit", fet);
        boto.disabled = !reforc && (fet || !disponible);
        boto.textContent = reforc
            ? `${edifici.nom} · Reforç assignat`
            : fet
                ? `${edifici.nom} · ${edifici.acabat}`
                : disponible
                    ? edifici.nom
                    : `${edifici.nom} · Bloquejat`;

        boto.onclick = () => {
            window.location.assign(`/challenge/${edifici.missio}`);
        };
    }

    const total = edificis.length;
    const final = construits === total ? " · Colònia completada!" : "";
    document.querySelector("#progres").textContent =
        `${construits} de ${total} edificis construïts${final}`;
    document.querySelector("#barra-progres").value = construits;
}