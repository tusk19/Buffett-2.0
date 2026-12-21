import pytest

from app.libs.categories import categorize


@pytest.mark.parametrize(
    ("description", "expected"),
    [
        ("OZON", "Маркетплейсы"),
        ("AUCHAN", "Супермаркеты"),
        ("Яндекс Go Такси", "Транспорт"),
        ("МТС", "Связь и интернет"),
        ("Аптека Вита", "Здоровье"),
        ("Перевод СБП", "Переводы"),
    ],
)
def test_categorize_common_operations(description, expected):
    assert categorize("other", description) == expected


def test_specific_bank_category_is_preserved():
    assert categorize("Электроника", "М.Видео") == "Электроника"


@pytest.mark.parametrize(
    ("bank_category", "expected"),
    [
        ("Рестораны и кафе", "Кафе и рестораны"),
        ("Связь", "Связь и интернет"),
        ("Коммунальные платежи", "ЖКХ"),
        ("Перевод с карты", "Переводы"),
        ("Прочие расходы", "Прочие операции"),
        ("Здоровье и красота", "Здоровье"),
        ("Отдых и развлечения", "Развлечения"),
        ("Коммунальные платежи, связь, интернет.", "ЖКХ и связь"),
    ],
)
def test_bank_category_synonyms_become_one_budget_category(bank_category, expected):
    assert categorize(bank_category, "") == expected


@pytest.mark.parametrize(
    ("description", "expected"),
    [
        ("Зачисление зарплаты", "Зарплата"),
        ("КОФЕЙНЯ COFIX", "Кафе и рестораны"),
        ("ЖКХ КВАРТПЛАТА", "ЖКХ"),
        ("КИНОПОИСК ПОДПИСКА", "Развлечения"),
    ],
)
def test_new_keyword_categories(description, expected):
    assert categorize("other", description) == expected
