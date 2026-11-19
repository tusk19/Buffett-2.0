import re
import time
from typing import Any

import httpx


KEY_RATE_URL = "https://www.cbr.ru/hd_base/KeyRate/"
INFLATION_URL = "https://www.cbr.ru/hd_base/infl/"
CACHE_SECONDS = 6 * 60 * 60

_cache: dict[str, Any] = {"value": None, "fetched_at": 0.0}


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


def get_macro_indicators() -> dict[str, Any]:
    cached = _cache["value"]
    if cached and time.monotonic() - _cache["fetched_at"] < CACHE_SECONDS:
        return cached
    try:
        fresh = fetch_macro_indicators()
    except Exception:
        if cached:
            return {**cached, "is_stale": True}
        raise
    _cache["value"] = fresh
    _cache["fetched_at"] = time.monotonic()
    return fresh


def try_get_macro_indicators() -> dict[str, Any] | None:
    try:
        return get_macro_indicators()
    except Exception:
        return None
