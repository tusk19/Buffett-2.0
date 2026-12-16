from fastapi import APIRouter, Query, Request, Response
from pydantic import BaseModel
from typing import List, Optional
from datetime import date
from uuid import UUID
from app.libs.categories import is_internal_transfer
from app.libs.storage import get_all_transactions, get_transactions_for_statement, get_transactions_for_statements
from app.session import get_session_id
from collections import defaultdict

router = APIRouter()

class Metric(BaseModel):
    label: str
    value: float
    trend: float | None = None # Percentage change vs previous period (optional for now)

class CategorySummary(BaseModel):
    category: str
    amount: float
    percentage: float

class DailySpending(BaseModel):
    date: date
    income: float
    expense: float

class DailyCategorySpending(BaseModel):
    date: date
    category: str
    amount: float

class AnalyticsResponse(BaseModel):
    total_income: float
    total_expenses: float
    net_balance: float
    savings_rate: float
    category_breakdown: List[CategorySummary]
    daily_history: List[DailySpending]
    # Расходы каждого дня по категориям: из них строится график трат.
    daily_categories: List[DailyCategorySpending] = []
    # Переводы между своими счетами: в доходы и расходы не входят, показываются отдельно.
    internal_transfers_out: float = 0.0
    internal_transfers_in: float = 0.0

@router.get("/dashboard-data", response_model=AnalyticsResponse)
async def get_dashboard_data(
    request: Request,
    response: Response,
    statement_id: Optional[UUID] = Query(None),
    statement_ids: Optional[list[UUID]] = Query(None),
):
    session_id = get_session_id(request, response)
    if statement_id:
        transactions = get_transactions_for_statement(statement_id, session_id)
    elif statement_ids is not None:
        transactions = get_transactions_for_statements(statement_ids, session_id)
    else:
        transactions = get_all_transactions(session_id)

    if not transactions:
        # Return empty data if no transactions
        return AnalyticsResponse(
            total_income=0.0,
            total_expenses=0.0,
            net_balance=0.0,
            savings_rate=0.0,
            category_breakdown=[],
            daily_history=[]
        )

    internal = [txn for txn in transactions if is_internal_transfer(txn)]
    transactions = [txn for txn in transactions if not is_internal_transfer(txn)]
    internal_out = sum(abs(txn["amount"]) for txn in internal if txn["amount"] < 0)
    internal_in = sum(txn["amount"] for txn in internal if txn["amount"] > 0)

    # Calculate totals
    total_income = sum(txn["amount"] for txn in transactions if txn["amount"] > 0)
    total_expenses = sum(abs(txn["amount"]) for txn in transactions if txn["amount"] < 0)
    net_balance = total_income - total_expenses
    savings_rate = round(net_balance / total_income * 100, 1) if total_income else 0.0

    # Category breakdown
    category_totals = defaultdict(float)
    daily_category_totals = defaultdict(float)
    for txn in transactions:
        if txn["amount"] < 0:  # Only expenses for category breakdown
            category = txn.get("category") or "Прочие операции"
            category_totals[category] += abs(txn["amount"])
            daily_category_totals[(txn["transaction_date"].date(), category)] += abs(txn["amount"])

    total_expense_amount = sum(category_totals.values())
    category_breakdown = []
    if total_expense_amount > 0:
        for category, amount in category_totals.items():
            percentage = (amount / total_expense_amount) * 100
            category_breakdown.append(CategorySummary(
                category=category,
                amount=amount,
                percentage=round(percentage, 1)
            ))

    # Daily history (simplified - group by date)
    daily_totals = defaultdict(lambda: {"income": 0.0, "expense": 0.0})
    for txn in transactions:
        txn_date = txn["transaction_date"].date()
        if txn["amount"] > 0:
            daily_totals[txn_date]["income"] += txn["amount"]
        else:
            daily_totals[txn_date]["expense"] += abs(txn["amount"])

    daily_history = [
        DailySpending(date=dt, income=data["income"], expense=data["expense"])
        for dt, data in sorted(daily_totals.items())
    ]

    return AnalyticsResponse(
        total_income=total_income,
        total_expenses=total_expenses,
        net_balance=net_balance,
        savings_rate=savings_rate,
        category_breakdown=category_breakdown,
        daily_history=daily_history,
        daily_categories=[
            DailyCategorySpending(date=day, category=category, amount=amount)
            for (day, category), amount in sorted(daily_category_totals.items())
        ],
        internal_transfers_out=internal_out,
        internal_transfers_in=internal_in,
    )
