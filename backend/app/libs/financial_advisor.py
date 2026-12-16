import re
from collections import defaultdict
from typing import Any

from app.libs.categories import is_internal_transfer


SMALL_PURCHASE_LIMIT = 500
SUBSCRIPTION_KEYWORDS = (
    "netflix", "spotify", "okko", "кинопоиск", "яндекс плюс", "ivi", "apple.com",
    "google play", "подписк", "vk музыка", "premier",
)
SERVICE_NAMES = {
    "яндекс плюс": "Яндекс Плюс", "кинопоиск": "Кинопоиск", "okko": "Okko", "ivi": "Иви",
    "netflix": "Netflix", "spotify": "Spotify", "apple.com": "Apple", "google play": "Google Play",
    "vk музыка": "VK Музыка", "premier": "Premier",
}
PREPOSITIONS = {"И", "В", "НА", "С", "У", "К", "ПО", "ОТ", "ДЛЯ", "ИЗ", "ЗА", "ДО"}
SAVINGS_TARGET_LOW = 10
SAVINGS_TARGET_GOOD = 20


NO_BREAK_SPACE = " "


def money(value: float) -> str:
    return f"{value:,.0f}{NO_BREAK_SPACE}₽".replace(",", NO_BREAK_SPACE)


def percent(value: float) -> str:
    return f"{value:.1f}".replace(".", ",")


def short_percent(value: float) -> str:
    """14.0 → «14», 6.87 → «6,87»."""
    return f"{value:.2f}".rstrip("0").rstrip(".").replace(".", ",")


def plural(count: int, one: str, few: str, many: str) -> str:
    if count % 10 == 1 and count % 100 != 11:
        return one
    if count % 10 in (2, 3, 4) and count % 100 not in (12, 13, 14):
        return few
    return many


def precise_percent(value: float) -> str:
    return f"{value:.2f}".replace(".", ",")


def keep_brackets(text: str) -> str:
    """Скобки в формуле не рвутся между строками."""
    depth, result = 0, []
    for char in text:
        depth += (char == "(") - (char == ")")
        result.append(NO_BREAK_SPACE if char == " " and depth else char)
    return "".join(result)


def tip(
    kind: str,
    title: str,
    text: str,
    formula: str,
    calculation: str,
    figure: str,
    figure_label: str,
) -> dict[str, str]:
    return {
        "kind": kind,
        "title": title,
        "text": text,
        "formula": keep_brackets(formula),
        "calculation": keep_brackets(calculation),
        "figure": figure,
        "figure_label": figure_label,
    }


def period_days(transactions: list[dict[str, Any]]) -> int:
    dates = [tx["transaction_date"].date() for tx in transactions]
    return (max(dates) - min(dates)).days + 1


def merchant_key(description: str | None) -> str:
    words = re.sub(r"[^a-zа-яё ]+", " ", (description or "").casefold()).split()
    return " ".join(words[:3])


def is_subscription(description: str | None) -> bool:
    text = (description or "").casefold()
    return any(keyword in text for keyword in SUBSCRIPTION_KEYWORDS)


def readable_word(word: str, index: int) -> str:
    """«РОСТЕЛЕКОМ» → «Ростелеком», а МТС и ЖКХ остаются как есть. Так же названия показаны в списке операций."""
    if not word.isupper():
        return word
    if index and word in PREPOSITIONS:
        return word.lower()
    return word.capitalize() if len(word) > 3 else word


def payment_name(description: str | None) -> str:
    """Название для совета: известный сервис или начало описания операции."""
    text = (description or "").casefold()
    for keyword, name in SERVICE_NAMES.items():
        if keyword in text:
            return name
    words = re.sub(r"[^A-Za-zА-Яа-яЁё ]+", " ", description or "").split()[:3]
    return " ".join(readable_word(word, index) for index, word in enumerate(words)) or "Без описания"


def find_regular_payments(expenses: list[dict[str, Any]]) -> list[dict[str, Any]]:
    by_merchant: defaultdict[str, list[dict[str, Any]]] = defaultdict(list)
    for tx in expenses:
        by_merchant[merchant_key(tx.get("description"))].append(tx)

    regular = []
    for items in by_merchant.values():
        amounts = [abs(tx["amount"]) for tx in items]
        dates = sorted(tx["transaction_date"] for tx in items)
        same_amount = max(amounts) - min(amounts) <= max(amounts) * 0.01
        monthly_gap = len(dates) >= 2 and all(25 <= (b - a).days <= 35 for a, b in zip(dates, dates[1:]))
        if any(is_subscription(tx.get("description")) for tx in items) or (same_amount and monthly_gap):
            regular.append({"name": payment_name(items[0].get("description")), "monthly": max(amounts)})
    return sorted(regular, key=lambda item: item["monthly"], reverse=True)


def savings_rate_tip(income: float, balance: float, savings_rate: float) -> dict[str, str]:
    formula = "Норма сбережений = (Доходы − Расходы) / Доходы × 100%"
    calculation = f"({money(income)} − {money(income - balance)}) / {money(income)} × 100% = {percent(savings_rate)}%"
    figure = f"{percent(savings_rate)}%"
    figure_label = "дохода осталось"
    if savings_rate < SAVINGS_TARGET_LOW:
        target = income * SAVINGS_TARGET_LOW / 100
        return tip(
            "savings", "Начните откладывать 10% дохода",
            f"Переводите {money(target)} на отдельный счёт сразу после поступления денег.",
            formula, calculation, figure, figure_label,
        )
    if savings_rate < SAVINGS_TARGET_GOOD:
        target = income * SAVINGS_TARGET_GOOD / 100
        return tip(
            "savings", "Поднимите норму сбережений до 20%",
            f"Чтобы выйти на 20%, откладывайте {money(target)} за такой же период.",
            formula, calculation, figure, figure_label,
        )
    return tip(
        "savings", "Хорошая норма сбережений",
        "Это больше ориентира в 20%. Чтобы остаток не разошёлся на мелочи, сразу переводите его на накопления.",
        formula, calculation, figure, figure_label,
    )


def category_limit_tip(category: str, amount: float, weeks: float) -> dict[str, str]:
    weekly = amount / weeks
    limit = weekly * 0.9
    return tip(
        "limit", f"Лимит на категорию «{category}»",
        f"Это самая крупная статья: сейчас на неё уходит {money(weekly)} в неделю. "
        f"Если тратить на 10% меньше, за месяц сэкономите около {money((weekly - limit) * 4.33)}.",
        "Лимит = Расходы категории / Недель в периоде × 0,9",
        f"{money(amount)} / {percent(weeks)} × 0,9 = {money(limit)} в неделю",
        money(limit), "лимит в неделю",
    )


def deficit_tip(deficit: float, weeks: float) -> dict[str, str]:
    weekly_cut = deficit / weeks
    return tip(
        "deficit", "Траты больше доходов",
        f"Чтобы выйти в ноль, сокращайте траты примерно на {money(weekly_cut)} в неделю.",
        "Сокращение в неделю = (Расходы − Доходы) / Недель в периоде",
        f"{money(deficit)} / {percent(weeks)} = {money(weekly_cut)}",
        money(deficit), "не хватило за период",
    )


def regular_payments_tip(regular: list[dict[str, Any]]) -> dict[str, str]:
    monthly = sum(item["monthly"] for item in regular)
    names = [item["name"] for item in regular[:4]]
    listed = " и ".join([", ".join(names[:-1]), names[-1]]) if len(names) > 1 else names[0]
    if len(regular) > len(names):
        listed = f"{', '.join(names)} и другие"
    cost = f"вместе стоят {money(monthly)}" if len(regular) > 1 else f"стоит {money(monthly)}"
    return tip(
        "subscriptions", "Проверьте подписки и регулярные платежи",
        f"{listed} {cost} в месяц. Отключите то, чем не пользуетесь.",
        "Расход за год = Платежи за месяц × 12",
        f"{money(monthly)} × 12 = {money(monthly * 12)} в год",
        money(monthly * 12), "в год на регулярные платежи",
    )


def small_purchases_tip(count: int, total: float, expenses: float) -> dict[str, str]:
    share = total / expenses * 100
    return tip(
        "small", "Следите за мелкими покупками",
        f"{count} {plural(count, 'покупка', 'покупки', 'покупок')} дешевле {money(SMALL_PURCHASE_LIMIT)}: вместе это {percent(share)}% всех расходов. "
        "Задайте на такие траты общий лимит на неделю.",
        "Доля = Сумма мелких покупок / Все расходы × 100%",
        f"{money(total)} / {money(expenses)} × 100% = {percent(share)}%",
        money(total), f"на покупки дешевле {money(SMALL_PURCHASE_LIMIT)}",
    )


def inflation_tip(balance: float, macro: dict[str, Any]) -> dict[str, str]:
    rate = macro["key_rate"] / 100
    inflation = macro["inflation"] / 100
    real = (1 + rate) / (1 + inflation) - 1
    cash_loss = balance * (1 - 1 / (1 + inflation))
    return tip(
        "inflation", "Не держите остаток без процентов",
        f"Если {money(balance)} пролежат год без процентов, купить на них можно будет на {money(cash_loss)} меньше. "
        f"Вклад под {short_percent(macro['key_rate'])}% обгонит инфляцию примерно на {percent(real * 100)}%. Ставки в банках отличаются.",
        "Потеря = Остаток × (1 − 1 / (1 + Инфляция))",
        f"{money(balance)} × (1 − 1 / (1 + {precise_percent(macro['inflation'])}%)) = {money(cash_loss)}",
        money(cash_loss), "съест инфляция за год",
    )


def generate_rule_based_insights(
    transactions: list[dict[str, Any]],
    macro: dict[str, Any] | None = None,
) -> dict[str, Any]:
    internal = [tx for tx in transactions if is_internal_transfer(tx)]
    transactions = [tx for tx in transactions if not is_internal_transfer(tx)]
    if not transactions:
        raise ValueError("Нет операций для анализа")

    expenses_list = [tx for tx in transactions if tx["amount"] < 0]
    income = sum(float(tx["amount"]) for tx in transactions if tx["amount"] > 0)
    expenses = sum(abs(float(tx["amount"])) for tx in expenses_list)
    balance = income - expenses
    savings_rate = round(balance / income * 100, 1) if income else 0.0
    days = period_days(transactions)
    weeks = max(round(days / 7, 1), 1)

    category_totals: defaultdict[str, float] = defaultdict(float)
    for tx in expenses_list:
        category_totals[tx.get("category") or "Прочие операции"] += abs(float(tx["amount"]))
    top_categories = sorted(category_totals.items(), key=lambda item: item[1], reverse=True)

    observations = [
        f"За {days} дн. доходы — {money(income)}, расходы — {money(expenses)}, остаток — {money(balance)}.",
        f"Норма сбережений — {percent(savings_rate)}%: такая доля доходов осталась после расходов.",
    ]
    if internal:
        moved = sum(abs(float(tx["amount"])) for tx in internal if tx["amount"] < 0)
        returned = sum(float(tx["amount"]) for tx in internal if tx["amount"] > 0)
        parts = [f"отправлено {money(moved)}"] * (moved > 0) + [f"получено {money(returned)}"] * (returned > 0)
        observations.append(
            "Переводы между своими счетами не считаются ни доходом, ни расходом: " + ", ".join(parts) + "."
        )
    if balance < 0:
        observations.append(f"Расходы превышают доходы на {money(abs(balance))}; бюджет за период ушёл в минус.")
    if top_categories:
        category, amount = top_categories[0]
        observations.append(
            f"Крупнейшая категория расходов — «{category}»: {money(amount)} ({percent(amount / expenses * 100)}% всех расходов)."
        )

    tips = []
    if balance < 0:
        tips.append(deficit_tip(abs(balance), weeks))
    # При дефиците откладывать нечего: совет про норму сбережений спорил бы с советом закрыть дефицит.
    savings_is_good = savings_rate >= SAVINGS_TARGET_GOOD
    if income and balance >= 0 and not savings_is_good:
        tips.append(savings_rate_tip(income, balance, savings_rate))
    if top_categories:
        tips.append(category_limit_tip(top_categories[0][0], top_categories[0][1], weeks))

    regular = find_regular_payments(expenses_list)
    if regular:
        tips.append(regular_payments_tip(regular))

    small = [abs(tx["amount"]) for tx in expenses_list if abs(tx["amount"]) < SMALL_PURCHASE_LIMIT]
    if len(small) >= 5 and expenses and sum(small) / expenses * 100 >= 10:
        tips.append(small_purchases_tip(len(small), sum(small), expenses))

    if macro and balance > 0:
        tips.append(inflation_tip(balance, macro))
    if savings_is_good:
        tips.append(savings_rate_tip(income, balance, savings_rate))

    return {
        "observations": observations,
        "tips": tips,
        "metrics": {
            "income": income,
            "expenses": expenses,
            "balance": balance,
            "savings_rate": savings_rate,
            "period_days": days,
        },
        "macro": macro,
        "source": "local_rules",
    }
