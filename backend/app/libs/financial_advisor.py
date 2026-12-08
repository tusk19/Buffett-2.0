import re
from collections import defaultdict
from typing import Any

from app.libs.categories import is_internal_transfer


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


def deficit_tip(deficit: float, weeks: float) -> dict[str, str]:
    weekly_cut = deficit / weeks
    return tip(
        "deficit", "Закройте дефицит бюджета",
        f"Расходы больше доходов на {money(deficit)}. Чтобы выйти в ноль, сокращайте траты примерно на {money(weekly_cut)} в неделю.",
        "Сокращение в неделю = (Расходы − Доходы) / Недель в периоде",
        f"{money(deficit)} / {percent(weeks)} = {money(weekly_cut)}",
        f"−{money(deficit)}", "не хватило за период",
    )


def regular_payments_tip(regular: list[dict[str, Any]]) -> dict[str, str]:
    monthly = sum(item["monthly"] for item in regular)
    names = ", ".join(item["name"] for item in regular[:4])
    return tip(
        "subscriptions", "Проверьте подписки и регулярные платежи",
        f"Найдено регулярных платежей: {len(regular)} ({names}). Отключите те, которыми не пользуетесь.",
        "Расход за год = Сумма регулярных платежей в месяц × 12",
        f"{money(monthly)} × 12 = {money(monthly * 12)} в год",
        money(monthly * 12), "в год на регулярные платежи",
    )


def small_purchases_tip(count: int, total: float, expenses: float) -> dict[str, str]:
    share = total / expenses * 100
    return tip(
        "small", "Мелкие покупки складываются",
        f"{count} покупок дешевле {money(SMALL_PURCHASE_LIMIT)} дали {money(total)} — {percent(share)}% всех расходов. Установите на них общий лимит.",
        "Доля = Сумма мелких покупок / Все расходы × 100%",
        f"{money(total)} / {money(expenses)} × 100% = {percent(share)}%",
        money(total), f"на покупки дешевле {money(SMALL_PURCHASE_LIMIT)}",
    )


def inflation_tip(balance: float, macro: dict[str, Any]) -> dict[str, str]:
    rate = macro["key_rate"] / 100
    inflation = macro["inflation"] / 100
    real = (1 + rate) / (1 + inflation) - 1
    cash_loss = balance * (1 - 1 / (1 + inflation))
    return tip(
        "inflation", "Не держите остаток без процентов",
        f"Остаток {money(balance)} без процентов за год потеряет около {money(cash_loss)} покупательной способности. "
        f"Вклад со ставкой около ключевой ({precise_percent(macro['key_rate'])}%) дал бы реальную доходность около {precise_percent(real * 100)}% годовых. "
        "Это ориентир, а не обещание дохода: ставки банков отличаются.",
        "Реальная доходность = (1 + ставка) / (1 + инфляция) − 1",
        f"(1 + {precise_percent(rate * 100)}%) / (1 + {precise_percent(inflation * 100)}%) − 1 = {precise_percent(real * 100)}% · "
        f"ставка ЦБ на {macro['key_rate_date']}, инфляция за {macro['inflation_period']}",
        f"−{money(cash_loss)}", "съест инфляция за год",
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
    if income:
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
