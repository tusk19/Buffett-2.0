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


def test_tbank_modern_statement_with_decimal_dots():
    from conftest import make_pdf

    pdf = make_pdf([
        "Выписка по договору №1234567890",
        "Дата и время операции Дата обработки Описание Сумма операции Сумма в валюте счёта",
        "11.10.26 10:47 11.10.26 Оплата в TEST MARKET 726.90 ₽ 726.90 ₽",
        "13.10.26 13.10.26 Пополнение. Система быстрых платежей + 5 000.00 ₽ + 5 000.00 ₽",
    ])

    bank, transactions = StatementParser().parse_with_bank(pdf)

    assert bank == "Т-Банк"
    assert len(transactions) == 2
    assert transactions[0]["amount"] == -726.90
    assert transactions[0]["balance"] is None
    assert transactions[0]["description"] == "Оплата в TEST MARKET"
    assert transactions[1]["amount"] == 5_000
    assert transactions[1]["balance"] is None


def test_tbank_modern_amount_does_not_absorb_merchant_number():
    from conftest import make_pdf

    pdf = make_pdf([
        "Выписка по договору №1234567890",
        "12.10.26 18:01 12.10.26 Оплата в TEST SHOP 2278 163.98 ₽ 163.98 ₽",
    ])

    _, transactions = StatementParser().parse_with_bank(pdf)

    assert transactions[0]["amount"] == -163.98
    assert transactions[0]["description"] == "Оплата в TEST SHOP 2278"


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


def test_sber_modern_statement_preserves_bank_categories_and_descriptions():
    from conftest import make_pdf

    pdf = make_pdf([
        "ПАО Сбербанк",
        "Выписка по платёжному счёту",
        "Владелец счёта Иванов Иван Иванович",
        "01.11.2026 10:00 Образование 81 354,00 9 182,84",
        "01.11.2026 123456 UMSCHOOL.NET KAZAN RUS. Операция по карте ****0000",
        "01.11.2026 11:00 Перевод на карту +10 000,00 19 182,84",
        "01.11.2026 123457 Перевод от П. Петр Петрович. Операция по счету ****0000",
        "Страница 1 из 1",
    ])

    bank, transactions = StatementParser().parse_with_bank(pdf)

    assert bank == "Сбербанк"
    assert len(transactions) == 2
    assert transactions[0]["amount"] == -81_354
    assert transactions[0]["balance"] == 9_182.84
    assert transactions[0]["category"] == "Образование"
    assert transactions[0]["description"] == "UMSCHOOL.NET KAZAN RUS. Операция по карте ****0000"
    assert transactions[1]["amount"] == 10_000
    assert transactions[1]["category"] == "Переводы"
    assert transactions[1]["description"] == "Перевод от П. Петр Петрович. Операция по счету ****0000"


def test_unknown_document_returns_no_operations():
    from conftest import make_pdf

    bank, transactions = StatementParser().parse_with_bank(make_pdf(["Просто текст", "Без операций"]))

    assert bank == "Не определён"
    assert transactions == []
