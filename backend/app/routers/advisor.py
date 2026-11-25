from typing import Any
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel

from app.libs.financial_advisor import generate_rule_based_insights
from app.libs.macro_indicators import try_get_macro_indicators
from app.libs.storage import get_all_transactions, get_transactions_for_statement
from app.session import get_session_id


router = APIRouter()


class Tip(BaseModel):
    kind: str
    title: str
    text: str
    formula: str
    calculation: str
    figure: str
    figure_label: str


class InsightsResponse(BaseModel):
    observations: list[str]
    tips: list[Tip]
    metrics: dict[str, float]
    macro: dict[str, Any] | None
    source: str


@router.post("/generate-insights", response_model=InsightsResponse)
def generate_insights(
    request: Request,
    response: Response,
    statement_id: UUID | None = None,
):
    session_id = get_session_id(request, response)
    transactions = (
        get_transactions_for_statement(statement_id, session_id)
        if statement_id
        else get_all_transactions(session_id)
    )
    if not transactions:
        raise HTTPException(status_code=400, detail="Сначала загрузите выписку с операциями")
    return generate_rule_based_insights(transactions, try_get_macro_indicators())
