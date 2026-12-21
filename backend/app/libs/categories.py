GENERIC_CATEGORIES = {"", "other", "прочие", "прочие операции"}

# Переводы между своими счетами — не доход и не расход: деньги просто лежат в другом месте.
INTERNAL_TRANSFER = "Между своими счетами"
INTERNAL_TRANSFER_KEYWORDS = (
    "внутренний перевод", "между своими", "между собственными", "собственных средств",
    "между счетами", "на свой счет", "на свой счёт", "со своего счета", "со своего счёта",
    "накопительн", "копилк", "на вклад", "со вклада", "с вклада", "пополнение вклада",
)
# Проценты на накопительный счёт или вклад — это доход, а не перевод.
INTEREST_KEYWORDS = ("процент", "капитализац")

BANK_CATEGORY_ALIASES = {
    "рестораны и кафе": "Кафе и рестораны",
    "фастфуд": "Кафе и рестораны",
    "связь": "Связь и интернет",
    "мобильная связь": "Связь и интернет",
    "коммунальные платежи": "ЖКХ",
    "жкх": "ЖКХ",
    "аптеки": "Здоровье",
    "медицина": "Здоровье",
    "перевод на карту": "Переводы",
    "перевод с карты": "Переводы",
    "прочие расходы": "Прочие операции",
    "здоровье и красота": "Здоровье",
    "отдых и развлечения": "Развлечения",
    "коммунальные платежи, связь, интернет.": "ЖКХ и связь",
    "перевод сбп": "Переводы",
    "местный транспорт": "Транспорт",
    "такси": "Транспорт",
}

# Банки часто пишут магазины латиницей (PEREKRESTOK, MAGNIT), поэтому у сетей есть оба написания.
CATEGORY_KEYWORDS = {
    "Зарплата": ("зарплат", "заработн", "аванс по зп"),
    "Маркетплейсы": (
        "ozon", "wildberries", "вайлдберриз", "aliexpress", "яндекс маркет", "yandex.market",
        "мегамаркет", "megamarket",
    ),
    "Супермаркеты": (
        "auchan", "ашан", "пятерочка", "пятёрочка", "pyaterochka", "магнит", "magnit",
        "перекресток", "перекрёсток", "perekrestok", "дикси", "dixy", "лента", "lenta",
        "вкусвилл", "vkusvill", "самокат", "samokat", "красное&белое", "krasnoe&beloe",
        "продукты", "produkty", "азбука вкуса", "azbuka vkusa",
    ),
    "Кафе и рестораны": (
        "kfc", "burger", "starbucks", "кафе", "cafe", "ресторан", "restoran", "шоколадница",
        "вкусно и точка", "vkusno i tochka", "vkusnoitochka", "додо", "dodo", "теремок", "teremok",
        "кофейн", "cofix", "кофе", "coffee", "kofe", "пекарн", "pekarnya", "netmonet", "чаевые",
    ),
    "Транспорт": (
        "яндекс go", "yandex go", "yandex.go", "такси", "taxi", "метро", "mosmetro", "vending metro",
        "mos.transport", "аэрофлот", "ржд", "заправка", "азс", "тройка", "troika", "whoosh", "urent",
        "аэроэкспресс", "aeroexpress",
    ),
    "Связь и интернет": ("мтс", "билайн", "мегафон", "теле2", "ростелеком"),
    "ЖКХ": ("жкх", "мосэнерго", "мосэнергосбыт", "квартплата", "коммунальн"),
    "Здоровье": ("аптека", "apteka", "pharmacy", "клиника", "стоматолог"),
    "Образование": ("курс", "школа", "учебн", "skyeng", "stepik"),
    "Развлечения": (
        "кино", "steam", "netflix", "spotify", "okko", "кинопоиск", "kinopoisk", "яндекс плюс",
        "*plus", "ivi", "подписк",
    ),
    "Кэшбэк и проценты": (
        "кэшбэк", "кешбэк", "cashback", "проценты на", "проценты по", "начисление процент",
        "выплата процент", "капитализац",
    ),
    "Комиссии банка": ("плата за оповещения", "комиссия банка", "плата за обслуживание", "sms-информ"),
    "Переводы": ("перевод", "сбп", "система быстрых платежей", "пополнение"),
}


def is_internal_transfer(transaction: dict) -> bool:
    return transaction.get("category") == INTERNAL_TRANSFER


def categorize(category: str | None, description: str | None) -> str:
    current = " ".join((category or "").split())
    text = f"{current} {description or ''}".casefold()
    if any(word in text for word in INTERNAL_TRANSFER_KEYWORDS) and not any(word in text for word in INTEREST_KEYWORDS):
        return INTERNAL_TRANSFER
    if current.casefold() in BANK_CATEGORY_ALIASES:
        return BANK_CATEGORY_ALIASES[current.casefold()]
    if current.casefold() not in GENERIC_CATEGORIES:
        return current

    text = (description or "").casefold()
    for name, keywords in CATEGORY_KEYWORDS.items():
        if any(keyword in text for keyword in keywords):
            return name
    return "Прочие операции"
