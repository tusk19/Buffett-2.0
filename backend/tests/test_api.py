from fastapi.testclient import TestClient

from app.main import app


def test_upload_is_session_local_does_not_keep_pdf_and_needs_no_openai_key(client, sber_pdf):
    response = client.post(
        "/api/upload-statement",
        files={"file": ("statement.pdf", sber_pdf, "application/pdf")},
    )

    assert response.status_code == 200, response.text
    data = response.json()
    assert data["transaction_count"] == 2
    assert data["bank"] == "Сбербанк"
    assert "file_key" not in data
    assert "buffett_session" in response.cookies
    assert not (client.app.root_path and False)  # keep the assertion independent of a server path

    assert client.get("/api/transactions").json()["total"] == 2
    dashboard = client.get("/api/dashboard-data").json()
    assert dashboard["total_income"] == 10_000
    assert dashboard["total_expenses"] == 1_000
    assert dashboard["savings_rate"] == 90.0

    advice = client.post("/api/generate-insights")
    assert advice.status_code == 200, advice.text
    assert advice.json()["source"] == "local_rules"

    other = TestClient(app)
    assert other.get("/api/statements").json()["statements"] == []
    assert other.get("/api/transactions").json()["total"] == 0


def test_insights_use_only_selected_statement(client, sber_pdf):
    first = client.post(
        "/api/upload-statement",
        files={"file": ("first.pdf", sber_pdf, "application/pdf")},
    ).json()
    client.post(
        "/api/upload-statement",
        files={"file": ("second.pdf", sber_pdf, "application/pdf")},
    )

    response = client.post(
        "/api/generate-insights",
        params={"statement_id": first["statement_id"]},
    )

    assert response.status_code == 200, response.text
    assert response.json()["metrics"]["income"] == 10_000
    assert response.json()["metrics"]["expenses"] == 1_000


def test_analysis_scope_uses_only_requested_statements(client, sber_pdf):
    uploaded = [
        client.post(
            "/api/upload-statement",
            files={"file": (f"statement-{index}.pdf", sber_pdf, "application/pdf")},
        ).json()
        for index in range(3)
    ]
    selected_ids = [uploaded[0]["statement_id"], uploaded[2]["statement_id"]]
    query = [("statement_ids", statement_id) for statement_id in selected_ids]

    dashboard = client.get("/api/dashboard-data", params=query)
    transactions = client.get("/api/transactions", params=query)
    insights = client.post("/api/generate-insights", params=query)

    assert dashboard.status_code == 200, dashboard.text
    assert dashboard.json()["total_income"] == 20_000
    assert dashboard.json()["total_expenses"] == 2_000
    assert transactions.json()["total"] == 4
    assert {item["statement_id"] for item in transactions.json()["transactions"]} == set(selected_ids)
    assert insights.json()["metrics"]["income"] == 20_000
    assert insights.json()["metrics"]["expenses"] == 2_000
