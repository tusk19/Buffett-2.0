"""Эталон для разбора в браузере: те же PDF проходят через серверную версию, её ответы сохраняются.

Запуск из папки backend: python scripts/make_browser_fixtures.py [папка]
"""
import json
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / "tests")]
os.environ["BUFFETT_DB_PATH"] = str(Path(tempfile.mkdtemp()) / "fixtures.sqlite")
os.environ["BUFFETT_SERVER_ANALYSIS"] = "true"

from fastapi.testclient import TestClient

import conftest
from app.libs import macro_indicators
from app.main import app

OUTPUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "frontend" / "tests" / "statements"


def no_network(url):
    raise ConnectionError("Эталон считается на сохранённых ставке и инфляции")


def statements():
    from test_internal_transfers import TBANK_WITH_OWN_TRANSFERS
    from test_synthetic_accuracy import BANKS, STATEMENTS, labeled_statement
    from test_virtual_user_scenarios import PROFILES, statement_pdf

    for number in range(STATEMENTS):
        yield f"labeled-{number + 1:02}", labeled_statement(BANKS[number % len(BANKS)], number)[0]
    for name, bank, income, expenses in PROFILES:
        yield f"profile-{name}", statement_pdf(bank, income, expenses)
    yield "own-transfers", conftest.make_pdf(TBANK_WITH_OWN_TRANSFERS)
    for path in sorted((ROOT.parent / "frontend" / "public" / "demo").glob("*.pdf")):
        yield path.stem, path.read_bytes()


def without_ids(transaction):
    return {key: value for key, value in transaction.items() if key not in ("id", "statement_id")}


def reference(pdf):
    client = TestClient(app)
    upload = client.post("/api/upload-statement", files={"file": ("statement.pdf", pdf, "application/pdf")})
    if upload.status_code != 200:
        return {"error": upload.status_code}
    transactions, page = [], 1
    while True:
        batch = client.get("/api/transactions", params={"page": page, "limit": 100}).json()
        transactions += [without_ids(item) for item in batch["transactions"]]
        if len(transactions) >= batch["total"]:
            break
        page += 1
    insights = client.post("/api/generate-insights")
    return {
        "bank": upload.json()["bank"],
        "transactions": transactions,
        "dashboard": client.get("/api/dashboard-data").json(),
        "insights": insights.json() if insights.status_code == 200 else None,
    }


if __name__ == "__main__":
    macro_indicators.fetch_html = no_network
    OUTPUT.mkdir(parents=True, exist_ok=True)
    count = 0
    for name, pdf in statements():
        (OUTPUT / f"{name}.pdf").write_bytes(pdf)
        (OUTPUT / f"{name}.json").write_text(json.dumps(reference(pdf), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        count += 1
    print(f"Готово: {count} выписок в {OUTPUT}")
