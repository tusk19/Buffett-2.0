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
    if "T-BANK" in text or "T-Банк" in text or "Т-Банк" in text:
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


