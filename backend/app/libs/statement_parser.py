import io
import re
from datetime import datetime
from typing import Any

import pdfplumber

from app.libs.categories import categorize


SBER = "Сбербанк"
TBANK = "Т-Банк"
VTB = "ВТБ"
UNKNOWN = "Не определён"

MONEY = r"[+\-−]?\d[\d\s .]*,\d{2}"

SBER_ROW = re.compile(
    r"^(\d{2}\.\d{2}\.\d{4})\s+(\d{2}:\d{2})\s+(\d+)\s+(.*?)\s+"
    r"([+-]?\d[\d\s\.,]*[.,]\d{2})\s+([+-]?\d[\d\s\.,]*[.,]\d{2})$"
)
SBER_SERVICE_LINES = ("Дата формирования", "ПАО Сбербанк", "Страница")

TBANK_DATE = re.compile(r"\d{2}\.\d{2}\.\d{2,4}")
TBANK_TIME = re.compile(r"\d{2}:\d{2}")
TBANK_MONEY = re.compile(r"[+-]?\s*\d[\d\s.]*,\d{2}")
TBANK_MODERN_ROW = re.compile(
    r"^(?P<date>\d{2}\.\d{2}\.\d{2,4})(?:\s+(?P<time>\d{2}:\d{2}))?\s+"
    r"\d{2}\.\d{2}\.\d{2,4}\s+(?P<description>.*)\s+"
    r"(?P<amount>[+-]?\s*\d[\d\s ]*\.\d{2}\s*₽)\s+"
    r"(?P=amount)$"
)
TBANK_SERVICE_LINES = ("Выписка по договору", "Баланс на", "Страница")

VTB_ROW = re.compile(
    r"^(\d{2}\.\d{2}\.\d{4})\s+(\d{2}:\d{2})(?::\d{2})?\s+\d{2}\.\d{2}\.\d{4}\s+"
    rf"({MONEY})\s+RUB\s+(?:{MONEY}\s+RUB\s+)?(?:{MONEY}\s+RUB\s*)?(.*)$"
)
VTB_SERVICE_LINES = ("Банк ВТБ", "Выписка по счёту", "Выписка по счету", "Страница", "Дата операции")


def read_pdf_lines(pdf_bytes: bytes) -> list[str]:
    lines = []
    with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
        for page in pdf.pages:
            text = page.extract_text()
            if text:
                lines.extend(text.split("\n"))
    return lines


def parse_money(raw: str) -> float:
    clean = raw.replace(" ", "").replace(" ", "").replace("₽", "").replace("−", "-")
    return float(clean.replace(",", "."))


def signed_expense_by_default(raw: str) -> float:
    clean = raw.replace(" ", "").replace(" ", "").replace("₽", "").strip()
    if clean.startswith("+"):
        return parse_money(clean[1:])
    if clean.startswith(("-", "−")):
        return -parse_money(clean[1:])
    return -parse_money(clean)


HEADER_LINES = 40


def detect_bank_in_header(lines: list[str]) -> str:
    text = "\n".join(lines[:HEADER_LINES])
    if "Банк ВТБ (ПАО)" in text:
        return VTB
    if "КАТЕГОРИЯ" in text or "Расшифровка операций" in text or "ПАО Сбербанк" in text:
        return SBER
    if "T-BANK" in text or "T-Банк" in text or "Т-Банк" in text or "Выписка по договору" in text:
        return TBANK
    return UNKNOWN


def append_description(transaction: dict[str, Any], line: str) -> None:
    transaction["description"] = f"{transaction['description']} {line}".strip()


def parse_sber_lines(lines: list[str]) -> list[dict[str, Any]]:
    transactions = []
    current = None
    for raw in lines:
        line = raw.strip()
        if not line:
            continue
        match = SBER_ROW.match(line)
        if match:
            date_text, time_text, _, category, amount_text, balance_text = match.groups()
            current = {
                "transaction_date": datetime.strptime(f"{date_text} {time_text}", "%d.%m.%Y %H:%M"),
                "amount": signed_expense_by_default(amount_text),
                "balance": parse_money(balance_text.replace("+", "")),
                "category": category.strip(),
                "description": "",
            }
            transactions.append(current)
            continue
        if current and not any(marker in line for marker in SBER_SERVICE_LINES):
            append_description(current, line)
    return transactions


def full_year_date(date_text: str) -> str:
    day_month, year = date_text[:6], date_text[6:]
    return day_month + ("20" + year if len(year) == 2 else year)


def parse_tbank_lines(lines: list[str]) -> list[dict[str, Any]]:
    transactions = []
    current = None
    for raw in lines:
        line = raw.strip()
        if not line:
            continue
        modern_match = TBANK_MODERN_ROW.match(line)
        if modern_match:
            current = {
                "transaction_date": datetime.strptime(
                    f"{full_year_date(modern_match.group('date'))} {modern_match.group('time') or '00:00'}",
                    "%d.%m.%Y %H:%M",
                ),
                "amount": signed_expense_by_default(modern_match.group("amount")),
                "balance": None,
                "category": "other",
                "description": modern_match.group("description").strip(),
            }
            transactions.append(current)
            continue
        dates = TBANK_DATE.findall(line)
        amounts = list(TBANK_MONEY.finditer(line))
        if dates and len(amounts) >= 2:
            time_match = TBANK_TIME.search(line)
            time_text = time_match.group(0) if time_match else "00:00"
            current = {
                "transaction_date": datetime.strptime(f"{full_year_date(dates[0])} {time_text}", "%d.%m.%Y %H:%M"),
                "amount": signed_expense_by_default(amounts[-2].group(0)),
                "balance": parse_money(amounts[-1].group(0).replace("+", "")),
                "category": "other",
                "description": "",
            }
            transactions.append(current)
            continue
        if current and not any(marker in line for marker in TBANK_SERVICE_LINES):
            append_description(current, line)
    return transactions


def parse_vtb_lines(lines: list[str]) -> list[dict[str, Any]]:
    transactions = []
    current = None
    for raw in lines:
        line = raw.strip()
        if not line:
            continue
        match = VTB_ROW.match(line)
        if match:
            date_text, time_text, amount_text, description = match.groups()
            current = {
                "transaction_date": datetime.strptime(f"{date_text} {time_text}", "%d.%m.%Y %H:%M"),
                "amount": parse_money(amount_text.replace("+", "")),
                "balance": None,
                "category": "other",
                "description": description.strip(),
            }
            transactions.append(current)
            continue
        if current and not any(marker in line for marker in VTB_SERVICE_LINES):
            append_description(current, line)
    return transactions


PARSERS = {
    SBER: parse_sber_lines,
    TBANK: parse_tbank_lines,
    VTB: parse_vtb_lines,
}


def with_budget_categories(transactions: list[dict[str, Any]]) -> list[dict[str, Any]]:
    for transaction in transactions:
        transaction["category"] = categorize(transaction.get("category"), transaction.get("description"))
    return transactions


class MultiBankStatementParser:
    def detect_bank(self, pdf_bytes: bytes) -> str:
        return detect_bank_in_header(read_pdf_lines(pdf_bytes))

    def parse(self, pdf_bytes: bytes) -> list[dict[str, Any]]:
        return self.parse_with_bank(pdf_bytes)[1]

    def parse_with_bank(self, pdf_bytes: bytes) -> tuple[str, list[dict[str, Any]]]:
        lines = read_pdf_lines(pdf_bytes)
        bank = detect_bank_in_header(lines)
        if bank in PARSERS:
            return bank, with_budget_categories(PARSERS[bank](lines))
        for candidate in (SBER, TBANK, VTB):
            transactions = PARSERS[candidate](lines)
            if transactions:
                return UNKNOWN, with_budget_categories(transactions)
        return UNKNOWN, []


class StatementParser(MultiBankStatementParser):
    pass
