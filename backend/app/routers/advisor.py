from typing import Any
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Request, Response
from pydantic import BaseModel

from app.libs.financial_advisor import generate_rule_based_insights
from app.libs.macro_indicators import try_get_macro_indicators
from app.libs.storage import get_all_transactions, get_transactions_for_statement, get_transactions_for_statements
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
    statement_ids: list[UUID] | None = Query(None),
):
    session_id = get_session_id(request, response)
    if statement_id:
        transactions = get_transactions_for_statement(statement_id, session_id)
    elif statement_ids is not None:
        transactions = get_transactions_for_statements(statement_ids, session_id)
    else:
        transactions = get_all_transactions(session_id)
    if not transactions:
        raise HTTPException(status_code=400, detail="Сначала загрузите выписку с операциями")
    macro = try_get_macro_indicators()
    try:
        return generate_rule_based_insights(transactions, macro)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="В выписке только переводы между своими счетами — доходов и расходов для советов нет",
        )
