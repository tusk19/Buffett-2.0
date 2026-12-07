from datetime import datetime

from conftest import make_pdf
from app.libs.categories import categorize
from app.libs.statement_parser import StatementParser


def parse(lines):
    return StatementParser().parse_with_bank(make_pdf(lines))


def test_tbank_statement_with_sberbank_transfer_near_top_is_tbank():
    # Раньше «ПАО Сбербанк» в описании одной из первых операций выдавал выписку
    # Т-Банка за сбербанковскую, и операций находилось ноль.
    bank, transactions = parse([
        "Выписка по договору №1234567890",
        "Баланс на 01.10.26 1 000.00 ₽",
        "Дата и время Дата Сумма Сумма",
        "операции обработки Описание операции в валюте счёта",
        "01.10.26 01.10.26 Пополнение. Система быстрых платежей + 3 000.00 ₽ + 3 000.00 ₽",
        "02.10.26 02.10.26 Банковский перевод. ПАО Сбербанк + 12 000.00 ₽ + 12 000.00 ₽",
        "02.10.26 09:07 02.10.26 Оплата в PEREKRESTOK TEST 512.40 ₽ 512.40 ₽",
        "MOSCOW RUS",
    ])

    assert bank == "Т-Банк"
    assert [item["amount"] for item in transactions] == [3_000, 12_000, -512.40]
    assert transactions[2]["description"] == "Оплата в PEREKRESTOK TEST MOSCOW RUS"
    assert transactions[2]["category"] == "Супермаркеты"


def test_unknown_bank_with_minus_for_expenses():
    bank, transactions = parse([
        "АО «АЛЬФА-БАНК»",
        "Выписка по счёту 40817810000000000000",
        "Дата Код Описание Сумма",
        "03.11.2026 CRD_1A2B Оплата PYATEROCHKA 4512 Moskva -1 234,56 RUR",
        "04.11.2026 C0110 Зачисление зарплаты ООО Ромашка 50 000,00 RUR",
    ])

    assert bank == "Альфа-Банк"
    assert [item["amount"] for item in transactions] == [-1_234.56, 50_000]
    assert transactions[0]["transaction_date"] == datetime(2026, 11, 3)
    assert transactions[0]["category"] == "Супермаркеты"
    assert transactions[1]["category"] == "Зарплата"


def test_unknown_bank_skips_summary_rows_page_footers_and_reads_time():
    bank, transactions = parse([
        "Яндекс Банк",
        "Выписка по счёту",
        "01.11.2026 Входящий остаток 10 000.00 ₽",
        "05.11.2026, 14:22 Оплата в магазине Лента −523.40 ₽",
        "Страница 1 из 2",
        "Дата Описание Сумма",
        "06.11.2026, 09:00 Входящий перевод СБП +1 500.00 ₽",
        "30.11.2026 Итого за период 976.60 ₽",
    ])

    assert bank == "Яндекс Банк"
    assert len(transactions) == 2
    assert transactions[0]["transaction_date"] == datetime(2026, 11, 5, 14, 22)
    assert transactions[0]["amount"] == -523.40
    assert transactions[0]["description"] == "Оплата в магазине Лента"
    assert transactions[1]["amount"] == 1_500


def test_unsigned_amounts_get_sign_from_operation_words():
    bank, transactions = parse([
        "Выписка по карте",
        "01.11.2026 Оплата товаров АПТЕКА 36,6 350,00",
        "02.11.2026 Зачисление перевода 5 000,00",
        "03.11.2026 Возврат покупки OZON 990,00",
    ])

    assert bank == "Не определён"
    assert [item["amount"] for item in transactions] == [-350, 5_000, 990]
    assert transactions[0]["description"] == "Оплата товаров АПТЕКА 36,6"


def test_foreign_currency_row_uses_amount_in_rubles():
    _, transactions = parse([
        "Выписка по карте",
        "10.11.2026 Оплата STEAM 10,00 USD 950,00 RUB",
        "11.11.2026 Пополнение +2 000,00 RUB",
    ])

    assert transactions[0]["amount"] == -950
    assert transactions[0]["description"] == "Оплата STEAM"


def test_date_inside_description_is_not_an_amount():
    _, transactions = parse([
        "Выписка по карте",
        "12.11.2026 Оплата по счёту от 01.10.26 №15 500,00 ₽",
        "13.11.2026 Пополнение + 700,00 ₽",
    ])

    assert transactions[0]["amount"] == -500
    assert transactions[0]["description"] == "Оплата по счёту от 01.10.26 №15"


def test_document_with_dates_but_no_amounts_has_no_operations():
    bank, transactions = parse(["Справка", "01.11.2026 Документ сформирован", "Подпись"])

    assert bank == "Не определён"
    assert transactions == []


def test_latin_merchant_names_get_categories():
    cases = {
        "Оплата в PEREKRESTOK TEST MOSCOW RUS": "Супермаркеты",
        "Оплата в MAGNIT MM TEST MOSCOW RUS": "Супермаркеты",
        "Оплата в WHOOSH_SBP": "Транспорт",
        "Оплата в Mos.Transport MOSKVA RUS": "Транспорт",
        "Оплата в Vkusnoitochka_100 MOSCOW RUS": "Кафе и рестораны",
        "Оплата в Вайлдберриз": "Маркетплейсы",
        "Оплата в YANDEX*1234*PLUS Moskva RU": "Развлечения",
        "Кэшбэк за обычные покупки": "Кэшбэк и проценты",
        "Плата за оповещения об операциях": "Комиссии банка",
        "Пополнение. Система быстрых платежей": "Переводы",
    }

    for description, expected in cases.items():
        assert categorize("other", description) == expected, description
