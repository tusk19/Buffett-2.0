from datetime import datetime, timedelta

from conftest import BANK_HEADERS, make_pdf, statement_rows
from app.libs.statement_parser import MultiBankStatementParser


CATEGORIES = [
    ("Супермаркеты", "Пятёрочка"),
    ("Маркетплейсы", "OZON"),
    ("Кафе и рестораны", "Кафе"),
    ("Транспорт", "Яндекс Go"),
    ("Связь и интернет", "МТС"),
    ("Здоровье", "Аптека"),
    ("Развлечения", "Netflix"),
]

BANKS = ["Сбербанк", "Т-Банк", "ВТБ"]
STATEMENTS = 18
OPERATIONS_PER_STATEMENT = 25


def labeled_statement(bank, statement_number):
    lines = [BANK_HEADERS[bank]]
    expected = []
    balance = 10_000.0
    for index in range(OPERATIONS_PER_STATEMENT):
        moment = datetime(2026, 1, 1) + timedelta(days=statement_number * 30 + index)
        moment = moment.replace(hour=8 + index % 10, minute=index % 60)
        if index % 5 == 0:
            value = 1_000.0 + statement_number + index
            category, description = "Переводы", f"Перевод с карты {statement_number}-{index}"
        else:
            value = -(100.0 + statement_number + index)
            category, merchant = CATEGORIES[index % len(CATEGORIES)]
            description = f"{merchant} покупка {statement_number}-{index}"
        balance += value
        code = 100_000 + statement_number * 100 + index
        lines.extend(statement_rows(bank, moment, code, category, value, balance, description))
        expected.append({
            "transaction_date": moment,
            "amount": value,
            "balance": None if bank == "ВТБ" else balance,
            "category": category,
            "description": description,
        })
    return make_pdf(lines), expected


def test_accuracy_on_labeled_synthetic_statements_of_three_banks():
    parser = MultiBankStatementParser()
    exact_matches = 0
    operation_count = 0
    mismatches = []

    for statement_number in range(STATEMENTS):
        bank = BANKS[statement_number % len(BANKS)]
        pdf, expected = labeled_statement(bank, statement_number)
        detected, actual = parser.parse_with_bank(pdf)
        assert detected == bank
        if len(actual) != len(expected):
            mismatches.append(f"statement={statement_number}: expected {len(expected)} rows, got {len(actual)}")
            continue
        for index, (want, got) in enumerate(zip(expected, actual)):
            operation_count += 1
            row_errors = [
                f"{field}: expected {want[field]!r}, got {got.get(field)!r}"
                for field in want
                if got.get(field) != want[field]
            ]
            if row_errors:
                mismatches.append(f"statement={statement_number}, row={index}: " + "; ".join(row_errors))
            else:
                exact_matches += 1

    assert operation_count == STATEMENTS * OPERATIONS_PER_STATEMENT
    assert not mismatches, "\n".join(mismatches[:20])
    rate = exact_matches / operation_count * 100
    print(f"SYNTHETIC_ACCURACY statements={STATEMENTS} operations={operation_count} exact={exact_matches} rate={rate:.1f}%")
