from datetime import datetime

from conftest import make_pdf
from app.libs.categories import INTERNAL_TRANSFER, categorize
from app.libs.financial_advisor import generate_rule_based_insights


def test_transfers_between_own_accounts_are_recognised():
    cases = {
        ("other", "Внутренний перевод на договор 1234567890"): INTERNAL_TRANSFER,
        ("other", "Внутренний перевод с договора 1234567890"): INTERNAL_TRANSFER,
        ("other", "Пополнение накопительного счёта"): INTERNAL_TRANSFER,
        ("other", "Перевод между своими счетами"): INTERNAL_TRANSFER,
        ("Перевод с карты", "Перевод на вклад «Сохраняй»"): INTERNAL_TRANSFER,
        ("other", "Проценты на накопительный счёт"): "Кэшбэк и проценты",
        ("other", "Перевод с договора 1234567890"): "Переводы",
        ("other", "Внешний перевод по номеру телефона +79990000000"): "Переводы",
    }

    for (category, description), expected in cases.items():
        assert categorize(category, description) == expected, description


TBANK_WITH_OWN_TRANSFERS = [
    "Выписка по договору №1234567890",
    "01.11.26 01.11.26 Пополнение. Система быстрых платежей + 10 000.00 ₽ + 10 000.00 ₽",
    "02.11.26 02.11.26 Внутренний перевод на договор 1111111111 6 000.00 ₽ 6 000.00 ₽",
    "03.11.26 12:00 03.11.26 Оплата в PEREKRESTOK TEST 2 000.00 ₽ 2 000.00 ₽",
    "04.11.26 04.11.26 Внутренний перевод с договора 1111111111 + 1 000.00 ₽ + 1 000.00 ₽",
]


def upload(client, lines):
    response = client.post(
        "/api/upload-statement",
        files={"file": ("statement.pdf", make_pdf(lines), "application/pdf")},
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_own_transfers_are_neither_income_nor_expense(client):
    assert upload(client, TBANK_WITH_OWN_TRANSFERS)["transaction_count"] == 4

    dashboard = client.get("/api/dashboard-data").json()
    assert dashboard["total_income"] == 10_000
    assert dashboard["total_expenses"] == 2_000
    assert dashboard["savings_rate"] == 80.0
    assert dashboard["internal_transfers_out"] == 6_000
    assert dashboard["internal_transfers_in"] == 1_000
    assert [item["category"] for item in dashboard["category_breakdown"]] == ["Супермаркеты"]
    assert sum(day["expense"] for day in dashboard["daily_history"]) == 2_000
    assert dashboard["daily_categories"] == [
        {"date": "2026-11-03", "category": "Супермаркеты", "amount": 2_000.0},
    ]

    transactions = client.get("/api/transactions").json()
    assert transactions["total"] == 4
    assert INTERNAL_TRANSFER in transactions["categories"]

    advice = client.post("/api/generate-insights").json()
    assert advice["metrics"]["income"] == 10_000
    assert advice["metrics"]["expenses"] == 2_000
    assert any("между своими счетами" in line for line in advice["observations"])


def test_statement_with_only_own_transfers_explains_why_there_is_no_advice(client):
    upload(client, [
        "Выписка по договору №1234567890",
        "02.11.26 02.11.26 Внутренний перевод на договор 1111111111 6 000.00 ₽ 6 000.00 ₽",
    ])

    assert client.get("/api/dashboard-data").json()["total_expenses"] == 0
    response = client.post("/api/generate-insights")
    assert response.status_code == 400
    assert "между своими счетами" in response.json()["detail"]


def test_advisor_ignores_own_transfers_in_savings_rate():
    transactions = [
        {"transaction_date": datetime(2026, 11, 1), "amount": 10_000.0, "category": "Зарплата", "description": "Зарплата"},
        {"transaction_date": datetime(2026, 11, 2), "amount": -6_000.0, "category": INTERNAL_TRANSFER, "description": "Внутренний перевод"},
        {"transaction_date": datetime(2026, 11, 3), "amount": -2_000.0, "category": "Супермаркеты", "description": "Магазин"},
    ]

    result = generate_rule_based_insights(transactions)

    assert result["metrics"]["expenses"] == 2_000
    assert result["metrics"]["savings_rate"] == 80.0
