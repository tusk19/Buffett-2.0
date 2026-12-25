import os
import subprocess
import sys


def test_public_server_has_no_endpoints_for_statements():
    code = "from app.main import app; print(*sorted(app.openapi()['paths']))"
    env = {key: value for key, value in os.environ.items() if key != "BUFFETT_SERVER_ANALYSIS"}

    result = subprocess.run([sys.executable, "-c", code], env=env, capture_output=True, text=True, check=True)

    assert result.stdout.split() == ["/api/health", "/api/macro-indicators"]
