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


def init_db():
    get_db().executescript((ROOT / "schema.sql").read_text(encoding="utf-8"))
    get_db().commit()


def close_db(error=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()