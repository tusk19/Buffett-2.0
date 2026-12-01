def test_page_is_revalidated_and_hashed_assets_are_cached(client):
    page = client.get("/")
    asset = client.get("/assets/index-abc123.js")
    api = client.get("/api/health")

    assert page.headers["cache-control"] == "no-cache"
    assert asset.headers["cache-control"] == "public, max-age=31536000, immutable"
    assert api.status_code == 200
    assert "cache-control" not in api.headers
