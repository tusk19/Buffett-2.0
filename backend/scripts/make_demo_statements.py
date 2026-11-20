import random
import sys
from datetime import datetime, timedelta
from pathlib import Path

from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

FONT_CANDIDATES = [
    Path(r"C:\Windows\Fonts\arial.ttf"),
    Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
    Path("/Library/Fonts/Arial Unicode.ttf"),
]
OUTPUT = Path(__file__).resolve().parents[2] / "frontend" / "public" / "demo"
START = datetime(2026, 10, 1)
LINES_PER_PAGE = 60

PURCHASES = [
    ("Супермаркеты", "ПЯТЕРОЧКА 4512 Москва", 450, 2200, 9),
    ("Супермаркеты", "ВКУСВИЛЛ 118 Москва", 300, 1500, 5),
    ("Рестораны и кафе", "КОФЕЙНЯ COFIX", 180, 390, 10),
    ("Рестораны и кафе", "ВКУСНО И ТОЧКА", 350, 800, 3),
    ("Транспорт", "МЕТРО МОСКВА ТРОЙКА", 62, 62, 12),
    ("Транспорт", "ЯНДЕКС GO", 280, 900, 3),
    ("Маркетплейсы", "OZON.RU", 600, 4500, 3),
    ("Маркетплейсы", "WILDBERRIES", 500, 3000, 2),
    ("Здоровье", "АПТЕКА 36,6", 250, 1200, 1),
]
MONTHLY = [
    (2, "Развлечения", "КИНОПОИСК ПОДПИСКА", 399),
    (5, "Развлечения", "ЯНДЕКС ПЛЮС ПОДПИСКА", 449),
    (7, "Связь", "МТС МОБИЛЬНАЯ СВЯЗЬ", 650),
    (10, "Коммунальные платежи", "ЖКХ КВАРТПЛАТА", 6800),
]
INCOMES = [(5, "Зачисление зарплаты ООО Ромашка", 48000), (20, "Аванс по ЗП ООО Ромашка", 32000)]


def register_font() -> str:
    for path in FONT_CANDIDATES:
        if path.exists():
            pdfmetrics.registerFont(TTFont("DemoFont", str(path)))
            return "DemoFont"
    sys.exit("Не найден шрифт с кириллицей (Arial или DejaVu Sans)")


def demo_operations(seed: int) -> list[dict]:
    rng = random.Random(seed)
    operations = []
    for day, description, amount in INCOMES:
        operations.append({"moment": START + timedelta(days=day - 1, hours=9), "category": "Переводы", "description": description, "amount": amount})
    for day, category, description, amount in MONTHLY:
        operations.append({"moment": START + timedelta(days=day - 1, hours=12), "category": category, "description": description, "amount": -amount})
    for category, description, low, high, count in PURCHASES:
        for _ in range(count):
            moment = START + timedelta(days=rng.randrange(30), hours=rng.randrange(8, 22), minutes=rng.randrange(60))
            operations.append({"moment": moment, "category": category, "description": description, "amount": -round(rng.uniform(low, high), 2)})
    return sorted(operations, key=lambda item: item["moment"])


def money(value: float) -> str:
    return f"{value:,.2f}".replace(",", " ").replace(".", ",")


def sber_lines(operations: list[dict]) -> list[str]:
    lines = ["ПАО Сбербанк", "Выписка по счёту дебетовой карты", "Владелец: Демо Демонстрационный (вымышленные данные)", "Расшифровка операций", "ДАТА ОПЕРАЦИИ КОД АВТОРИЗАЦИИ КАТЕГОРИЯ СУММА ОСТАТОК"]
    balance = 15000.0
    for index, item in enumerate(operations):
        balance += item["amount"]
        amount = f"+{money(item['amount'])}" if item["amount"] > 0 else money(-item["amount"])
        lines.append(f"{item['moment']:%d.%m.%Y %H:%M} {200000 + index} {item['category']} {amount} {money(balance)}")
        lines.append(item["description"])
    return lines


def tbank_lines(operations: list[dict]) -> list[str]:
    lines = ["T-BANK", "АО «ТБанк» · Справка о движении средств", "Клиент: Демо Демонстрационный (вымышленные данные)", "Дата и время операции Сумма Баланс Описание"]
    balance = 15000.0
    for item in operations:
        balance += item["amount"]
        sign = "+" if item["amount"] > 0 else "-"
        lines.append(f"{item['moment']:%d.%m.%Y %H:%M} {sign}{money(abs(item['amount']))} {money(balance)}")
        lines.append(item["description"])
    return lines


def vtb_lines(operations: list[dict]) -> list[str]:
    lines = ["Банк ВТБ (ПАО)", "Выписка по счёту", "Клиент: Демо Демонстрационный (вымышленные данные)", "Дата операции Дата обработки Сумма Сумма в валюте счёта Комиссия Описание"]
    for item in operations:
        sign = "+" if item["amount"] > 0 else "-"
        value = f"{sign}{money(abs(item['amount']))} RUB"
        processed = item["moment"] + timedelta(days=1)
        lines.append(f"{item['moment']:%d.%m.%Y %H:%M:%S} {processed:%d.%m.%Y} {value} {value} 0,00 RUB {item['description']}")
    return lines


def write_pdf(path: Path, lines: list[str], font: str) -> None:
    document = canvas.Canvas(str(path))
    for start in range(0, len(lines), LINES_PER_PAGE):
        text = document.beginText(36, 806)
        text.setFont(font, 9)
        for line in lines[start:start + LINES_PER_PAGE]:
            text.textLine(line)
        document.drawText(text)
        document.showPage()
    document.save()


def main() -> None:
    font = register_font()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    builders = {"demo-sber.pdf": (sber_lines, 1), "demo-tbank.pdf": (tbank_lines, 2), "demo-vtb.pdf": (vtb_lines, 3)}
    for filename, (build, seed) in builders.items():
        write_pdf(OUTPUT / filename, build(demo_operations(seed)), font)
        print(OUTPUT / filename)


if __name__ == "__main__":
    main()
