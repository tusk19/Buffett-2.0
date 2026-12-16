from app.libs.macro_indicators import parse_inflation, parse_key_rate


KEY_RATE_HTML = """
<table><tr><th>Дата</th><th>Ставка</th></tr>
<tr><td>09.11.2026</td><td>14,00</td></tr>
<tr><td>06.11.2026</td><td>14,00</td></tr></table>
"""

INFLATION_HTML = """
<table><tr><th>Дата</th><th>Ключевая ставка</th><th>Инфляция, % г/г</th><th>Цель</th></tr>
<tr><td>09.2026</td><td>14,00</td><td>6,35</td><td>4,00</td></tr></table>
"""


def test_parse_latest_key_rate_from_cbr_table():
    assert parse_key_rate(KEY_RATE_HTML) == {"date": "09.11.2026", "value": 14.0}


def test_parse_latest_inflation_from_cbr_table():
    assert parse_inflation(INFLATION_HTML) == {
        "period": "09.2026",
        "value": 6.35,
        "target": 4.0,
    }


def test_macro_endpoint_returns_official_values_without_external_api_key(client, monkeypatch):
    def fake_fetch(url):
        if "KeyRate" in url:
            return KEY_RATE_HTML
        return INFLATION_HTML

    monkeypatch.setattr("app.libs.macro_indicators.fetch_html", fake_fetch)

    response = client.get("/api/macro-indicators")

    assert response.status_code == 200, response.text
    data = response.json()
    assert data["key_rate"] == 14.0
    assert data["key_rate_date"] == "09.11.2026"
    assert data["inflation"] == 6.35
    assert data["inflation_period"] == "09.2026"
    assert data["inflation_target"] == 4.0
    assert data["source"] == "Банк России"
    assert data["is_stale"] is False


def test_cached_values_are_returned_as_stale_when_bank_is_unreachable(monkeypatch):
    from app.libs import macro_indicators

    monkeypatch.setattr(macro_indicators, "fetch_html", lambda url: KEY_RATE_HTML if "KeyRate" in url else INFLATION_HTML)
    assert macro_indicators.get_macro_indicators()["is_stale"] is False

    def offline(url):
        raise ConnectionError("offline")

    monkeypatch.setattr(macro_indicators, "fetch_html", offline)
    monkeypatch.setattr(macro_indicators, "CACHE_SECONDS", 0)

    stale = macro_indicators.get_macro_indicators()
    assert stale["is_stale"] is True
    assert stale["key_rate"] == 14.0


def test_insights_include_inflation_tip_when_bank_is_available(client, sber_pdf, monkeypatch):
    monkeypatch.setattr("app.libs.macro_indicators.fetch_html", lambda url: KEY_RATE_HTML if "KeyRate" in url else INFLATION_HTML)
    client.post("/api/upload-statement", files={"file": ("s.pdf", sber_pdf, "application/pdf")})

    advice = client.post("/api/generate-insights").json()

    assert advice["macro"]["key_rate"] == 14.0
    assert any(item["kind"] == "inflation" for item in advice["tips"])


def test_insights_work_without_bank_data(client, sber_pdf, monkeypatch):
    monkeypatch.setattr("app.libs.macro_indicators.LAST_KNOWN", None)
    client.post("/api/upload-statement", files={"file": ("s.pdf", sber_pdf, "application/pdf")})

    advice = client.post("/api/generate-insights")

    assert advice.status_code == 200
    assert advice.json()["macro"] is None
    assert all(item["kind"] != "inflation" for item in advice.json()["tips"])


def test_last_known_values_are_shown_and_bank_is_not_asked_again_after_a_failure(client, monkeypatch):
    from app.libs import macro_indicators

    requests = []

    def blocked(url):
        requests.append(url)
        raise ConnectionError("403")

    monkeypatch.setattr(macro_indicators, "fetch_html", blocked)

    first = client.get("/api/macro-indicators")
    second = client.get("/api/macro-indicators")

    assert first.status_code == second.status_code == 200
    assert first.json()["is_stale"] is True
    assert first.json()["key_rate_date"] == macro_indicators.LAST_KNOWN["key_rate_date"]
    assert len(requests) == 1
