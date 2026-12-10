import io
import re
from datetime import datetime
from typing import Any

import pdfplumber

from app.libs.categories import INTERNAL_TRANSFER, categorize


SBER = "Сбербанк"
TBANK = "Т-Банк"
VTB = "ВТБ"
UNKNOWN = "Не определён"

MONEY = r"[+\-−]?\d[\d\s .]*,\d{2}"

SBER_ROW = re.compile(
    r"^(\d{2}\.\d{2}\.\d{4})\s+(\d{2}:\d{2})\s+(\d+)\s+(.*?)\s+"
    r"([+-]?\d[\d\s\.,]*[.,]\d{2})\s+([+-]?\d[\d\s\.,]*[.,]\d{2})$"
)
SBER_MODERN_ROW = re.compile(
    r"^(?P<date>\d{2}\.\d{2}\.\d{4})\s+(?P<time>\d{2}:\d{2})\s+"
    r"(?P<category>.*?)\s+"
    r"(?P<amount>[+-]?\d[\d\s ]*,\d{2})\s+"
    r"(?P<balance>[+-]?\d[\d\s ]*,\d{2})$"
)
SBER_DETAIL_ROW = re.compile(r"^\d{2}\.\d{2}\.\d{4}\s+\d+\s+(.*)$")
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

# Названия банков ищутся только в шапке — до первой операции. Иначе операция
# «Банковский перевод. ПАО Сбербанк» в выписке Т-Банка выдаёт её за сбербанковскую.
BANK_NAMES = (
    (VTB, ("Банк ВТБ (ПАО)",)),
    (SBER, ("ПАО Сбербанк",)),
    (TBANK, ("T-BANK", "T-Банк", "Т-Банк", "ТБанк", "Тинькофф", "TINKOFF")),
    ("Альфа-Банк", ("АЛЬФА-БАНК", "Альфа-Банк", "ALFA-BANK")),
    ("Газпромбанк", ("Газпромбанк", "GAZPROMBANK")),
    ("Райффайзенбанк", ("Райффайзенбанк", "Raiffeisenbank")),
    ("Озон Банк", ("Озон Банк", "Ozon Банк", "OZON Банк")),
    ("Яндекс Банк", ("Яндекс Банк", "Яндекс Пэй")),
    ("Совкомбанк", ("Совкомбанк",)),
    ("Почта Банк", ("Почта Банк",)),
    ("Россельхозбанк", ("Россельхозбанк",)),
    ("МТС Банк", ("МТС Банк", "МТС-Банк")),
    ("ПСБ", ("Промсвязьбанк",)),
    ("Росбанк", ("Росбанк",)),
)
# Если названия банка в шапке нет, банк угадывается по устройству выписки.
FORMAT_HINTS = (
    (SBER, ("КАТЕГОРИЯ", "Расшифровка операций")),
    (TBANK, ("Выписка по договору",)),
)


def header_of(lines: list[str]) -> list[str]:
    for index, line in enumerate(lines):
        if parse_generic_row(line) is not None:
            return lines[:index]
    return lines[:HEADER_LINES]


def detect_bank_in_header(lines: list[str]) -> str:
    text = "\n".join(header_of(lines))
    for markers_by_bank in (BANK_NAMES, FORMAT_HINTS):
        for bank, markers in markers_by_bank:
            if any(marker in text for marker in markers):
                return bank
    return UNKNOWN


def append_description(transaction: dict[str, Any], line: str) -> None:
    transaction["description"] = f"{transaction['description']} {line}".strip()


def sber_account_owner(lines: list[str]) -> tuple[str, str, str] | None:
    for index, raw in enumerate(lines):
        line = raw.strip()
        if not line.startswith("Владелец счёта"):
            continue
        name = line.removeprefix("Владелец счёта").strip()
        if not name:
            following = [item.strip() for item in lines[index + 1:index + 3] if item.strip()]
            name = following[0] if following else ""
        parts = name.split()
        if len(parts) == 3:
            return parts[0], parts[1], parts[2]
    return None


def is_named_sber_own_transfer(description: str, owner: tuple[str, str, str] | None) -> bool:
    if not owner:
        return False
    match = re.search(
        r"Перевод\s+(?:от|для)\s+([А-ЯЁ])\.\s+([А-ЯЁа-яё]+)\s+([А-ЯЁа-яё]+)",
        description,
    )
    if not match:
        return False
    surname, name, patronymic = owner
    initial, sender_name, sender_patronymic = match.groups()
    return (
        surname.casefold().startswith(initial.casefold())
        and name.casefold() == sender_name.casefold()
        and patronymic.casefold() == sender_patronymic.casefold()
    )


def parse_sber_lines(lines: list[str]) -> list[dict[str, Any]]:
    transactions = []
    current = None
    modern = False
    owner = sber_account_owner(lines)
    for raw in lines:
        line = raw.strip()
        if not line:
            continue
        match = SBER_ROW.match(line)
        modern_match = SBER_MODERN_ROW.match(line) if not match else None
        if match or modern_match:
            modern = modern_match is not None
            if modern_match:
                date_text = modern_match.group("date")
                time_text = modern_match.group("time")
                category = modern_match.group("category")
                amount_text = modern_match.group("amount")
                balance_text = modern_match.group("balance")
            else:
                assert match is not None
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
        if not current:
            continue
        if modern:
            detail = SBER_DETAIL_ROW.match(line)
            if detail:
                append_description(current, detail.group(1))
                if is_named_sber_own_transfer(current["description"], owner):
                    current["category"] = INTERNAL_TRANSFER
        elif not any(marker in line for marker in SBER_SERVICE_LINES):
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


# Универсальный разбор для выписок незнакомого формата: строка операции начинается
# с даты, дальше описание и сумма с копейками; описание может продолжаться на следующих строках.
DATE = r"\d{2}[./]\d{2}[./](?:\d{4}|\d{2})(?!\d)"
GENERIC_ROW = re.compile(
    rf"^(?P<date>{DATE})(?:[,\s]+(?P<time>\d{{2}}:\d{{2}})(?::\d{{2}})?)?"
    rf"(?:\s+{DATE}(?:\s+\d{{2}}:\d{{2}}(?::\d{{2}})?)?)?"
    r"\s+(?P<rest>.+)$"
)
GENERIC_AMOUNT = re.compile(
    r"(?<![\w.,№#])(?P<sign>[+\-−–]\s?)?"
    r"(?P<number>\d{1,3}(?:[   ]\d{3})+[.,]\d{2}|\d+[.,]\d{2})(?![.,]?\d)"
    r"(?:\s?(?P<currency>₽|RUB|RUR|руб\.?|р\.|USD|EUR|CNY|\$|€|¥))?"
)
RUBLES = {"₽", "RUB", "RUR", "руб", "руб.", "р."}
LEADING_CODE = re.compile(r"^\d{4,}\s+")
LEADING_DATE = re.compile(rf"^{DATE}(?:[,\s]+\d{{2}}:\d{{2}}(?::\d{{2}})?)?\s*")
SUMMARY_WORDS = ("остаток", "баланс", "итого", "оборот", "всего", "сальдо")
GENERIC_SERVICE_LINES = (
    "Страница", "стр.", "Дата", "Итого", "Баланс", "Остаток", "Всего", "Выписка",
    "Сумма", "Продолжение", "Подпись", "Описание операции",
)
INCOME_WORDS = (
    "пополнение", "зачисление", "поступление", "возврат", "кэшбэк", "кешбэк", "cashback",
    "зарплат", "аванс", "перевод от", "перевод с ", "входящий", "проценты", "капитализац",
)
MAX_CONTINUATION_LINES = 2


def parse_generic_row(line: str) -> dict[str, Any] | None:
    match = GENERIC_ROW.match(line.strip())
    if not match:
        return None
    rest = match.group("rest")
    amounts = list(GENERIC_AMOUNT.finditer(rest))
    if not amounts:
        return None

    in_rubles = [item for item in amounts if (item.group("currency") or "") in RUBLES]
    amount = in_rubles[0] if in_rubles else amounts[0]
    description = f"{rest[:amounts[0].start()]} {rest[amounts[-1].end():]}"
    description = LEADING_CODE.sub("", " ".join(description.split()))
    if any(word in description.casefold() for word in SUMMARY_WORDS):
        return None

    balance = None
    if len(amounts) == 2 and amount is amounts[0] and not amounts[1].group("sign"):
        same_currency = (amounts[0].group("currency") or "₽") in RUBLES and (amounts[1].group("currency") or "₽") in RUBLES
        if same_currency and amounts[0].group("number") != amounts[1].group("number"):
            balance = parse_money(amounts[1].group("number"))

    sign = (amount.group("sign") or "").strip()
    return {
        "transaction_date": datetime.strptime(
            f"{full_year_date(match.group('date').replace('/', '.'))} {match.group('time') or '00:00'}",
            "%d.%m.%Y %H:%M",
        ),
        "amount": parse_money(amount.group("number")),
        "sign": "+" if sign == "+" else "-" if sign else "",
        "balance": balance,
        "category": "other",
        "description": description,
    }


def parse_generic_lines(lines: list[str]) -> list[dict[str, Any]]:
    transactions = []
    current = None
    continuation = 0
    for raw in lines:
        line = raw.strip()
        if not line:
            continue
        row = parse_generic_row(line)
        if row:
            current, continuation = row, 0
            transactions.append(current)
            continue
        if not current or continuation >= MAX_CONTINUATION_LINES:
            continue
        if any(marker in line for marker in GENERIC_SERVICE_LINES):
            continuation = MAX_CONTINUATION_LINES
            continue
        append_description(current, LEADING_DATE.sub("", line))
        continuation += 1

    # Знак суммы: если он напечатан — берём его. Если банк ставит «+» только у поступлений,
    # суммы без знака — расходы, если «−» только у расходов — поступления. Иначе решают слова.
    signs = {item["sign"] for item in transactions}
    for item in transactions:
        sign = item.pop("sign")
        if not sign:
            if "+" in signs and "-" not in signs:
                sign = "-"
            elif "-" in signs and "+" not in signs:
                sign = "+"
            else:
                text = item["description"].casefold()
                sign = "+" if any(word in text for word in INCOME_WORDS) else "-"
        if sign == "-":
            item["amount"] = -item["amount"]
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
        generic = parse_generic_lines(lines)
        # Сначала разбор под банк из шапки, потом под остальные известные форматы.
        # Формат подходит, если нашёл не меньше операций, чем универсальный разбор:
        # так строки, которые точный формат не понял, не теряются молча.
        candidates = sorted(PARSERS, key=lambda candidate: candidate != bank)
        for candidate in candidates:
            transactions = PARSERS[candidate](lines)
            if transactions and len(transactions) >= len(generic):
                return bank, with_budget_categories(transactions)
        return bank, with_budget_categories(generic)


class StatementParser(MultiBankStatementParser):
    pass
