from fastapi import APIRouter, HTTPException

from app.libs.macro_indicators import get_macro_indicators


router = APIRouter()


@router.get("/macro-indicators")
def macro_indicators():
    try:
        return get_macro_indicators()
    except Exception as error:
        raise HTTPException(
            status_code=503,
            detail="Не удалось получить показатели Банка России. Попробуйте позже.",
        ) from error
