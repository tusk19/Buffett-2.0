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


def store_transactions(
    statement_id: UUID,
    parsed_transactions: list[dict[str, Any]],
    session_id: str = "local",
) -> None:
    with _connect() as connection:
        for item in parsed_transactions:
            connection.execute(
                """INSERT INTO transactions
                (id, statement_id, session_id, transaction_date, amount, balance, category, description)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    str(uuid4()),
                    str(statement_id),
                    session_id,
                    item["transaction_date"].isoformat(),
                    float(item["amount"]),
                    item.get("balance"),
                    item.get("category"),
                    item.get("description"),
                ),
            )


def _transaction_from_row(row: sqlite3.Row) -> dict[str, Any]:
    result = dict(row)
    result["transaction_date"] = datetime.fromisoformat(result["transaction_date"])
    return result


def get_all_statements(session_id: str = "local") -> list[dict[str, Any]]:
    with _connect() as connection:
        rows = connection.execute(
            "SELECT id, filename, uploaded_at, status FROM statements WHERE session_id = ? ORDER BY uploaded_at DESC",
            (session_id,),
        ).fetchall()
    return [dict(row) for row in rows]


def get_transactions_for_statement(statement_id: UUID, session_id: str = "local") -> list[dict[str, Any]]:
    with _connect() as connection:
        rows = connection.execute(
            "SELECT * FROM transactions WHERE statement_id = ? AND session_id = ? ORDER BY transaction_date DESC",
            (str(statement_id), session_id),
        ).fetchall()
    return [_transaction_from_row(row) for row in rows]


def get_transactions_for_statements(statement_ids: list[UUID], session_id: str = "local") -> list[dict[str, Any]]:
    unique_ids = list(dict.fromkeys(str(statement_id) for statement_id in statement_ids))
    if not unique_ids:
        return []
    placeholders = ",".join("?" for _ in unique_ids)
    with _connect() as connection:
        rows = connection.execute(
            f"SELECT * FROM transactions WHERE statement_id IN ({placeholders}) AND session_id = ? ORDER BY transaction_date DESC",
            (*unique_ids, session_id),
        ).fetchall()
    return [_transaction_from_row(row) for row in rows]


def get_all_transactions(session_id: str = "local") -> list[dict[str, Any]]:
    with _connect() as connection:
        rows = connection.execute(
            "SELECT * FROM transactions WHERE session_id = ? ORDER BY transaction_date DESC",
            (session_id,),
        ).fetchall()
    return [_transaction_from_row(row) for row in rows]


def clear_session(session_id: str) -> int:
    with _connect() as connection:
        connection.execute("DELETE FROM transactions WHERE session_id = ?", (session_id,))
        cursor = connection.execute("DELETE FROM statements WHERE session_id = ?", (session_id,))
        return cursor.rowcount
