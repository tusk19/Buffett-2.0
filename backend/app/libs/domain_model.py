from pydantic import BaseModel
from datetime import datetime
from uuid import UUID

class Statement(BaseModel):
    id: UUID
    filename: str
    storage_key: str
    uploaded_at: datetime
    status: str

