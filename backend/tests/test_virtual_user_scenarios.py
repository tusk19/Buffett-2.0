from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from conftest import BANK_HEADERS, make_pdf, statement_rows


# Синтетические профили, а не реальные участники или персональные данные.
PROFILES = [
    ("01", "Сбербанк", 50_000, [(1_200, "Супермаркеты", "Пятёрочка")]),
    ("02", "Т-Банк", 30_000, [(2_500, "Маркетплейсы", "OZON")]),
    ("03", "Сбербанк", 80_000, [(700, "Кафе и рестораны", "Кафе"), (500, "Транспорт", "Яндекс Go")]),
    ("04", "ВТБ", 15_000, [(599, "Развлечения", "Netflix"), (300, "Связь и интернет", "МТС")]),
    ("05", "Сбербанк", 0, [(1_000, "Здоровье", "Аптека")]),
    ("06", "Т-Банк", 20_000, []),
    ("07", "Сбербанк", 10_000, [(15_000, "Маркетплейсы", "OZON")]),
    ("08", "Т-Банк", 45_000, [(1_200, "Транспорт", "Метро"), (3_000, "Супермаркеты", "Магнит")]),
    ("09", "Сбербанк", 60_000, [(100, "Супермаркеты", f"Пятёрочка {i}") for i in range(30)]),
    ("10", "ВТБ", 25_000, [(40, "Кафе и рестораны", f"Кафе {i}") for i in range(25)]),
    ("11", "Сбербанк", 100_000, []),
    ("12", "Т-Банк", 18_000, [(2_000, "Супермаркеты", "Перекрёсток")]),
    ("13", "Сбербанк", 35_000, [(4_000, "Электроника", "Магазин электроники")]),
    ("14", "ВТБ", 70_000, [(15_000, "Переводы", "Перевод по СБП")]),
    ("15", "Сбербанк", 12_000, [(123.45, "Кафе и рестораны", f"Кафе {i}") for i in range(5)]),
]


def statement_pdf(bank, income, expenses):
    lines = [BANK_HEADERS[bank]]
    balance = 0.0
    if income:
        balance += income
        lines.extend(statement_rows(bank, datetime(2026, 1, 1, 10), 900000, "Переводы", income, balance, "Перевод с карты"))
    for operation, (value, category, description) in enumerate(expenses, start=1):
        balance -= value
        moment = datetime(2026, 1, 1, 11) + timedelta(days=operation)
        lines.extend(statement_rows(bank, moment, 900000 + operation, category, -value, balance, description))
    return make_pdf(lines)


@pytest.mark.parametrize("profile", PROFILES, ids=[f"virtual-user-{p[0]}" for p in PROFILES])
def test_full_virtual_user_journey(client, profile):
    _, bank, income, expenses = profile
    expense_total = sum(value for value, _, _ in expenses)
    expected_count = len(expenses) + (1 if income else 0)
    upload = client.post(
        "/api/upload-statement",
        files={"file": ("synthetic.pdf", statement_pdf(bank, income, expenses), "application/pdf")},
    )
    assert upload.status_code == 200, upload.text
    result = upload.json()
    assert result["bank"] == bank
    assert result["transaction_count"] == expected_count
    statement_id = result["statement_id"]

    dashboard = client.get("/api/dashboard-data", params={"statement_id": statement_id})
    assert dashboard.status_code == 200, dashboard.text
    metrics = dashboard.json()
    assert metrics["total_income"] == pytest.approx(income)
    assert metrics["total_expenses"] == pytest.approx(expense_total)
    assert metrics["net_balance"] == pytest.approx(income - expense_total)
    expected_savings = round((income - expense_total) / income * 100, 1) if income else 0.0
    assert metrics["savings_rate"] == pytest.approx(expected_savings)

    first_page = client.get("/api/transactions", params={"statement_id": statement_id, "page": 1, "limit": 25})
    assert first_page.status_code == 200
    assert first_page.json()["total"] == expected_count
    assert len(first_page.json()["transactions"]) == min(25, expected_count)
    if expected_count > 25:
        second_page = client.get("/api/transactions", params={"statement_id": statement_id, "page": 2, "limit": 25})
        assert len(second_page.json()["transactions"]) == expected_count - 25

    advice = client.post("/api/generate-insights", params={"statement_id": statement_id})
    assert advice.status_code == 200, advice.text
    assert advice.json()["source"] == "local_rules"
    assert advice.json()["metrics"]["income"] == pytest.approx(income)
    assert advice.json()["metrics"]["expenses"] == pytest.approx(expense_total)
    assert advice.json()["tips"]

    other_user = TestClient(client.app)
    assert other_user.get("/api/transactions").json()["total"] == 0

    deleted = client.delete("/api/session-data")
    assert deleted.status_code == 200
    assert deleted.json()["deleted_statements"] == 1
    assert client.get("/api/transactions").json()["total"] == 0
