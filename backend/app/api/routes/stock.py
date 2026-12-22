import math
from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.deps import get_current_user, get_db, require_admin
from app.models.stock import MovementType, StockMovement
from app.models.user import User
from app.schemas.common import Page
from app.schemas.product import ProductOut
from app.schemas.stock import StockMovementCreate, StockMovementOut
from app.services import stock_service

router = APIRouter(prefix="/stock", tags=["stock"])


@router.get("/movements", response_model=Page[StockMovementOut])
def list_movements(
    product_id: Optional[int] = None,
    tipe: Optional[MovementType] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    page: int = Query(1, ge=1),
    size: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    rows, total = stock_service.list_movements(db, product_id, tipe, start_date, end_date, page, size)
    return Page[StockMovementOut](
        items=[stock_service.movement_to_out(mv) for mv in rows],
        total=total,
        page=page,
        size=size,
        pages=max(1, math.ceil(total / size)),
    )


@router.post("/movements", response_model=StockMovementOut, status_code=201)
def create_movement(payload: StockMovementCreate, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    if payload.tipe == MovementType.penjualan:
        raise HTTPException(status_code=400, detail="Mutasi penjualan hanya dibuat melalui transaksi penjualan")
    default_notes = {
        MovementType.masuk: "Barang masuk",
        MovementType.keluar: "Barang keluar",
        MovementType.penyesuaian: "Penyesuaian stok",
    }
    mv = stock_service.apply_movement(
        db,
        product_id=payload.product_id,
        tipe=payload.tipe,
        jumlah=payload.jumlah,
        created_by=user.id,
        catatan=payload.catatan or default_notes[payload.tipe],
        referensi_tipe="manual",
    )
    mv = (
        db.execute(
            select(StockMovement)
            .options(joinedload(StockMovement.product), joinedload(StockMovement.user))
            .where(StockMovement.id == mv.id)
        )
        .scalars()
        .unique()
        .one()
    )
    return stock_service.movement_to_out(mv)


@router.get("/low", response_model=List[ProductOut])
def low_stock(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return [ProductOut.from_orm_product(p) for p in stock_service.get_low_stock_products(db)]
