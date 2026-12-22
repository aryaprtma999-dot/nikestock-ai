import math
from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db, require_admin
from app.models.user import User
from app.schemas.common import Page
from app.schemas.sale import SaleCreate, SaleOut
from app.services import sale_service

router = APIRouter(prefix="/sales", tags=["sales"])


@router.get("", response_model=Page[SaleOut])
def list_sales(
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    product_id: Optional[int] = None,
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    size: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    rows, total = sale_service.list_sales(db, start_date, end_date, product_id, search, page, size)
    return Page[SaleOut](
        items=[sale_service.sale_to_out(s) for s in rows],
        total=total,
        page=page,
        size=size,
        pages=max(1, math.ceil(total / size)),
    )


@router.post("", response_model=SaleOut, status_code=201)
def create_sale(payload: SaleCreate, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    sale = sale_service.create_sale(db, payload, user)
    return sale_service.sale_to_out(sale)
