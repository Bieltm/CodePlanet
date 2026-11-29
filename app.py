import re

from dotenv import load_dotenv

load_dotenv(encoding="utf-8-sig")  # ha d'anar abans d'usar AI_API_KEY

from flask import Flask, render_template, request, jsonify
from database import get_db, init_db, close_db
from ai import generate_hint

app = Flask(__name__)
app.teardown_appcontext(close_db)

with app.app_context():
    init_db()


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/colony")
def colony():
    return render_template("colony.html")


@app.get("/challenge/<int:mission_id>")
def challenge(mission_id):
    return render_template("challenge.html", mission_id=mission_id)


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


@app.post("/api/students")
def register():
    d = payload()
    name, group = d.get("name"), d.get("class_name")
    if not all(isinstance(v, str) and v.strip() for v in (name, group)):
        return error("Nom i classe obligatoris")
    db = get_db()
    cur = db.execute(
        "INSERT INTO students (name, class_name) VALUES (?, ?)",
        (name.strip(), group.strip()),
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
}


def ids(d):
    return d.get("student_id"), d.get("mission_id")


def valid_ids(s, m):
    return type(s) is int and type(m) is int


@app.post("/api/attempts")
def attempt():
    d = payload()
    s, m = ids(d)
    ok, err = d.get("success"), d.get("error_type")
    if not valid_ids(s, m) or type(ok) is not bool:
        return error("Identificadors o success invàlids")
    if (ok and err is not None) or (
        not ok and (not isinstance(err, str) or err not in ERRORS)
    ):
        return error("Tipus d'error invàlid")
    if not exists("students", s) or not exists("missions", m):
        return error("Alumne o missió inexistent", 404)
    db = get_db()
    cur = db.execute(
        """INSERT INTO attempts (student_id, mission_id, success, error_type)
           VALUES (?, ?, ?, ?)""",
        (s, m, int(ok), err),
    )
    db.commit()
    return jsonify(attempt_id=cur.lastrowid), 201


@app.get("/api/progress/<int:student_id>")
def progress(student_id):
    if not exists("students", student_id):
        return error("Alumne inexistent", 404)
    db = get_db()
    done = db.execute(
        """SELECT DISTINCT mission_id FROM attempts
           WHERE student_id=? AND success=1 ORDER BY mission_id""",
        (student_id,),
    )
    assigned = db.execute(
        """SELECT mission_id FROM assignments
           WHERE student_id=? ORDER BY mission_id""",
        (student_id,),
    )
    return jsonify(
        completed=[r[0] for r in done],
        assigned=[r[0] for r in assigned],
    )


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


@app.get("/api/teacher/stats")
def stats():
    db = get_db()
    cls = request.args.get("class_name", "").strip()
    sf = " WHERE s.class_name=?" if cls else ""
    sp = (cls,) if cls else ()
    students = db.execute(
        f"""SELECT s.id, s.name, s.class_name,
           COUNT(DISTINCT CASE WHEN a.success=1 THEN a.mission_id END) AS completed,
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
           s.class_name, h.mission_id, h.error_type, h.student_question,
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
    s, m = ids(d)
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
