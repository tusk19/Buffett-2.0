from fastapi.testclient import TestClient

from app.main import app


def test_upload_rejects_files_larger_than_ten_megabytes(client):
    response = client.post(
        "/api/upload-statement",
        files={"file": ("large.pdf", b"%PDF" + b"0" * (10 * 1024 * 1024), "application/pdf")},
    )

    assert response.status_code == 413
    assert "10" in response.json()["detail"]


def test_visitor_can_clear_only_own_data(client, sber_pdf):
    other = TestClient(app)
    other.post(
        "/api/upload-statement",
        files={"file": ("other.pdf", sber_pdf, "application/pdf")},
    )
    client.post(
        "/api/upload-statement",
        files={"file": ("mine.pdf", sber_pdf, "application/pdf")},
    )

    response = client.delete("/api/session-data")

    assert response.status_code == 200
    assert response.json()["deleted_statements"] == 1
    assert client.get("/api/transactions").json()["total"] == 0
    assert client.get("/api/statements").json()["statements"] == []
    assert other.get("/api/transactions").json()["total"] == 2
