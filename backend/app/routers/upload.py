from uuid import uuid4

from fastapi import APIRouter, File, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel

from app.libs.statement_parser import StatementParser
from app.libs.storage import store_statement, store_transactions
from app.session import get_session_id


router = APIRouter()


class UploadResponse(BaseModel):
    statement_id: str
    filename: str
    bank: str
    transaction_count: int
    message: str


@router.post("/upload-statement")
async def upload_statement(
    request: Request,
    response: Response,
    file: UploadFile = File(...),
) -> UploadResponse:
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Поддерживаются только PDF-файлы")

    content = await file.read(10 * 1024 * 1024 + 1)
    if len(content) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Файл больше 10 МБ. Скачайте выписку за меньший период.")
    if not content.startswith(b"%PDF"):
        raise HTTPException(status_code=400, detail="Это не PDF. Скачайте выписку из банка ещё раз.")

    parser = StatementParser()
    try:
        bank, transactions_data = parser.parse_with_bank(content)
    except Exception as error:
        raise HTTPException(
            status_code=400,
            detail="Не удалось прочитать выписку. Проверьте, что PDF содержит текст, а не только скан.",
        ) from error

    if not transactions_data:
        raise HTTPException(
            status_code=422,
            detail="В документе не найдены операции. Возможно, этот формат выписки пока не поддерживается.",
        )

    statement_id = uuid4()
    session_id = get_session_id(request, response)
    store_statement(statement_id, file.filename, session_id=session_id)
    store_transactions(statement_id, transactions_data, session_id=session_id)

    return UploadResponse(
        statement_id=str(statement_id),
        filename=file.filename,
        bank=bank,
        transaction_count=len(transactions_data),
        message=f"Выписка обработана: найдено операций — {len(transactions_data)}",
    )
