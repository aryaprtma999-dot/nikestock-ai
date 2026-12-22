from typing import Optional

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.product import Product
from app.models.stock import MovementType, StockMovement
from app.models.user import User


def apply_movement(
    db: Session,
    product_id: int,
    tipe: MovementType,
    jumlah: int,
    created_by: int,
    catatan: Optional[str] = None,
    referensi_tipe: str = "manual",
    referensi_id: Optional[int] = None,
    commit: bool = True,
) -> StockMovement:
    """Terapkan mutasi stok dengan row lock dan catat ke ledger.

    - masuk      : jumlah positif menambah stok
    - keluar      : jumlah positif mengurangi stok
    - penjualan   : jumlah positif mengurangi stok
    - penyesuaian : jumlah bertanda (positif menambah, negatif mengurangi)
    """
    product = db.execute(select(Product).where(Product.id == product_id).with_for_update()).scalar_one_or_none()
    if product is None:
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")

    if tipe == MovementType.penyesuaian:
        if jumlah == 0:
            raise HTTPException(status_code=400, detail="Jumlah penyesuaian tidak boleh 0")
        delta = jumlah
        stored = abs(jumlah)
    elif tipe == MovementType.masuk:
        if jumlah <= 0:
            raise HTTPException(status_code=400, detail="Jumlah harus lebih dari 0")
        delta = jumlah
        stored = jumlah
    else:  # keluar / penjualan
        if jumlah <= 0:
            raise HTTPException(status_code=400, detail="Jumlah harus lebih dari 0")
        delta = -jumlah
        stored = jumlah

    before = product.stok
    after = before + delta
    if after < 0:
        raise HTTPException(
            status_code=409,
            detail=f"Stok tidak mencukupi untuk {product.nama} (tersedia {before}, dibutuhkan {abs(delta)})",
        )

    product.stok = after
    movement = StockMovement(
        product_id=product.id,
        tipe=tipe,
        jumlah=stored,
        stok_sebelum=before,
        stok_sesudah=after,
        referensi_tipe=referensi_tipe,
        referensi_id=referensi_id,
        catatan=catatan,
        created_by=created_by,
    )
    db.add(movement)
    db.flush()
    if commit:
        db.commit()
        db.refresh(movement)
    return movement


def movement_to_out(mv: StockMovement) -> dict:
    return {
        "id": mv.id,
        "product_id": mv.product_id,
        "product_name": mv.product.nama if mv.product else "",
        "product_sku": mv.product.sku if mv.product else "",
        "tipe": mv.tipe,
        "jumlah": mv.jumlah,
        "stok_sebelum": mv.stok_sebelum,
        "stok_sesudah": mv.stok_sesudah,
        "referensi_tipe": mv.referensi_tipe,
        "referensi_id": mv.referensi_id,
        "catatan": mv.catatan,
        "created_by": mv.created_by,
        "created_by_name": mv.user.nama if mv.user else "",
        "created_at": mv.created_at,
    }


def list_movements(
    db: Session,
    product_id: Optional[int],
    tipe: Optional[MovementType],
    start_date,
    end_date,
    page: int,
    size: int,
):
    from sqlalchemy import cast, func
    from sqlalchemy import Date as SADate

    stmt = select(StockMovement).options(joinedload(StockMovement.product), joinedload(StockMovement.user))
    count_stmt = select(func.count()).select_from(StockMovement)
    conditions = []
    if product_id:
        conditions.append(StockMovement.product_id == product_id)
    if tipe:
        conditions.append(StockMovement.tipe == tipe)
    if start_date:
        conditions.append(cast(StockMovement.created_at, SADate) >= start_date)
    if end_date:
        conditions.append(cast(StockMovement.created_at, SADate) <= end_date)
    for c in conditions:
        stmt = stmt.where(c)
        count_stmt = count_stmt.where(c)
    total = db.execute(count_stmt).scalar_one()
    rows = (
        db.execute(stmt.order_by(StockMovement.created_at.desc(), StockMovement.id.desc()).offset((page - 1) * size).limit(size))
        .scalars()
        .all()
    )
    return rows, total


def get_low_stock_products(db: Session):
    stmt = (
        select(Product)
        .options(joinedload(Product.category))
        .where(Product.is_active.is_(True), Product.stok <= Product.stok_minimum)
        .order_by((Product.stok - Product.stok_minimum).asc(), Product.nama.asc())
    )
    return db.execute(stmt).scalars().all()


def seed_movement_without_commit(db: Session, product: Product, tipe: MovementType, jumlah: int, before: int, after: int, user_id: int, catatan: str, referensi_tipe: str, referensi_id: Optional[int], created_at):
    """Insert langsung (dipakai seed untuk data historis)."""
    mv = StockMovement(
        product_id=product.id,
        tipe=tipe,
        jumlah=jumlah,
        stok_sebelum=before,
        stok_sesudah=after,
        referensi_tipe=referensi_tipe,
        referensi_id=referensi_id,
        catatan=catatan,
        created_by=user_id,
        created_at=created_at,
    )
    db.add(mv)
    return mv
