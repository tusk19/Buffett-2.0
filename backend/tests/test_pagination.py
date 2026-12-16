import io

from conftest import _test_font
from reportlab.pdfgen import canvas


def test_transactions_are_paginated_beyond_one_hundred(client):
    font = _test_font()
    buffer = io.BytesIO()
    document = canvas.Canvas(buffer)
    text = document.beginText(30, 810)
    text.setFont(font, 5)
    text.setLeading(5)
    text.textLine("ПАО Сбербанк")
    for index in range(120):
        text.textLine(f"01.11.2026 10:00 {123456 + index} Супермаркеты 1 000,00 {9000 + index},00")
    document.drawText(text)
    document.save()

    upload = client.post(
        "/api/upload-statement",
        files={"file": ("120-operations.pdf", buffer.getvalue(), "application/pdf")},
    )
    assert upload.status_code == 200
    statement_id = upload.json()["statement_id"]
    assert upload.json()["transaction_count"] == 120

    first = client.get(f"/api/transactions?statement_id={statement_id}&page=1&limit=25")
    last = client.get(f"/api/transactions?statement_id={statement_id}&page=5&limit=25")
    assert first.status_code == last.status_code == 200
    assert first.json()["total"] == 120
    assert len(first.json()["transactions"]) == 25
    assert len(last.json()["transactions"]) == 20
    first_ids = {item["id"] for item in first.json()["transactions"]}
    last_ids = {item["id"] for item in last.json()["transactions"]}
    assert first_ids.isdisjoint(last_ids)
    assert first.json()["categories"] == ["Супермаркеты"]


def test_transactions_can_be_searched_and_filtered(client, sber_pdf):
    upload = client.post(
        "/api/upload-statement",
        files={"file": ("sber.pdf", sber_pdf, "application/pdf")},
    )
    assert upload.status_code == 200

    everything = client.get("/api/transactions").json()
    assert everything["total"] > 0
    first = everything["transactions"][0]
    word = first["description"].split()[0].lower()

    found = client.get("/api/transactions", params={"search": word}).json()
    assert found["total"] >= 1
    assert all(word in item["description"].lower() for item in found["transactions"])

    by_category = client.get("/api/transactions", params={"category": first["category"]}).json()
    assert by_category["total"] >= 1
    assert all(item["category"] == first["category"] for item in by_category["transactions"])
    assert by_category["categories"] == everything["categories"]

    nothing = client.get("/api/transactions", params={"search": "нет-такой-операции"}).json()
    assert nothing["total"] == 0


def test_search_finds_names_typed_with_yo(client, sber_pdf):
    client.post("/api/upload-statement", files={"file": ("sber.pdf", sber_pdf, "application/pdf")})

    plain = client.get("/api/transactions", params={"search": "счета"}).json()["total"]
    with_yo = client.get("/api/transactions", params={"search": "Счёта"}).json()["total"]
    assert plain == with_yo == 1
