import re
import time
from typing import Any

import httpx


KEY_RATE_URL = "https://www.cbr.ru/hd_base/KeyRate/"
INFLATION_URL = "https://www.cbr.ru/hd_base/infl/"
CACHE_SECONDS = 6 * 60 * 60
# После сбоя сайт ЦБ не трогаем: частые повторы его защита принимает за атаку и блокирует сервис надолго.
RETRY_SECONDS = 15 * 60

# Показываются с пометкой, если сервис только запустился, а сайт ЦБ недоступен. Даты видны рядом со значениями.
LAST_KNOWN: dict[str, Any] | None = {
    "key_rate": 14.0,
    "key_rate_date": "16.12.2026",
    "inflation": 6.87,
    "inflation_period": "10.2026",
    "inflation_target": 4.0,
    "source": "Банк России",
    "source_urls": [KEY_RATE_URL, INFLATION_URL],
    "is_stale": True,
}

_cache: dict[str, Any] = {"value": None, "fetched_at": 0.0, "failed_at": None}


def fetch_html(url: str) -> str:
    response = httpx.get(
        url,
        headers={"User-Agent": "Buffett-2.0 educational project"},
        timeout=10,
        follow_redirects=True,
        trust_env=False,
    )
    response.raise_for_status()
    return response.text


def _number(value: str) -> float:
    return float(value.replace(",", "."))


def parse_key_rate(html: str) -> dict[str, str | float]:
    match = re.search(
        r"<td>\s*(\d{2}\.\d{2}\.\d{4})\s*</td>\s*<td>\s*(\d+,\d{2})\s*</td>",
        html,
    )
    if not match:
        raise ValueError("На странице ЦБ не найдена ключевая ставка")
    return {"date": match.group(1), "value": _number(match.group(2))}


def parse_inflation(html: str) -> dict[str, str | float]:
    match = re.search(
        r"<td>\s*(\d{2}\.\d{4})\s*</td>\s*"
        r"<td>\s*\d+,\d{2}\s*</td>\s*"
        r"<td>\s*(\d+,\d{2})\s*</td>\s*"
        r"<td>\s*(\d+,\d{2})\s*</td>",
        html,
    )
    if not match:
        raise ValueError("На странице ЦБ не найдена годовая инфляция")
    return {
        "period": match.group(1),
        "value": _number(match.group(2)),
        "target": _number(match.group(3)),
    }


def fetch_macro_indicators() -> dict[str, Any]:
    key_rate = parse_key_rate(fetch_html(KEY_RATE_URL))
    inflation = parse_inflation(fetch_html(INFLATION_URL))
    return {
        "key_rate": key_rate["value"],
        "key_rate_date": key_rate["date"],
        "inflation": inflation["value"],
        "inflation_period": inflation["period"],
        "inflation_target": inflation["target"],
        "source": "Банк России",
        "source_urls": [KEY_RATE_URL, INFLATION_URL],
        "is_stale": False,
    }


def clear_cache() -> None:
    _cache["value"] = None
    _cache["fetched_at"] = 0.0
    _cache["failed_at"] = None


def last_known() -> dict[str, Any]:
    value = _cache["value"] or LAST_KNOWN
    if value is None:
        raise ConnectionError("Сайт Банка России недоступен")
    return {**value, "is_stale": True}


def get_macro_indicators() -> dict[str, Any]:
    cached = _cache["value"]
    if cached and time.monotonic() - _cache["fetched_at"] < CACHE_SECONDS:
        return cached
    failed_at = _cache["failed_at"]
    if failed_at is not None and time.monotonic() - failed_at < RETRY_SECONDS:
        return last_known()
    try:
        fresh = fetch_macro_indicators()
    except Exception:
        _cache["failed_at"] = time.monotonic()
        return last_known()
    _cache["value"] = fresh
    _cache["fetched_at"] = time.monotonic()
    _cache["failed_at"] = None
    return fresh


def try_get_macro_indicators() -> dict[str, Any] | None:
    try:
        return get_macro_indicators()
    except Exception:
        return None
