import sqlite3
from pathlib import Path
from flask import g

ROOT = Path(__file__).resolve().parent


def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(ROOT / "codeplanet.db")
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys = ON")
    return g.db


def normalitzar_nom(nom):
    return " ".join(nom.split()).casefold()


def normalitzar_classe(nom):
    """Comparació de classes: ignora espais i majúscules (1rA = 1r A = 1R  A)."""
    return "".join(nom.split()).casefold()


CANONICAL_A = "1rA"
MIGRATION_A_KEY = "class_a_to_1ra"


def init_db():
    db = get_db()
    db.executescript((ROOT / "schema.sql").read_text(encoding="utf-8"))
    # Columnes noves sense modificar les dades existents.
    cols = {r["name"] for r in db.execute("PRAGMA table_info(students)")}
    for col in ("student_code", "name_norm", "class_name_norm"):  # noms constants
        if col not in cols:
            db.execute(f"ALTER TABLE students ADD COLUMN {col} TEXT")
    for r in db.execute("SELECT id, name FROM students WHERE name_norm IS NULL").fetchall():
        db.execute("UPDATE students SET name_norm=? WHERE id=?", (normalitzar_nom(r["name"] or ""), r["id"]))
    # Els intents anteriors als nivells es consideren superats al darrer nivell.
    attempt_cols = {r["name"] for r in db.execute("PRAGMA table_info(attempts)")}
    if "level" not in attempt_cols:
        db.execute("ALTER TABLE attempts ADD COLUMN level INTEGER NOT NULL DEFAULT 0")
        db.execute("UPDATE attempts SET level=2 WHERE success=1")
    # Recalculeu la norma de classe amb la nova regla (espais i case ignorats).
    for r in db.execute("SELECT id, class_name FROM students").fetchall():
        db.execute("UPDATE students SET class_name_norm=? WHERE id=?",
                   (normalitzar_classe(r["class_name"] or ""), r["id"]))
    for tc in db.execute(
        "SELECT rowid AS rid, teacher_id, class_name, class_name_norm FROM teacher_classes"
    ).fetchall():
        want = normalitzar_classe(tc["class_name"] or "")
        if tc["class_name_norm"] != want:
            db.execute(
                "DELETE FROM teacher_classes WHERE teacher_id=? AND class_name_norm=? AND rowid<>?",
                (tc["teacher_id"], want, tc["rid"]),
            )
            db.execute("UPDATE teacher_classes SET class_name_norm=? WHERE rowid=?", (want, tc["rid"]))
    msg_cols = {r["name"] for r in db.execute("PRAGMA table_info(messages)")}
    if "teacher_id" not in msg_cols:
        db.execute("ALTER TABLE messages ADD COLUMN teacher_id INTEGER")
    if "level" not in msg_cols:
        db.execute("ALTER TABLE messages ADD COLUMN level INTEGER")
    reset_cols = {r["name"] for r in db.execute("PRAGMA table_info(mission_resets)")}
    if "level" not in reset_cols:
        # NULL = reinici antic de tota la missió; els nous reinicis tenen nivel explícit.
        db.execute("ALTER TABLE mission_resets ADD COLUMN level INTEGER")

    # Les recomanacions passen a ser per nivell. SQLite no permet canviar la PK,
    # així que reconstruïm la taula conservant les files existents (nivell 0).
    assign_cols = {r["name"] for r in db.execute("PRAGMA table_info(assignments)")}
    if "level" not in assign_cols:
        old = db.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='assignments_old'"
        ).fetchone()
        if old:
            db.execute("DROP TABLE assignments_old")
        db.execute("ALTER TABLE assignments RENAME TO assignments_old")
        db.execute(
            """CREATE TABLE assignments (
                   student_id INTEGER NOT NULL,
                   mission_id INTEGER NOT NULL,
                   level INTEGER NOT NULL DEFAULT 0,
                   PRIMARY KEY (student_id, mission_id, level),
                   FOREIGN KEY (student_id) REFERENCES students(id),
                   FOREIGN KEY (mission_id) REFERENCES missions(id)
               )"""
        )
        db.execute(
            """INSERT INTO assignments (student_id, mission_id, level)
               SELECT student_id, mission_id, 0 FROM assignments_old"""
        )
        db.execute("DROP TABLE assignments_old")

    # Migració puntual sol·licitada: A/a passa a 1rA només una vegada.
    if db.execute("SELECT 1 FROM app_meta WHERE key=?", (MIGRATION_A_KEY,)).fetchone() is None:
        target_norm = normalitzar_classe(CANONICAL_A)
        old_norm = normalitzar_classe("A")
        db.execute("UPDATE students SET class_name=?, class_name_norm=? WHERE class_name_norm=?",
                   (CANONICAL_A, target_norm, old_norm))
        for tc in db.execute(
            "SELECT rowid AS rid, teacher_id FROM teacher_classes WHERE class_name_norm=?", (old_norm,)
        ).fetchall():
            db.execute(
                "DELETE FROM teacher_classes WHERE teacher_id=? AND class_name_norm=? AND rowid<>?",
                (tc["teacher_id"], target_norm, tc["rid"]),
            )
            db.execute(
                "UPDATE teacher_classes SET class_name=?, class_name_norm=? WHERE rowid=?",
                (CANONICAL_A, target_norm, tc["rid"]),
            )
        db.execute("INSERT INTO app_meta (key, value) VALUES (?, '1')", (MIGRATION_A_KEY,))
    db.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_students_code ON students(student_code)")
    db.execute("CREATE INDEX IF NOT EXISTS idx_students_class_norm ON students(class_name_norm)")
    db.commit()


def close_db(error=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()