import io
import os

import pytest
from fastapi.testclient import TestClient
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

os.environ["BUFFETT_SERVER_ANALYSIS"] = "true"


@pytest.fixture(autouse=True)
def offline_central_bank(monkeypatch):
    from app.libs import macro_indicators

    def no_network(url):
        raise ConnectionError("Сеть в тестах отключена")

    macro_indicators.clear_cache()
    monkeypatch.setattr("app.libs.macro_indicators.fetch_html", no_network)
    yield
    macro_indicators.clear_cache()


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("BUFFETT_DB_PATH", str(tmp_path / "api.sqlite"))
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.chdir(tmp_path)
    from app.main import app
    with TestClient(app) as test_client:
        yield test_client


FONT_CANDIDATES = [
    r"C:\Windows\Fonts\arial.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/Library/Fonts/Arial Unicode.ttf",
]


def _test_font():
    for path in FONT_CANDIDATES:
        if os.path.exists(path):
            pdfmetrics.registerFont(TTFont("TestArial", path))
            return "TestArial"
    raise RuntimeError("Нет шрифта с кириллицей")


def make_pdf(lines):
    buffer = io.BytesIO()
    font = _test_font()
    document = canvas.Canvas(buffer)
    text = document.beginText(40, 800)
    text.setFont(font, 10)
    for line in lines:
        text.textLine(line)
    document.drawText(text)
    document.save()
    return buffer.getvalue()


BANK_HEADERS = {
    "Сбербанк": "ПАО Сбербанк",
    "Т-Банк": "T-BANK",
    "ВТБ": "Банк ВТБ (ПАО)",
}


def money_text(value):
    return f"{value:,.2f}".replace(",", " ").replace(".", ",")


def statement_rows(bank, moment, code, category, value, balance, description):
    date = moment.strftime("%d.%m.%Y")
    time = moment.strftime("%H:%M")
    if bank == "Сбербанк":
        signed = f"+{money_text(value)}" if value > 0 else money_text(abs(value))
        return [f"{date} {time} {code} {category} {signed} {money_text(balance)}", description]
    signed = f"+{money_text(value)}" if value > 0 else f"-{money_text(abs(value))}"
    if bank == "Т-Банк":
        return [f"{date} {time} {signed} {money_text(balance)}", description]
    return [f"{date} {time}:00 {date} {signed} RUB {signed} RUB 0,00 RUB {description}"]


@pytest.fixture
def vtb_pdf():
    return make_pdf([
        "Банк ВТБ (ПАО)",
        "Выписка по счёту",
        "Дата операции Дата обработки Сумма Сумма в валюте счёта Комиссия Описание",
        "01.11.2026 10:00:15 02.11.2026 -1 000,00 RUB -1 000,00 RUB 0,00 RUB Оплата товаров и услуг.",
        "ПЯТЕРОЧКА 1234 Москва",
        "02.11.2026 11:00:00 02.11.2026 +10 000,00 RUB +10 000,00 RUB 0,00 RUB Зачисление зарплаты",
    ])


@pytest.fixture
def sber_pdf():
    return make_pdf([
        "ПАО Сбербанк",
        "01.11.2026 10:00 123456 Супермаркеты 1 000,00 9 000,00",
        "Покупка в магазине",
        "02.11.2026 11:00 123457 Перевод с карты +10 000,00 19 000,00",
        "Пополнение счёта",
    ])


@pytest.fixture
def tbank_pdf():
    return make_pdf([
        "T-BANK",
        "01.11.2026 10:00 -1 000,00 9 000,00",
        "OZON",
        "02.11.2026 11:00 +10 000,00 19 000,00",
        "Перевод с карты",
    ])
