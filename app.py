import os
import re
import secrets
import sqlite3
from datetime import timedelta
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(encoding="utf-8-sig")  # ha d'anar abans d'usar AI_API_KEY i SECRET_KEY

from flask import Flask, render_template, request, jsonify, session, redirect
from database import (get_db, init_db, close_db, normalitzar_nom, normalitzar_classe,
                      CANONICAL_A)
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


def current_teacher():
    tid = session.get("teacher_id")
    if tid is None:
        return None
    row = get_db().execute("SELECT id, name FROM teachers WHERE id=?", (tid,)).fetchone()
    if row is None:
        session.clear()
    return row


def teacher_scope():
    """Classes (normalitzades) que porta el professor de la sessió."""
    teacher = current_teacher()
    if teacher is None:
        return None
    rows = get_db().execute(
        "SELECT class_name_norm FROM teacher_classes WHERE teacher_id=? ORDER BY class_name_norm",
        (teacher["id"],),
    ).fetchall()
    return [r["class_name_norm"] for r in rows]


def require_teacher():
    """(professor, àmbit, resposta d'error) per a les APIs docents."""
    teacher = current_teacher()
    if teacher is None:
        return None, None, error("Cal iniciar sessió com a professor", 401)
    return teacher, teacher_scope(), None


@app.get("/")
def index():
    if current_student():
        return redirect("/colony")
    return render_template("index.html", teacher_logged=bool(current_teacher()))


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
    progress = progress_for(student["id"])
    passed = progress["completed_levels"].get(mission_id, [])
    assigned = progress["assigned_levels"].get(mission_id, [])
    requested = request.args.get("level", type=int)
    if requested not in assigned:
        requested = None
    return render_template("challenge.html", mission_id=mission_id, student_id=student["id"],
                           completed_levels=passed, assigned_levels=assigned,
                           requested_level=requested)


@app.get("/teacher")
def teacher():
    if not current_teacher():
        return redirect("/")
    return render_template("teacher.html", teacher=current_teacher())


@app.get("/teacher/classes")
def teacher_classes_page():
    teacher = current_teacher()
    if not teacher:
        return redirect("/")
    mine = get_db().execute(
        "SELECT class_name FROM teacher_classes WHERE teacher_id=? ORDER BY class_name_norm",
        (teacher["id"],),
    ).fetchall()
    existing = get_db().execute(
        "SELECT DISTINCT class_name FROM students ORDER BY class_name"
    ).fetchall()
    return render_template(
        "teacher-classes.html",
        teacher=teacher,
        my_classes=[r["class_name"] for r in mine],
        existing_classes=[r[0] for r in existing],
    )


def clean_class_name(value):
    """Classe tal com l'escriu l'usuari, amb A/a canonicalitzada a 1rA."""
    if not isinstance(value, str):
        return ""
    name = value.strip()
    return CANONICAL_A if normalitzar_classe(name) == normalitzar_classe("A") else name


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
    raw_class = class_name.strip() if isinstance(class_name, str) else ""
    if not raw_class or len(raw_class) > 60:
        return error("La classe és obligatòria (màxim 60 caràcters)")
    clean_class = clean_class_name(raw_class)
    code, norm = code.strip().casefold(), normalitzar_nom(clean)
    class_norm = normalitzar_classe(clean_class)
    db = get_db()
    find = "SELECT id, name, class_name, name_norm FROM students WHERE student_code=?"
    row = db.execute(find, (code,)).fetchone()
    created = row is None
    if created:
        try:
            cur = db.execute(
                """INSERT INTO students (name, class_name, student_code, name_norm, class_name_norm)
                   VALUES (?, ?, ?, ?, ?)""",
                (clean, clean_class, code, norm, class_norm),
            )
            db.commit()
            student_id, shown = cur.lastrowid, clean
        except sqlite3.IntegrityError:  # algú ha registrat el mateix ID just ara
            db.rollback()
            row, created = db.execute(find, (code,)).fetchone(), False
    if not created:
        if row["name_norm"] != norm:
            return error("Aquest ID ja pertany a un altre alumne. Revisa el nom o tria un altre ID.", 403)
        student_id, shown, shown_class = row["id"], row["name"], row["class_name"]
    else:
        shown_class = clean_class
    session.clear()
    session["student_id"] = student_id
    session.permanent = True
    return jsonify(student_id=student_id, name=shown, class_name=shown_class,
                   student_code=code, created=created), (201 if created else 200)


@app.get("/api/teachers")
def teachers_list():
    rows = get_db().execute("SELECT id, name FROM teachers ORDER BY name, id")
    return jsonify([dict(r) for r in rows])


@app.post("/api/teacher/login")
def teacher_login():
    d = payload()
    tid, password = d.get("teacher_id"), d.get("password")
    if not isinstance(password, str) or not password.strip():
        return error("La contrasenya és obligatòria")
    if type(tid) is not int or not exists("teachers", tid):
        return error("Professor inexistent", 404)
    row = get_db().execute("SELECT id, name FROM teachers WHERE id=?", (tid,)).fetchone()
    session.clear()
    session["teacher_id"] = tid
    session.permanent = True
    return jsonify(teacher_id=row["id"], name=row["name"])


@app.get("/api/teacher/classes")
def get_teacher_classes():
    teacher, scope, fail = require_teacher()
    if fail:
        return fail
    rows = get_db().execute(
        "SELECT class_name FROM teacher_classes WHERE teacher_id=? ORDER BY class_name_norm",
        (teacher["id"],),
    ).fetchall()
    return jsonify(classes=[r["class_name"] for r in rows], scope=scope)


@app.post("/api/teacher/classes")
def save_teacher_classes():
    teacher, _, fail = require_teacher()
    if fail:
        return fail
    raw = payload().get("classes")
    if not isinstance(raw, list):
        return error("Llista de classes invàlida")
    cleaned, seen = [], set()
    for item in raw:
        if not isinstance(item, str):
            continue
        name = clean_class_name(item)
        if not name:
            continue
        if len(name) > 60:
            return error("Cada classe ha de tenir com a màxim 60 caràcters")
        norm = normalitzar_classe(name)
        if norm in seen:
            continue
        seen.add(norm)
        cleaned.append((name, norm))
    if len(cleaned) > 20:
        return error("Màxim 20 classes")
    db = get_db()
    db.execute("DELETE FROM teacher_classes WHERE teacher_id=?", (teacher["id"],))
    db.executemany(
        """INSERT INTO teacher_classes (teacher_id, class_name, class_name_norm)
           VALUES (?, ?, ?)""",
        [(teacher["id"], name, norm) for name, norm in cleaned],
    )
    db.commit()
    return jsonify(classes=[name for name, _ in cleaned])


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
    clean_group = clean_class_name(group)
    db = get_db()
    cur = db.execute(
        """INSERT INTO students (name, class_name, name_norm, class_name_norm)
           VALUES (?, ?, ?, ?)""",
        (name.strip(), clean_group, normalitzar_nom(name), normalitzar_classe(clean_group)),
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


def reset_filter(alias="a"):
    """Condició SQL: intent posterior al reinici que afecta el seu nivell.

    Els reinicis antics (level IS NULL) afectaven tota la missió; els nous
    només afecten el nivell indicat al missatge.
    """
    return f"""{alias}.id > COALESCE((
        SELECT r.attempt_id FROM mission_resets r
        WHERE r.student_id={alias}.student_id AND r.mission_id={alias}.mission_id
          AND (r.level IS NULL OR r.level={alias}.level)
        ORDER BY r.id DESC LIMIT 1
    ), 0)"""


def completed_missions(student_id):
    """Missió superada després del seu últim reinici (si n'hi ha)."""
    rows = get_db().execute(
        f"""SELECT a.mission_id FROM attempts a
            WHERE a.student_id=? AND a.success=1 AND a.level=?
              AND {reset_filter('a')}
            ORDER BY a.mission_id""",
        (student_id, FINAL_LEVEL),
    )
    return [r[0] for r in rows]


def level_completed(student_id, mission_id, level):
    """Cert si aquest nivell concret està superat després del darrer reinici."""
    return get_db().execute(
        f"""SELECT 1 FROM attempts a
            WHERE a.student_id=? AND a.mission_id=? AND a.success=1 AND a.level=?
              AND {reset_filter('a')}
            LIMIT 1""",
        (student_id, mission_id, level),
    ).fetchone() is not None


def message_recipients(d, scope):
    """(ids destinataris, valor del destinatari, error) dins de l'àmbit del professor."""
    kind = d.get("recipient_type")
    if kind not in RECIPIENT_TYPES:
        return None, None, error("Tipus de destinatari invàlid")
    db = get_db()
    if kind == "student":
        sid = d.get("student_id")
        if type(sid) is not int:
            return None, None, error("Alumne inexistent", 404)
        row = db.execute("SELECT class_name_norm FROM students WHERE id=?", (sid,)).fetchone()
        if row is None:
            return None, None, error("Alumne inexistent", 404)
        if row["class_name_norm"] not in scope:
            return None, None, error("Aquest alumne no és de les teves classes", 403)
        return [sid], sid, None
    if kind == "class":
        cls = d.get("class_name")
        if not isinstance(cls, str) or not cls.strip():
            return None, None, error("Classe obligatòria")
        target = normalitzar_classe(clean_class_name(cls))
        if target not in scope:
            return None, None, error("Aquesta classe no és teva", 403)
        rows = db.execute(
            "SELECT id FROM students WHERE class_name_norm=?", (target,)
        ).fetchall()
        if not rows:
            return None, None, error("Cap alumne a aquesta classe", 404)
        return [r["id"] for r in rows], clean_class_name(cls), None
    if not scope:
        return [], None, None
    marks = ",".join("?" for _ in scope)
    rows = db.execute(
        f"SELECT id FROM students WHERE class_name_norm IN ({marks})", scope
    ).fetchall()
    return [r[0] for r in rows], None, None


def teacher_class_map():
    """Classes (normalitzades) de cada professor, per filtrar missatges 'all'."""
    out = {}
    for r in get_db().execute("SELECT teacher_id, class_name_norm FROM teacher_classes"):
        out.setdefault(r["teacher_id"], set()).add(r["class_name_norm"])
    return out


def addressed_to(row, student, all_scope=None):
    if row["recipient_type"] == "all":
        # Els missatges antics sense professor són visibles per a tothom.
        if row["teacher_id"] is None:
            return True
        return normalitzar_classe(student["class_name"] or "") in (all_scope or {}).get(row["teacher_id"], set())
    return (
        (row["recipient_type"] == "student" and row["student_id"] == student["id"])
        or (row["recipient_type"] == "class"
            and normalitzar_classe(row["class_name"] or "")
                == normalitzar_classe(student["class_name"] or ""))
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
    if ok:  # la recomanació / reforç d'aquest nivell ja s'ha complert
        db.execute(
            "DELETE FROM assignments WHERE student_id=? AND mission_id=? AND level=?",
            (s, m, level),
        )
    db.commit()
    return jsonify(attempt_id=cur.lastrowid), 201


def progress_for(student_id):
    db = get_db()
    assigned_rows = db.execute(
        """SELECT mission_id, level FROM assignments
           WHERE student_id=? ORDER BY mission_id, level""",
        (student_id,),
    ).fetchall()
    levels = db.execute(
        f"""SELECT a.mission_id, a.level FROM attempts a
            WHERE a.student_id=? AND a.success=1 AND {reset_filter('a')}
            GROUP BY a.mission_id, a.level ORDER BY a.mission_id, a.level""",
        (student_id,),
    )
    passed = {}
    for r in levels:
        passed.setdefault(r["mission_id"], []).append(r["level"])
    assigned_levels = {}
    for r in assigned_rows:
        assigned_levels.setdefault(r["mission_id"], []).append(r["level"])
    return dict(
        completed=completed_missions(student_id),
        assigned=list(dict.fromkeys(r["mission_id"] for r in assigned_rows)),
        assigned_levels=assigned_levels,
        completed_levels=passed,
    )


@app.get("/api/progress/<int:student_id>")
def progress(student_id):
    if not exists("students", student_id):
        return error("Alumne inexistent", 404)
    return jsonify(progress_for(student_id))


@app.post("/api/assignments")
def assign():
    teacher, scope, fail = require_teacher()
    if fail:
        return fail
    s, m = ids(payload())
    if not valid_ids(s, m):
        return error("Identificadors invàlids")
    if not exists("students", s) or not exists("missions", m):
        return error("Alumne o missió inexistent", 404)
    db = get_db()
    row = db.execute("SELECT class_name_norm FROM students WHERE id=?", (s,)).fetchone()
    if row["class_name_norm"] not in scope:
        return error("Aquest alumne no és de les teves classes", 403)
    db.execute(
        "INSERT OR IGNORE INTO assignments (student_id, mission_id, level) VALUES (?, ?, 0)",
        (s, m),
    )
    db.commit()
    return jsonify(assigned=True), 201


@app.post("/api/messages")
def send_message():
    teacher, scope, fail = require_teacher()
    if fail:
        return fail
    d = payload()
    body = d.get("body")
    if not isinstance(body, str) or not body.strip() or len(body.strip()) > MESSAGE_MAX:
        return error(f"El missatge és obligatori (màxim {MESSAGE_MAX} caràcters)")
    body = body.strip()
    mission_id = d.get("mission_id")
    level = None
    if mission_id is not None:
        if type(mission_id) is not int or not exists("missions", mission_id):
            return error("Activitat inexistent", 404)
        level = d.get("level", 0)
        if type(level) is not int or not 0 <= level <= FINAL_LEVEL:
            return error("Nivell invàlid")
    recipients, recipient_value, fail = message_recipients(d, scope)
    if fail:
        return fail
    kind = d["recipient_type"]
    db = get_db()
    cur = db.execute(
        """INSERT INTO messages (recipient_type, student_id, class_name,
           mission_id, level, body, recipient_count, teacher_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (kind,
         recipient_value if kind == "student" else None,
         recipient_value if kind == "class" else None,
         mission_id, level, body, len(recipients), teacher["id"]),
    )
    mid = cur.lastrowid
    if mission_id is not None:
        for sid in recipients:
            db.execute(
                """INSERT OR IGNORE INTO assignments (student_id, mission_id, level)
                   VALUES (?, ?, ?)""",
                (sid, mission_id, level),
            )
            if level_completed(sid, mission_id, level):
                last = db.execute(
                    """SELECT COALESCE(MAX(id), 0) AS last_id FROM attempts
                       WHERE student_id=? AND mission_id=? AND level=?""",
                    (sid, mission_id, level),
                ).fetchone()["last_id"]
                db.execute(
                    """INSERT INTO mission_resets
                       (student_id, mission_id, message_id, attempt_id, level)
                       VALUES (?, ?, ?, ?, ?)""",
                    (sid, mission_id, mid, last, level),
                )
    db.commit()
    return jsonify(message_id=mid, recipients=len(recipients)), 201


@app.get("/api/messages")
def student_messages():
    student = current_student()
    if not student:
        return error("Cal iniciar sessió", 401)
    rows = get_db().execute(
        """SELECT m.id, m.body, m.created_at, m.mission_id, m.level,
                  m.recipient_type, m.student_id, m.class_name, m.teacher_id,
                  mi.title AS mission_title, r.read_at
           FROM messages m
           LEFT JOIN missions mi ON mi.id=m.mission_id
           LEFT JOIN message_reads r ON r.message_id=m.id AND r.student_id=?
           ORDER BY m.id DESC LIMIT 100""",
        (student["id"],),
    )
    allowed = teacher_class_map()
    return jsonify([
        dict(id=r["id"], body=r["body"], created_at=r["created_at"],
             mission_id=r["mission_id"], mission_title=r["mission_title"],
              level=r["level"],
             read=r["read_at"] is not None)
        for r in rows if addressed_to(r, student, allowed)
    ])


@app.post("/api/messages/<int:message_id>/read")
def read_message(message_id):
    student = current_student()
    if not student:
        return error("Cal iniciar sessió", 401)
    db = get_db()
    row = db.execute(
        """SELECT recipient_type, student_id, class_name, teacher_id FROM messages
           WHERE id=?""", (message_id,)
    ).fetchone()
    if row is None:
        return error("Missatge inexistent", 404)
    if not addressed_to(row, student, teacher_class_map()):
        return error("Aquest missatge no és per a tu", 403)
    db.execute(
        "INSERT OR IGNORE INTO message_reads (message_id, student_id) VALUES (?, ?)",
        (message_id, student["id"]),
    )
    db.commit()
    return jsonify(ok=True)


@app.get("/api/teacher/messages")
def sent_messages():
    teacher, _, fail = require_teacher()
    if fail:
        return fail
    rows = get_db().execute(
        """SELECT m.id, m.body, m.created_at, m.recipient_type, m.student_id,
                  m.class_name, s.name AS student_name, m.mission_id, m.level,
                  mi.title AS mission_title, m.recipient_count,
                  COUNT(r.student_id) AS read_count
           FROM messages m
           LEFT JOIN students s ON s.id=m.student_id
           LEFT JOIN missions mi ON mi.id=m.mission_id
           LEFT JOIN message_reads r ON r.message_id=m.id
           WHERE m.teacher_id=? OR m.teacher_id IS NULL
           GROUP BY m.id ORDER BY m.id DESC LIMIT 100""",
        (teacher["id"],),
    )
    out = []
    for r in rows:
        d = dict(r)
        if d["recipient_type"] == "student":
            d["recipient_label"] = d["student_name"] or f"Alumne {d['student_id']}"
        elif d["recipient_type"] == "class":
            d["recipient_label"] = f"Classe {d['class_name']}"
        else:
            d["recipient_label"] = "Tots els meus alumnes"
        out.append(d)
    return jsonify(out)


@app.get("/api/teacher/recipients")
def teacher_recipients():
    teacher, scope, fail = require_teacher()
    if fail:
        return fail
    db = get_db()
    students, own_classes = [], []
    if scope:
        marks = ",".join("?" for _ in scope)
        students = db.execute(
            f"""SELECT id, name, student_code, class_name FROM students
                WHERE class_name_norm IN ({marks}) ORDER BY name, id""",
            scope,
        ).fetchall()
        own_classes = db.execute(
            "SELECT class_name FROM teacher_classes WHERE teacher_id=? ORDER BY class_name_norm",
            (teacher["id"],),
        ).fetchall()
    return jsonify(
        students=[dict(r) for r in students],
        classes=[r["class_name"] for r in own_classes],
    )


@app.get("/api/teacher/stats")
def stats():
    teacher, scope, fail = require_teacher()
    if fail:
        return fail
    db = get_db()
    own = db.execute(
        "SELECT class_name FROM teacher_classes WHERE teacher_id=? ORDER BY class_name_norm",
        (teacher["id"],),
    ).fetchall()
    class_names = [r["class_name"] for r in own]
    if not scope:
        return jsonify(students=[], errors=[], top_ai_errors=[], recent_ai_logs=[],
                       classes=class_names)

    requested = request.args.get("class_name", "").strip()
    selected = normalitzar_classe(requested) if requested else None
    if selected is not None and selected not in scope:
        selected = None
    marks = ",".join("?" for _ in scope)
    condition = f"s.class_name_norm IN ({marks})"
    params = list(scope)
    if selected:
        condition += " AND s.class_name_norm = ?"
        params.append(selected)

    students = db.execute(
        f"""SELECT s.id, s.name, s.student_code, s.class_name,
           COUNT(DISTINCT CASE WHEN a.success=1 AND a.level=2 AND {reset_filter('a')}
               THEN a.mission_id END) AS completed,
           COUNT(CASE WHEN a.success=0 THEN 1 END) AS failed_attempts
           FROM students s LEFT JOIN attempts a ON a.student_id=s.id
           WHERE {condition} GROUP BY s.id ORDER BY s.id""", params
    )
    errors = db.execute(
        f"""SELECT a.mission_id, a.error_type,
           COUNT(*) AS attempts, COUNT(DISTINCT a.student_id) AS students
           FROM attempts a JOIN students s ON s.id=a.student_id
           WHERE a.success=0 AND ({condition})
           GROUP BY a.mission_id, a.error_type ORDER BY students DESC""", params
    )
    top_ai = db.execute(
        f"""SELECT h.mission_id, h.error_type,
           COUNT(*) AS queries, COUNT(DISTINCT h.student_id) AS students
           FROM hints h JOIN students s ON s.id=h.student_id
           WHERE {condition} GROUP BY h.mission_id, h.error_type
           ORDER BY queries DESC, students DESC LIMIT 10""", params
    )
    recent = db.execute(
        f"""SELECT h.id, h.created_at, s.id AS student_id, s.name AS student_name,
           s.student_code, s.class_name, h.mission_id, h.error_type, h.student_question,
           h.hint_text, h.hypothesis, h.source
           FROM hints h JOIN students s ON s.id=h.student_id
           WHERE {condition} ORDER BY h.id DESC LIMIT 20""", params
    )
    return jsonify(
        students=[dict(r) for r in students],
        errors=[dict(r) for r in errors],
        top_ai_errors=[dict(r) for r in top_ai],
        recent_ai_logs=[dict(r) for r in recent],
        classes=class_names,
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
