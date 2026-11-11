import os
from uuid import UUID, uuid4

from fastapi import Request, Response


SESSION_COOKIE = "buffett_session"


def cookie_must_be_secure() -> bool:
    return os.getenv("BUFFETT_COOKIE_SECURE", "").lower() == "true"


def get_session_id(request: Request, response: Response) -> str:
    session_id = request.cookies.get(SESSION_COOKIE, "")
    try:
        session_id = str(UUID(session_id))
    except ValueError:
        session_id = str(uuid4())
        response.set_cookie(
            SESSION_COOKIE,
            session_id,
            max_age=60 * 60 * 24 * 30,
            httponly=True,
            samesite="lax",
            secure=cookie_must_be_secure(),
        )
    return session_id
