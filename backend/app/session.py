import os
from uuid import UUID, uuid4

from fastapi import Request, Response


SESSION_COOKIE = "buffett_session"


def cookie_must_be_secure() -> bool:
    return os.getenv("BUFFETT_COOKIE_SECURE", "").lower() == "true"


