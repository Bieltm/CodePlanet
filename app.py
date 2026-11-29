import os
import re
import secrets
import sqlite3
from datetime import timedelta
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(encoding="utf-8-sig")  # ha d'anar abans d'usar AI_API_KEY i SECRET_KEY

from flask import Flask, render_template, request, jsonify, session, redirect
from database import get_db, init_db, close_db, normalitzar_nom
from ai import generate_hint

FINAL_LEVEL = 2  # nivells 0, 1 i 2 a totes les missions


def secret_key():
    """SECRET_KEY del .env; si falta, se'n genera una de segura i es desa al .env."""
    key = os.environ.get("SECRET_KEY")
    if not key:
        key = secrets.token_hex(32)
        env = Path(__file__).resolve().parent / ".env"
        text = env.read_text(encoding="utf-8-sig") if env.exists() else ""
        with env.open("a", encoding="utf-8") as f:
            f.write(("\n" if text and not text.endswith("\n") else "") + f"SECRET_KEY={key}\n")
        os.environ["SECRET_KEY"] = key
    return key


app = Flask(__name__)
app.config.update(
    SECRET_KEY=secret_key(),
    PERMANENT_SESSION_LIFETIME=timedelta(days=30),
    SESSION_COOKIE_SAMESITE="Lax",
)
app.teardown_appcontext(close_db)

with app.app_context():
    init_db()


def current_student():
    sid = session.get("student_id")
    if sid is None:
        return None
    row = get_db().execute(
        "SELECT id, name, class_name, student_code FROM students WHERE id=?", (sid,)
    ).fetchone()
    if row is None:
        session.clear()
    return row


@app.get("/")
def index():
    if current_student():
        return redirect("/colony")
    return render_template("index.html")


@app.get("/colony")
def colony():
    if not current_student():
        return redirect("/")
    return render_template("colony.html")


@app.get("/challenge/<int:mission_id>")
def challenge(mission_id):
    student = current_student()
    if not student:
        return redirect("/")
    passed = progress_for(student["id"])["completed_levels"].get(mission_id, [])
    return render_template("challenge.html", mission_id=mission_id, student_id=student["id"],
                           completed_levels=passed)


@app.get("/teacher")
def teacher():
    return render_template("teacher.html")


def payload():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


def error(message, status=400):
    return jsonify(error=message), status


def exists(table, identifier):
    # table només rep noms constants definits al servidor.
    return get_db().execute(
        f"SELECT 1 FROM {table} WHERE id=?", (identifier,)
    ).fetchone() is not None


CODE_RE = re.compile(r"[A-Za-z0-9_-]{3,32}")


@app.post("/api/login")
def login():
    d = payload()
    name, code = d.get("name"), d.get("student_code")
    clean = " ".join(name.split()) if isinstance(name, str) else ""
    if not clean or len(clean) > 60:
        return error("El nom és obligatori (màxim 60 caràcters)")
    if not isinstance(code, str) or not CODE_RE.fullmatch(code.strip()):
        return error("L'ID ha de tenir entre 3 i 32 caràcters (lletres, números, - o _)")
    class_name = d.get("class_name")
    clean_class = " ".join(class_name.split()) if isinstance(class_name, str) else ""
    if not clean_class or len(clean_class) > 60:
        return error("La classe és obligatòria (màxim 60 caràcters)")
    code, norm = code.strip().casefold(), normalitzar_nom(clean)
    db = get_db()
    find = "SELECT id, name, class_name, name_norm FROM students WHERE student_code=?"
    row = db.execute(find, (code,)).fetchone()
    created = row is None
    if created:
        try:
            cur = db.execute(
                "INSERT INTO students (name, class_name, student_code, name_norm) VALUES (?, ?, ?, ?)",
                (clean, clean_class, code, norm),
            )
            db.commit()
            student_id, shown = cur.lastrowid, clean
        except sqlite3.IntegrityError:  # algú ha registrat el mateix ID just ara
            db.rollback()
            row, created = db.execute(find, (code,)).fetchone(), False
    if not created:
        if row["name_norm"] != norm:
            return error("Aquest ID ja pertany a un altre alumne. Revisa el nom o tria un altre ID.", 403)
        if row["class_name"] != clean_class:
            db.execute("UPDATE students SET class_name=? WHERE id=?", (clean_class, row["id"]))
            db.commit()
        student_id, shown = row["id"], row["name"]
    session.clear()
    session["student_id"] = student_id
    session.permanent = True
    return jsonify(student_id=student_id, name=shown, class_name=clean_class,
                   student_code=code, created=created), (201 if created else 200)


@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(ok=True)


@app.get("/api/me")
def me():
    student = current_student()
    if not student:
        return error("Cal iniciar sessió", 401)
    return jsonify(student=dict(student), **progress_for(student["id"]))


def acting_student(d):
    """L'alumne que actua és el de la sessió; si el client envia student_id, ha de coincidir."""
    student = current_student()
    if not student:
        return None, error("Cal iniciar sessió", 401)
    s = d.get("student_id", student["id"])
    if s != student["id"]:
        return None, error("L'alumne no coincideix amb la sessió", 403)
    return student["id"], None


@app.post("/api/students")
def register():
    d = payload()
    name, group = d.get("name"), d.get("class_name")
    if not all(isinstance(v, str) and v.strip() for v in (name, group)):
        return error("Nom i classe obligatoris")
    db = get_db()
    cur = db.execute(
        "INSERT INTO students (name, class_name, name_norm) VALUES (?, ?, ?)",
        (name.strip(), " ".join(group.split()), normalitzar_nom(name)),
    )
    db.commit()
    return jsonify(student_id=cur.lastrowid), 201


@app.get("/api/missions")
def missions():
    rows = get_db().execute("SELECT * FROM missions ORDER BY id")
    return jsonify([dict(r) for r in rows])


ERRORS = {
    "WRONG_ORDER",
    "INDEX_OUT_OF_BOUNDS",
    "INFINITE_LOOP",
    "INCOMPLETE_TRAVERSAL",
    "WRONG_CONDITION",
    "INVALID_PARAMETER",
    "INVALID_BUILDING",
    "MISSING_CONNECTION",
    "INSUFFICIENT_ENERGY",
    "OVERHEAT",
    "MISSING_ACTIVATION",
    "INVALID_LIGHT",
    "WRONG_LIGHTS",
}

MESSAGE_MAX = 1000
RECIPIENT_TYPES = {"student", "class", "all"}


def ids(d):
    return d.get("student_id"), d.get("mission_id")


def valid_ids(s, m):
    return type(s) is int and type(m) is int


def completed_missions(student_id):
    """Missió superada després del seu últim reinici (si n'hi ha)."""
    rows = get_db().execute(
        """SELECT a.mission_id FROM attempts a
           WHERE a.student_id=? AND a.success=1 AND a.level=?
             AND a.id > COALESCE((
                 SELECT r.attempt_id FROM mission_resets r
                 WHERE r.student_id=a.student_id AND r.mission_id=a.mission_id
                 ORDER BY r.id DESC LIMIT 1
             ), 0)
           ORDER BY a.mission_id""",
        (student_id, FINAL_LEVEL),
    )
    return [r[0] for r in rows]


def message_recipients(d):
    """(ids destinataris, valor del destinatari, error) per a un missatge."""
    kind = d.get("recipient_type")
    if kind not in RECIPIENT_TYPES:
        return None, None, error("Tipus de destinatari invàlid")
    db = get_db()
    if kind == "student":
        sid = d.get("student_id")
        if type(sid) is not int or not exists("students", sid):
            return None, None, error("Alumne inexistent", 404)
        return [sid], sid, None
    if kind == "class":
        cls = d.get("class_name")
        if not isinstance(cls, str) or not cls.strip():
            return None, None, error("Classe obligatòria")
        target = normalitzar_nom(cls)
        rows = db.execute("SELECT id, class_name FROM students").fetchall()
        matched = [r for r in rows if normalitzar_nom(r["class_name"]) == target]
        if not matched:
            return None, None, error("Classe inexistent", 404)
        return [r["id"] for r in matched], matched[0]["class_name"], None
    rows = db.execute("SELECT id FROM students").fetchall()
    return [r[0] for r in rows], None, None


def addressed_to(row, student):
    return (
        row["recipient_type"] == "all"
        or (row["recipient_type"] == "student" and row["student_id"] == student["id"])
        or (row["recipient_type"] == "class"
            and normalitzar_nom(row["class_name"] or "") == normalitzar_nom(student["class_name"] or ""))
    )


@app.post("/api/attempts")
def attempt():
    d = payload()
    s, fail = acting_student(d)
    if fail:
        return fail
    m = d.get("mission_id")
    ok, err = d.get("success"), d.get("error_type")
    level = d.get("level", 0)
    if not valid_ids(s, m) or type(ok) is not bool or type(level) is not int or not 0 <= level <= FINAL_LEVEL:
        return error("Identificadors o success invàlids")
    if (ok and err is not None) or (
        not ok and (not isinstance(err, str) or err not in ERRORS)
    ):
        return error("Tipus d'error invàlid")
    if not exists("students", s) or not exists("missions", m):
        return error("Alumne o missió inexistent", 404)
    db = get_db()
    cur = db.execute(
        """INSERT INTO attempts (student_id, mission_id, success, level, error_type)
           VALUES (?, ?, ?, ?, ?)""",
        (s, m, int(ok), level, err),
    )
    if ok:  # la recomanació / reforç ja s'ha complert
        db.execute("DELETE FROM assignments WHERE student_id=? AND mission_id=?", (s, m))
    db.commit()
    return jsonify(attempt_id=cur.lastrowid), 201


def progress_for(student_id):
    db = get_db()
    assigned = db.execute(
        """SELECT mission_id FROM assignments
           WHERE student_id=? ORDER BY mission_id""",
        (student_id,),
    )
    levels = get_db().execute(
        """SELECT a.mission_id, a.level FROM attempts a
           WHERE a.student_id=? AND a.success=1
             AND a.id > COALESCE((
                 SELECT r.attempt_id FROM mission_resets r
                 WHERE r.student_id=a.student_id AND r.mission_id=a.mission_id
                 ORDER BY r.id DESC LIMIT 1), 0)
           GROUP BY a.mission_id, a.level ORDER BY a.mission_id, a.level""",
        (student_id,),
    )
    passed = {}
    for r in levels:
        passed.setdefault(r["mission_id"], []).append(r["level"])
    return dict(completed=completed_missions(student_id), assigned=[r[0] for r in assigned],
                completed_levels=passed)


@app.get("/api/progress/<int:student_id>")
def progress(student_id):
    if not exists("students", student_id):
        return error("Alumne inexistent", 404)
    return jsonify(progress_for(student_id))


@app.post("/api/assignments")
def assign():
    s, m = ids(payload())
    if not valid_ids(s, m):
        return error("Identificadors invàlids")
    if not exists("students", s) or not exists("missions", m):
        return error("Alumne o missió inexistent", 404)
    db = get_db()
    db.execute("INSERT OR IGNORE INTO assignments VALUES (?, ?)", (s, m))
    db.commit()
    return jsonify(assigned=True), 201


@app.post("/api/messages")
def send_message():
    d = payload()
    body = d.get("body")
    if not isinstance(body, str) or not body.strip() or len(body.strip()) > MESSAGE_MAX:
        return error(f"El missatge és obligatori (màxim {MESSAGE_MAX} caràcters)")
    body = body.strip()
    mission_id = d.get("mission_id")
    if mission_id is not None:
        if type(mission_id) is not int or not exists("missions", mission_id):
            return error("Activitat inexistent", 404)
    recipients, recipient_value, fail = message_recipients(d)
    if fail:
        return fail
    kind = d["recipient_type"]
    db = get_db()
    cur = db.execute(
        """INSERT INTO messages (recipient_type, student_id, class_name,
           mission_id, body, recipient_count) VALUES (?, ?, ?, ?, ?, ?)""",
        (kind,
         recipient_value if kind == "student" else None,
         recipient_value if kind == "class" else None,
         mission_id, body, len(recipients)),
    )
    mid = cur.lastrowid
    if mission_id is not None:
        for sid in recipients:
            db.execute("INSERT OR IGNORE INTO assignments VALUES (?, ?)", (sid, mission_id))
            last = db.execute(
                """SELECT COALESCE(MAX(id), 0) AS last_id FROM attempts
                   WHERE student_id=? AND mission_id=?""",
                (sid, mission_id),
            ).fetchone()["last_id"]
            if mission_id in completed_missions(sid):
                db.execute(
                    """INSERT INTO mission_resets (student_id, mission_id, message_id, attempt_id)
                       VALUES (?, ?, ?, ?)""",
                    (sid, mission_id, mid, last),
                )
    db.commit()
    return jsonify(message_id=mid, recipients=len(recipients)), 201


@app.get("/api/messages")
def student_messages():
    student = current_student()
    if not student:
        return error("Cal iniciar sessió", 401)
    rows = get_db().execute(
        """SELECT m.id, m.body, m.created_at, m.mission_id,
                  m.recipient_type, m.student_id, m.class_name,
                  mi.title AS mission_title, r.read_at
           FROM messages m
           LEFT JOIN missions mi ON mi.id=m.mission_id
           LEFT JOIN message_reads r ON r.message_id=m.id AND r.student_id=?
           ORDER BY m.id DESC LIMIT 100""",
        (student["id"],),
    )
    return jsonify([
        dict(id=r["id"], body=r["body"], created_at=r["created_at"],
             mission_id=r["mission_id"], mission_title=r["mission_title"],
             read=r["read_at"] is not None)
        for r in rows if addressed_to(r, student)
    ])


@app.post("/api/messages/<int:message_id>/read")
def read_message(message_id):
    student = current_student()
    if not student:
        return error("Cal iniciar sessió", 401)
    db = get_db()
    row = db.execute(
        "SELECT recipient_type, student_id, class_name FROM messages WHERE id=?", (message_id,)
    ).fetchone()
    if row is None:
        return error("Missatge inexistent", 404)
    if not addressed_to(row, student):
        return error("Aquest missatge no és per a tu", 403)
    db.execute(
        "INSERT OR IGNORE INTO message_reads (message_id, student_id) VALUES (?, ?)",
        (message_id, student["id"]),
    )
    db.commit()
    return jsonify(ok=True)


@app.get("/api/teacher/messages")
def sent_messages():
    rows = get_db().execute(
        """SELECT m.id, m.body, m.created_at, m.recipient_type, m.student_id,
                  m.class_name, s.name AS student_name, m.mission_id,
                  mi.title AS mission_title, m.recipient_count,
                  COUNT(r.student_id) AS read_count
           FROM messages m
           LEFT JOIN students s ON s.id=m.student_id
           LEFT JOIN missions mi ON mi.id=m.mission_id
           LEFT JOIN message_reads r ON r.message_id=m.id
           GROUP BY m.id ORDER BY m.id DESC LIMIT 100"""
    )
    out = []
    for r in rows:
        d = dict(r)
        if d["recipient_type"] == "student":
            d["recipient_label"] = d["student_name"] or f"Alumne {d['student_id']}"
        elif d["recipient_type"] == "class":
            d["recipient_label"] = f"Classe {d['class_name']}"
        else:
            d["recipient_label"] = "Tots els alumnes"
        out.append(d)
    return jsonify(out)


@app.get("/api/teacher/recipients")
def teacher_recipients():
    db = get_db()
    students = db.execute(
        "SELECT id, name, student_code, class_name FROM students ORDER BY name, id"
    )
    classes = db.execute("SELECT DISTINCT class_name FROM students ORDER BY class_name")
    return jsonify(
        students=[dict(r) for r in students],
        classes=[r[0] for r in classes],
    )


@app.get("/api/teacher/stats")
def stats():
    db = get_db()
    cls = request.args.get("class_name", "").strip()
    sf = " WHERE s.class_name=?" if cls else ""
    sp = (cls,) if cls else ()
    students = db.execute(
        f"""SELECT s.id, s.name, s.student_code, s.class_name,
           COUNT(DISTINCT CASE WHEN a.success=1 AND a.level=2 AND a.id > COALESCE((
               SELECT r.attempt_id FROM mission_resets r
               WHERE r.student_id=a.student_id AND r.mission_id=a.mission_id
               ORDER BY r.id DESC LIMIT 1), 0)
               THEN a.mission_id END) AS completed,
           COUNT(CASE WHEN a.success=0 THEN 1 END) AS failed_attempts
           FROM students s LEFT JOIN attempts a ON a.student_id=s.id
           {sf} GROUP BY s.id ORDER BY s.id""", sp
    )
    errors = db.execute(
        f"""SELECT a.mission_id, a.error_type,
           COUNT(*) AS attempts, COUNT(DISTINCT a.student_id) AS students
           FROM attempts a JOIN students s ON s.id=a.student_id
           WHERE a.success=0 {"AND s.class_name=?" if cls else ""}
           GROUP BY a.mission_id, a.error_type ORDER BY students DESC""", sp
    )
    top_ai = db.execute(
        f"""SELECT h.mission_id, h.error_type,
           COUNT(*) AS queries, COUNT(DISTINCT h.student_id) AS students
           FROM hints h JOIN students s ON s.id=h.student_id
           {sf} GROUP BY h.mission_id, h.error_type
           ORDER BY queries DESC, students DESC LIMIT 10""", sp
    )
    recent = db.execute(
        f"""SELECT h.id, h.created_at, s.id AS student_id, s.name AS student_name,
           s.student_code, s.class_name, h.mission_id, h.error_type, h.student_question,
           h.hint_text, h.hypothesis, h.source
           FROM hints h JOIN students s ON s.id=h.student_id
           {sf} ORDER BY h.id DESC LIMIT 20""", sp
    )
    classes = db.execute(
        "SELECT DISTINCT class_name FROM students ORDER BY class_name"
    )
    return jsonify(
        students=[dict(r) for r in students],
        errors=[dict(r) for r in errors],
        top_ai_errors=[dict(r) for r in top_ai],
        recent_ai_logs=[dict(r) for r in recent],
        classes=[r[0] for r in classes],
    )


@app.post("/api/hint")
def hint():
    d = payload()
    s, fail = acting_student(d)
    if fail:
        return fail
    m = d.get("mission_id")
    options = d.get("selected_options", [])
    current_error = d.get("error_type")
    question = d.get("student_question")

    if not valid_ids(s, m):
        return error("Identificadors invàlids")
    # Els simuladors envien l'error en minúscules (p. ex. out_of_range),
    # així que aquí s'accepta qualsevol identificador curt i net.
    if current_error is not None and not (
        isinstance(current_error, str)
        and re.fullmatch(r"[A-Za-z_]{1,40}", current_error)
    ):
        return error("Tipus d'error invàlid")
    if not isinstance(options, (list, dict)):
        options = []
    question = question.strip()[:300] if isinstance(question, str) else ""
    question = question or None
    if not exists("students", s) or not exists("missions", m):
        return error("Alumne o missió inexistent", 404)

    db = get_db()
    mission = db.execute(
        "SELECT title, concept FROM missions WHERE id=?", (m,)
    ).fetchone()
    prev_rows = db.execute(
        """SELECT error_type FROM attempts
           WHERE student_id=? AND mission_id=? AND success=0
           ORDER BY id DESC LIMIT 5""",
        (s, m),
    ).fetchall()
    previous_errors = [r["error_type"] for r in prev_rows if r["error_type"]]

    result = generate_hint(
        mission["title"],
        mission["concept"],
        options,
        previous_errors,
        current_error,
        question,
    )
    db.execute(
        """INSERT INTO hints (student_id, mission_id, error_type,
           student_question, hint_text, hypothesis, source)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (s, m, current_error, question, result["hint"],
         result["hypothesis"], result["source"]),
    )
    db.commit()
    return jsonify(result), 200


if __name__ == "__main__":
    app.run(debug=True)
