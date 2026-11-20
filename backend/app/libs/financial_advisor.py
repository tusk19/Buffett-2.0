import re
from collections import defaultdict
from typing import Any


SMALL_PURCHASE_LIMIT = 500
SUBSCRIPTION_KEYWORDS = (
    "netflix", "spotify", "okko", "кинопоиск", "яндекс плюс", "ivi", "apple.com",
    "google play", "подписк", "vk музыка", "premier",
)
SAVINGS_TARGET_LOW = 10
SAVINGS_TARGET_GOOD = 20


NO_BREAK_SPACE = " "


def money(value: float) -> str:
    return f"{value:,.0f}{NO_BREAK_SPACE}₽".replace(",", NO_BREAK_SPACE)


def percent(value: float) -> str:
    return f"{value:.1f}".replace(".", ",")


def precise_percent(value: float) -> str:
    return f"{value:.2f}".replace(".", ",")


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
        "formula": formula,
        "calculation": calculation,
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


def find_regular_payments(expenses: list[dict[str, Any]]) -> list[dict[str, Any]]:
    by_merchant: defaultdict[str, list[dict[str, Any]]] = defaultdict(list)
    for tx in expenses:
        by_merchant[merchant_key(tx.get("description"))].append(tx)

    regular = []
    for merchant, items in by_merchant.items():
        amounts = [abs(tx["amount"]) for tx in items]
        dates = sorted(tx["transaction_date"] for tx in items)
        same_amount = max(amounts) - min(amounts) <= max(amounts) * 0.01
        monthly_gap = len(dates) >= 2 and all(25 <= (b - a).days <= 35 for a, b in zip(dates, dates[1:]))
        if any(is_subscription(tx.get("description")) for tx in items) or (same_amount and monthly_gap):
            regular.append({"name": merchant or "Без описания", "monthly": max(amounts)})
    return sorted(regular, key=lambda item: item["monthly"], reverse=True)


def savings_rate_tip(income: float, balance: float, savings_rate: float) -> dict[str, str]:
    formula = "Норма сбережений = (Доходы − Расходы) / Доходы × 100%"
    calculation = f"({money(income)} − {money(income - balance)}) / {money(income)} × 100% = {percent(savings_rate)}%"
    figure = f"{percent(savings_rate)}%"
    figure_label = "дохода осталось"
    if savings_rate < SAVINGS_TARGET_LOW:
        target = income * SAVINGS_TARGET_LOW / 100
        return tip(
            "savings", "Начните откладывать 10% дохода",
            f"Сейчас остаётся {percent(savings_rate)}% дохода. Переводите {money(target)} на отдельный счёт сразу после поступления денег.",
            formula, calculation, figure, figure_label,
        )
    if savings_rate < SAVINGS_TARGET_GOOD:
        target = income * SAVINGS_TARGET_GOOD / 100
        return tip(
            "savings", "Поднимите норму сбережений до 20%",
            f"Вы уже откладываете {percent(savings_rate)}%. Следующая ступень — {money(target)} за такой же период.",
            formula, calculation, figure, figure_label,
        )
    return tip(
        "savings", "Хорошая норма сбережений",
        f"Остаётся {percent(savings_rate)}% дохода — выше ориентира 20%. Главное — не тратить остаток, а сразу переводить его на накопления.",
        formula, calculation, figure, figure_label,
    )


def category_limit_tip(category: str, amount: float, weeks: float) -> dict[str, str]:
    weekly = amount / weeks
    limit = weekly * 0.9
    return tip(
        "limit", f"Лимит для «{category}»",
        f"Это крупнейшая статья расходов. Лимит {money(limit)} в неделю сэкономит около {money((weekly - limit) * 4.33)} в месяц.",
        "Лимит = Расходы категории / Недель в периоде × 0,9",
        f"{money(amount)} / {percent(weeks)} × 0,9 = {money(limit)} в неделю",
        money(limit), f"в неделю на «{category}»",
    )


