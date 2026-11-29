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


def init_db():
    db = get_db()
    db.executescript((ROOT / "schema.sql").read_text(encoding="utf-8"))
    # Migració no destructiva de bases de dades anteriors (sense student_code / name_norm).
    cols = {r["name"] for r in db.execute("PRAGMA table_info(students)")}
    for col in ("student_code", "name_norm"):  # noms constants
        if col not in cols:
            db.execute(f"ALTER TABLE students ADD COLUMN {col} TEXT")
    for r in db.execute("SELECT id, name FROM students WHERE name_norm IS NULL").fetchall():
        db.execute("UPDATE students SET name_norm=? WHERE id=?", (normalitzar_nom(r["name"]), r["id"]))
    # Els intents anteriors als nivells es consideren superats al darrer nivell.
    attempt_cols = {r["name"] for r in db.execute("PRAGMA table_info(attempts)")}
    if "level" not in attempt_cols:
        db.execute("ALTER TABLE attempts ADD COLUMN level INTEGER NOT NULL DEFAULT 0")
        db.execute("UPDATE attempts SET level=2 WHERE success=1")
    db.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_students_code ON students(student_code)")
    db.commit()


def close_db(error=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()