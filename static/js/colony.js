document.addEventListener("DOMContentLoaded", async () => {
    const studentId = localStorage.getItem("student_id");

    // Si no hi ha alumne registrat, torna a la pantalla inicial
    if (!studentId) {
        window.location.href = "/";
        return;
    }

    try {
        const res = await fetch(`/api/progress/${studentId}`);
        if (!res.ok) {
            throw new Error(`Error HTTP ${res.status}`);
        }
        const progress = await res.json();
        updateColonyMap(progress.completed || [], progress.assigned || []);
    } catch (err) {
        console.error("No s'ha pogut carregar el progrés:", err);
    }
});

function updateColonyMap(completed, assigned) {
    const missions = [1, 2, 3];

    missions.forEach((missionId) => {
        // Busca l'element per data-mission="1" o per id="building-1"
        const el =
            document.querySelector(`[data-mission="${missionId}"]`) ||
            document.getElementById(`building-${missionId}`);

        if (!el) return;

        const isCompleted = completed.includes(missionId);
        const isAssigned = assigned.includes(missionId);
        // La missió 1 sempre està disponible; la resta es desbloquegen en completar l'anterior o si el professor l'assigna
        const isAvailable =
            missionId === 1 || completed.includes(missionId - 1) || isAssigned;

        // Neteja estats previs
        el.classList.remove("locked", "available", "completed", "assigned");

        if (isCompleted) {
            el.classList.add("completed");
        } else if (isAvailable) {
            el.classList.add("available");
        } else {
            el.classList.add("locked");
        }

        if (isAssigned) {
            el.classList.add("assigned");
            el.title = "Reforç assignat pel professor";
        }

        // Navegació cap al repte corresponent si no està bloquejat
        el.addEventListener("click", () => {
            if (isCompleted || isAvailable) {
                window.location.href = `/challenge/${missionId}`;
            } else {
                alert("Completa la missió anterior per desbloquejar aquest edifici.");
            }
        });
    });
}