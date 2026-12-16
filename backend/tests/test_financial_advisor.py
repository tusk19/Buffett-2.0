from datetime import datetime, timedelta

import pytest

from app.libs.financial_advisor import generate_rule_based_insights, keep_brackets, money, payment_name


MACRO = {
    "key_rate": 14.0,
    "key_rate_date": "13.11.2026",
    "inflation": 6.35,
    "inflation_period": "09.2026",
}


def tx(amount, category, description="Покупка", day=1):
    return {
        "transaction_date": datetime(2026, 11, 1, 12, 0) + timedelta(days=day - 1),
        "amount": amount,
        "category": category,
        "description": description,
    }


def with_plain_spaces(item):
    return {key: value.replace(" ", " ") for key, value in item.items()}


def tip_of(result, kind):
    return with_plain_spaces(next(item for item in result["tips"] if item["kind"] == kind))


def test_money_does_not_break_between_digits_and_currency():
    assert money(1_234_567) == "1 234 567 ₽"


def kinds(result):
    return [item["kind"] for item in result["tips"]]


def test_metrics_and_weekly_limit_use_real_period_length():
    result = generate_rule_based_insights([
        tx(100_000, "Переводы", day=1),
        tx(-28_000, "Супермаркеты", day=14),
        tx(-20_000, "Кафе и рестораны", day=14),
    ])

    assert result["metrics"]["income"] == 100_000
    assert result["metrics"]["expenses"] == 48_000
    assert result["metrics"]["savings_rate"] == 52.0
    assert result["metrics"]["period_days"] == 14
    limit = tip_of(result, "limit")
    assert "Супермаркеты" in limit["title"]
    assert limit["calculation"] == "28 000 ₽ / 2,0 × 0,9 = 12 600 ₽ в неделю"
    assert limit["figure"] == "12 600 ₽"
    assert limit["figure_label"] == "лимит в неделю"
    assert result["source"] == "local_rules"


def test_every_tip_has_formula_and_calculation():
    result = generate_rule_based_insights([
        tx(50_000, "Переводы"),
        tx(-10_000, "Супермаркеты"),
    ], MACRO)

    for item in result["tips"]:
        assert item["title"] and item["text"] and item["formula"] and item["calculation"]
        assert item["figure"] and item["figure_label"]


def test_deficit_produces_break_even_tip():
    result = generate_rule_based_insights([
        tx(20_000, "Переводы"),
        tx(-25_000, "Супермаркеты"),
    ])

    assert result["metrics"]["balance"] == -5_000
    assert result["metrics"]["savings_rate"] == -25.0
    assert kinds(result)[0] == "deficit"
    assert any("превышают доходы" in text for text in result["observations"])


def test_low_savings_rate_suggests_ten_percent():
    result = generate_rule_based_insights([
        tx(100_000, "Переводы"),
        tx(-95_000, "Супермаркеты"),
    ])

    savings = tip_of(result, "savings")
    assert "10%" in savings["title"]
    assert "10 000 ₽" in savings["text"]


def test_inflation_tip_explains_the_loss_and_real_return():
    result = generate_rule_based_insights([
        tx(100_000, "Переводы"),
        tx(-40_000, "Супермаркеты"),
    ], MACRO)

    inflation = tip_of(result, "inflation")
    assert inflation["calculation"] == "60 000 ₽ × (1 − 1 / (1 + 6,35%)) = 3 583 ₽"
    assert inflation["figure"] == "3 583 ₽"
    assert "3 583 ₽" in inflation["text"]
    assert "Вклад под 14% обгонит инфляцию примерно на 7,2%" in inflation["text"]


def test_deficit_is_not_mixed_with_advice_to_save():
    result = generate_rule_based_insights([tx(10_000, "Переводы"), tx(-18_000, "Супермаркеты")])

    assert kinds(result)[0] == "deficit"
    assert "savings" not in kinds(result)


def test_good_savings_rate_goes_last():
    result = generate_rule_based_insights([tx(100_000, "Переводы"), tx(-40_000, "Супермаркеты")], MACRO)

    assert kinds(result)[-1] == "savings"


def test_no_inflation_tip_without_central_bank_data_or_savings():
    assert "inflation" not in kinds(generate_rule_based_insights([tx(10_000, "Переводы"), tx(-1_000, "Супермаркеты")]))
    assert "inflation" not in kinds(generate_rule_based_insights([tx(1_000, "Переводы"), tx(-5_000, "Супермаркеты")], MACRO))


def test_subscriptions_and_monthly_repeats_are_found():
    result = generate_rule_based_insights([
        tx(50_000, "Переводы"),
        tx(-599, "Развлечения", "NETFLIX.COM", day=3),
        tx(-1_200, "Прочие операции", "Фитнес клуб Атлант", day=1),
        tx(-1_200, "Прочие операции", "Фитнес клуб Атлант", day=31),
    ])

    subscriptions = tip_of(result, "subscriptions")
    assert "Фитнес клуб Атлант и Netflix вместе стоят 1 799 ₽ в месяц" in subscriptions["text"]
    assert subscriptions["calculation"] == "1 799 ₽ × 12 = 21 588 ₽ в год"


def test_many_small_purchases_are_flagged():
    purchases = [tx(-300, "Кафе и рестораны", f"Кофейня {i}", day=i + 1) for i in range(8)]
    result = generate_rule_based_insights([tx(30_000, "Переводы"), *purchases, tx(-5_000, "Супермаркеты")])

    small = tip_of(result, "small")
    assert small["text"].startswith("8 покупок дешевле")
    assert small["calculation"] == "2 400 ₽ / 7 400 ₽ × 100% = 32,4%"


def test_russian_decimal_separator():
    result = generate_rule_based_insights([tx(1_000, "Переводы"), tx(-500, "Супермаркеты")])

    observations = "\n".join(result["observations"])
    assert "50,0%" in observations
    assert "50.0%" not in observations


def test_rejects_empty_input():
    with pytest.raises(ValueError, match="операций"):
        generate_rule_based_insights([])


def test_payment_names_keep_abbreviations():
    assert payment_name("МТС МОБИЛЬНАЯ СВЯЗЬ 4512") == "МТС Мобильная Связь"
    assert payment_name("ЖКХ МОСКВА") == "ЖКХ Москва"
    assert payment_name("ОПЛАТА ПО СЧЕТУ") == "Оплата по Счету"
    assert payment_name("Фитнес клуб Атлант") == "Фитнес клуб Атлант"


def test_formula_brackets_are_not_broken_between_lines():
    assert keep_brackets("a = (b − c) / d") == "a = (b\u00a0−\u00a0c) / d"
