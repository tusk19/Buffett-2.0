import os
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4


def _db_path() -> Path:
    default = Path(__file__).resolve().parents[2] / "data" / "buffett.sqlite"
    path = Path(os.getenv("BUFFETT_DB_PATH", str(default)))
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def _connect() -> sqlite3.Connection:
    connection = sqlite3.connect(_db_path())
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    connection.executescript("""
        CREATE TABLE IF NOT EXISTS statements (
            id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL,
            filename TEXT NOT NULL,
            uploaded_at TEXT NOT NULL,
            status TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_statements_session ON statements(session_id);
        CREATE TABLE IF NOT EXISTS transactions (
            id TEXT PRIMARY KEY,
            statement_id TEXT NOT NULL,
            session_id TEXT NOT NULL,
            transaction_date TEXT NOT NULL,
            amount REAL NOT NULL,
            balance REAL,
            category TEXT,
            description TEXT,
            FOREIGN KEY(statement_id) REFERENCES statements(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_transactions_session ON transactions(session_id);
    """)
    return connection


def store_statement(
    statement_id: UUID,
    filename: str,
    storage_key: str = "",
    status: str = "processed",
    session_id: str = "local",
) -> None:
    with _connect() as connection:
        connection.execute(
            "INSERT OR REPLACE INTO statements (id, session_id, filename, uploaded_at, status) VALUES (?, ?, ?, ?, ?)",
            (str(statement_id), session_id, filename, datetime.now().isoformat(), status),
        )


