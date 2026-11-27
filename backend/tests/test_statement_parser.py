from app.libs.statement_parser import StatementParser


def test_tbank_operations_get_russian_categories(tbank_pdf):
    parser = StatementParser()

    transactions = parser.parse(tbank_pdf)

    assert len(transactions) == 2
    assert transactions[0]["amount"] == -1_000
    assert transactions[0]["category"] == "Маркетплейсы"
    assert transactions[0]["description"] == "OZON"
    assert transactions[1]["amount"] == 10_000
    assert parser.detect_bank(tbank_pdf) == "Т-Банк"


def test_vtb_operations_with_multiline_description(vtb_pdf):
    parser = StatementParser()

    bank, transactions = parser.parse_with_bank(vtb_pdf)

    assert bank == "ВТБ"
    assert len(transactions) == 2
    assert transactions[0]["amount"] == -1_000
    assert transactions[0]["balance"] is None
    assert transactions[0]["description"] == "Оплата товаров и услуг. ПЯТЕРОЧКА 1234 Москва"
    assert transactions[0]["category"] == "Супермаркеты"
    assert transactions[1]["amount"] == 10_000
    assert transactions[1]["category"] == "Зарплата"


def test_sber_statement_mentioning_vtb_is_still_sber():
    from conftest import make_pdf

    pdf = make_pdf(["ПАО Сбербанк"] + ["Служебная строка"] * 45 + [
        "01.11.2026 10:00 123456 Переводы 500,00 9 500,00",
        "Перевод клиенту Банк ВТБ (ПАО)",
    ])

    bank, transactions = StatementParser().parse_with_bank(pdf)

    assert bank == "Сбербанк"
    assert transactions[0]["amount"] == -500


def test_unknown_document_returns_no_operations():
    from conftest import make_pdf

    bank, transactions = StatementParser().parse_with_bank(make_pdf(["Просто текст", "Без операций"]))

    assert bank == "Не определён"
    assert transactions == []
