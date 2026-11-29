from datetime import datetime
from uuid import uuid4

from app.libs.storage import (
    clear_session,
    get_all_statements,
    get_all_transactions,
    get_transactions_for_statement,
    store_statement,
    store_transactions,
)


def test_sqlite_storage_persists_data_and_separates_sessions(tmp_path, monkeypatch):
    monkeypatch.setenv("BUFFETT_DB_PATH", str(tmp_path / "test.sqlite"))
    statement_id = uuid4()
    store_statement(statement_id, "statement.pdf", "not-used", session_id="alice")
    store_transactions(statement_id, [{
        "transaction_date": datetime(2026, 11, 1, 12, 0),
        "amount": -123.45,
        "balance": 900.0,
        "category": "Супермаркеты",
        "description": "Покупка",
    }], session_id="alice")

    assert len(get_all_transactions("alice")) == 1
    assert get_all_transactions("bob") == []
    assert len(get_all_statements("alice")) == 1
    assert get_all_statements("bob") == []
    assert get_transactions_for_statement(statement_id, "bob") == []
    stored = get_transactions_for_statement(statement_id, "alice")[0]
    assert stored["amount"] == -123.45
    assert stored["transaction_date"] == datetime(2026, 11, 1, 12, 0)
    assert stored["statement_id"] == str(statement_id)


def test_clear_session_deletes_only_that_visitors_data(tmp_path, monkeypatch):
    monkeypatch.setenv("BUFFETT_DB_PATH", str(tmp_path / "test.sqlite"))
    for session_id in ("alice", "bob"):
        statement_id = uuid4()
        store_statement(statement_id, f"{session_id}.pdf", session_id=session_id)
        store_transactions(statement_id, [{
            "transaction_date": datetime(2026, 11, 1),
            "amount": -100,
            "balance": 0,
            "category": "Прочие операции",
            "description": "Тест",
        }], session_id=session_id)

    assert clear_session("alice") == 1
    assert get_all_transactions("alice") == []
    assert len(get_all_transactions("bob")) == 1
