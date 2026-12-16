from fastapi import APIRouter, Query, Request, Response
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime
from uuid import UUID, uuid4
from app.libs.storage import clear_session, get_all_transactions, get_transactions_for_statement, get_transactions_for_statements, get_all_statements
from app.session import get_session_id

router = APIRouter()


def searchable(text: str | None) -> str:
    """Банки пишут «ПЯТЕРОЧКА», люди ищут «пятёрочка»."""
    return (text or "").strip().casefold().replace("ё", "е")

class Transaction(BaseModel):
    id: UUID
    statement_id: UUID
    transaction_date: datetime
    amount: float
    description: str | None
    category: str | None
    balance: float | None

class TransactionListResponse(BaseModel):
    transactions: List[Transaction]
    total: int
    page: int
    limit: int
    categories: List[str]

class Statement(BaseModel):
    id: UUID
    filename: str
    uploaded_at: datetime
    status: str

class StatementListResponse(BaseModel):
    statements: List[Statement]

@router.get("/transactions", response_model=TransactionListResponse)
async def list_transactions(
    request: Request,
    response: Response,
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=100),
    statement_id: Optional[UUID] = None,
    statement_ids: Optional[list[UUID]] = Query(None),
    search: str = Query("", max_length=100),
    category: str = Query("", max_length=100),
):
    session_id = get_session_id(request, response)
    if statement_id:
        all_transactions = get_transactions_for_statement(statement_id, session_id)
    elif statement_ids is not None:
        all_transactions = get_transactions_for_statements(statement_ids, session_id)
    else:
        all_transactions = get_all_transactions(session_id)

    categories = sorted({txn["category"] for txn in all_transactions if txn.get("category")})
    search_text = searchable(search)
    matching = [
        txn for txn in all_transactions
        if (not search_text or search_text in searchable(txn.get("description")))
        and (not category or txn.get("category") == category)
    ]

    transactions = []
    for txn in matching:
        transactions.append(Transaction(
            id=UUID(txn.get("id", str(uuid4()))),
            statement_id=UUID(txn.get("statement_id", str(uuid4()))),
            transaction_date=txn["transaction_date"],
            amount=txn["amount"],
            description=txn.get("description"),
            category=txn.get("category"),
            balance=txn.get("balance")
        ))

    start_idx = (page - 1) * limit
    end_idx = start_idx + limit
    paginated_transactions = transactions[start_idx:end_idx]

    return TransactionListResponse(
        transactions=paginated_transactions,
        total=len(transactions),
        page=page,
        limit=limit,
        categories=categories,
    )

@router.get("/statements", response_model=StatementListResponse)
async def list_statements(request: Request, response: Response):
    statements_data = get_all_statements(get_session_id(request, response))
    statements = [
        Statement(
            id=stmt["id"],
            filename=stmt["filename"],
            uploaded_at=stmt["uploaded_at"],
            status=stmt["status"]
        )
        for stmt in statements_data
    ]
    return StatementListResponse(statements=statements)


@router.delete("/session-data")
async def delete_session_data(request: Request, response: Response):
    session_id = get_session_id(request, response)
    deleted = clear_session(session_id)
    return {"deleted_statements": deleted, "message": "Загруженные данные удалены"}
