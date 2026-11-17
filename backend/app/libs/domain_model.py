from pydantic import BaseModel
from datetime import datetime
from uuid import UUID

class Statement(BaseModel):
    id: UUID
    filename: str
    storage_key: str
    uploaded_at: datetime
    status: str

class Transaction(BaseModel):
    id: UUID
    statement_id: UUID
    transaction_date: datetime
    amount: float
    description: str | None
    category: str | None
    balance: float | None
    created_at: datetime

class StatementWithTransactions(Statement):
    transactions: list[Transaction]
