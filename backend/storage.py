"""Small pilot store. All mutations run in a single transaction per request."""

import os
import sqlite3
from pathlib import Path
from contextlib import contextmanager
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")
DSN = os.environ.get("DATABASE_URL", "")
LOCAL = ROOT / "runtime" / "rankrush.sqlite3"


class Store:
    def __init__(self, db):
        self.db = db

    def query(self, sql, *params):
        return self.db.execute(sql.replace("?", "%s") if DSN else sql, params)

    def all(self, sql, *params):
        return [dict(r) for r in self.query(sql, *params).fetchall()]

    def one(self, sql, *params):
        row = self.query(sql, *params).fetchone()
        return dict(row) if row else None


@contextmanager
def transaction(write=True, init=False):
    if DSN:
        import psycopg
        from psycopg.rows import dict_row

        db = psycopg.connect(DSN, row_factory=dict_row, prepare_threshold=None)
    else:
        LOCAL.parent.mkdir(exist_ok=True, parents=True)
        db = sqlite3.connect(LOCAL, timeout=8)
        db.row_factory = sqlite3.Row
    try:
        if DSN:
            if write:
                db.execute("SELECT pg_advisory_xact_lock(71396531)")
            if init:
                db.execute("CREATE SCHEMA IF NOT EXISTS rankrush")
                db.execute("REVOKE ALL ON SCHEMA rankrush FROM PUBLIC")
            db.execute("SET LOCAL search_path TO rankrush")
        else:
            db.execute("PRAGMA foreign_keys=ON")
            db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
        if init:
            for statement in (ROOT / "database/schema.sql").read_text().split(";"):
                if statement.strip():
                    db.execute(statement)
        yield Store(db)
        db.commit()
    finally:
        db.close()


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(
        description="Grant reviewer rights to a registered account"
    )
    parser.add_argument("email")
    args = parser.parse_args()
    with transaction(init=True) as store:
        if not store.query(
            "UPDATE people SET admin=1 WHERE email=?", args.email.strip().lower()
        ).rowcount:
            raise SystemExit("Register this reviewer account in the app first.")
    print("Reviewer enabled. Refresh the app.")
